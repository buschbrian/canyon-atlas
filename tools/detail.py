"""Build small atlas scenes from local USGS tiles and an existing roofer CityJSON."""
import argparse
import base64
import json
import subprocess
from pathlib import Path

import numpy as np
import rasterio
import shapely

# Atlas meters east and south, LAZ tile, expected byte count. Big Water is
# centered 30 m south of the trailhead to keep the buffer on the same tile.
SITES = {
    "wasatch": (1739, 5464, "3204", 122393188),
    "booth": (2894, 5411, "3304", 164516940),
    "church": (6262, 4560, "3705", 110938722),
    "elbow": (10719, 3564, "4106", 146023375),
    "water": (14314, 6105, "4503", 296133719),
}
HALF = 88
BUFFER = 8
CACHE = Path(".lidar")


def terrain(directory, project, east, north):
    path = directory / f"USGS_1M_12_x{int(east)//10000}y451_{project}.tif"
    radius = HALF + BUFFER
    with rasterio.open(path) as src:
        assert src.crs.to_epsg() == 26912 and src.res == (1, 1)
        row, col = src.index(east, north)
        z = src.read(1, window=((row-radius, row+radius+1), (col-radius, col+radius+1)))
    assert z.shape == (193, 193) and 1000 < z.min() <= z.max() < 3500
    return z


def buildings(path, east, north):
    city = json.loads(path.read_bytes())
    assert city["metadata"]["referenceSystem"].endswith("/6341")
    v = np.array(city["vertices"]) * city["transform"]["scale"]
    v += city["transform"]["translate"]
    v[:, :2] -= [east, north]
    local = (abs(v[:, :2]) < HALF).all(axis=1)
    faces, footprints = [], []
    for obj in city["CityObjects"].values():
        for geom in obj.get("geometry", []):
            if geom["lod"] != "2.2" or geom["type"] != "Solid":
                continue
            shell = geom["boundaries"][0]
            if not all(local[i] for face in shell for ring in face for i in ring):
                continue
            sem = geom["semantics"]
            for face, code in zip(shell, sem["values"][0], strict=True):
                kind = sem["surfaces"][code]["type"]
                rings = [v[ring] for ring in face]
                if kind == "GroundSurface":
                    footprints.append(shapely.Polygon(rings[0][:, :2]))
                else:
                    faces.append([int(kind == "RoofSurface"), [r.round(2).tolist() for r in rings]])
    assert faces and footprints
    return faces, shapely.union_all(footprints).buffer(1.5)


def supported_paths(points, heights):
    """Shortest upward paths. Penalize gaps and limit drift near the base."""
    from math import sqrt
    xyz = np.rint(points*100).astype(int)
    z = xyz[:,2]
    lower = np.searchsorted(z,z-140).tolist()
    upper = np.searchsorted(z,z-25,side="right").tolist()
    xyz = xyz.tolist()
    roots = list(range(len(points)))
    parents = [-1]*len(points)
    costs = [2*h if h<=2.5 else float("inf") for h in heights.tolist()]
    for i,(x,y,z) in enumerate(xyz):
        for j in range(lower[i],upper[i]):
            if costs[j]==float("inf"):
                continue
            a,b,c = xyz[j]
            lateral = (x-a)**2+(y-b)**2
            dz = z-c
            length = lateral+dz**2
            if length>140**2 or lateral>(1.45*dz)**2:
                continue
            rx,ry,rz = xyz[roots[j]]
            if c-rz<300 and (lateral>(.45*dz)**2 or (x-rx)**2+(y-ry)**2>70**2):
                continue
            # Prefer well sampled paths to isolated leaps between branches.
            cost = costs[j]+(sqrt(length)+sqrt(lateral)+max(0,sqrt(length)-80)*.6)/100
            if cost<costs[i]:
                costs[i],parents[i],roots[i] = cost,j,roots[j]
    return np.asarray(parents),np.asarray(roots)


def trace_tree(xyz, heights, *, dense=False):
    """Trace one tentative stem and supported forks, using only measured endpoints."""
    if len(xyz) < 20 or heights.min() > 3 or heights.max() < 5:
        return []
    if dense:
        # CFTree already selected one observation per 32 cm voxel.
        order = xyz[:,2].argsort(kind="stable")
        points = xyz[order]
        parents,roots = supported_paths(points,heights[order])
    else:
        # One candidate per 50 cm cell. Each node has at most one lower parent.
        cells = np.floor(xyz*2).astype(int)
        order = np.unique(cells, axis=0, return_index=True)[1]
        order = order[xyz[order, 2].argsort(kind="stable")]
        points = xyz[order]
        cost = np.full(len(order), np.inf)
        parents = np.full(len(order), -1, dtype=int)
        roots = np.arange(len(order))
        for i, p in enumerate(points):
            if heights[order[i]] <= 3:
                cost[i] = heights[order[i]]*2
            start = np.searchsorted(points[:, 2], p[2]-1.4)
            end = np.searchsorted(points[:, 2], p[2]-.25)
            idx = np.arange(start, end)
            idx = idx[np.isfinite(cost[idx])]
            if not len(idx):
                continue
            delta = p-points[idx]
            lateral = np.linalg.norm(delta[:, :2], axis=1)
            length = np.linalg.norm(delta, axis=1)
            basal = p[2]-points[roots[idx], 2] < 3
            ok = (length <= 1.4) & (lateral <= delta[:, 2]*np.where(basal, .45, 1.45))
            if not ok.any():
                continue
            scores = np.where(ok, cost[idx]+length+.9*lateral, np.inf)
            pick = np.argmin(scores)
            if scores[pick] < cost[i]:
                parents[i] = idx[pick]
                roots[i] = roots[idx[pick]]
                cost[i] = scores[pick]
    rise = points[:, 2]-points[roots, 2]
    tips = np.argsort(-rise, kind="stable")
    if rise[tips[0]] < 3.5:
        return []
    root = roots[tips[0]]
    used = {root}
    edges = []
    forks = 0
    for i in tips:
        if roots[i] != root or i in used:
            continue
        path = []
        while i not in used:
            path.append(i)
            i = parents[i]
        if len(path) < 3 or points[path[0], 2]-points[i, 2] < 1.5:
            continue
        if forks and points[i, 2]-points[root, 2] < 1.5:
            continue
        for j in reversed(path):
            edges.append((int(order[parents[j]]), int(order[j]), int(forks > 0)))
        used.update(path)
        forks += 1
        if forks == 9:
            break
    return edges


def structure(cm, h, work, binary, *, core=None):
    # CFTree clusters normalized points. Match them back to original return indices.
    xyz = cm/100
    norm = np.column_stack([xyz[:, :2], h])
    dense = core is not None
    width = .32 if dense else .4
    voxels = np.floor((norm+[88, 88, 0])/width).astype(int) @ [1024**2, 1024, 1]
    ids = np.unique(voxels, return_index=True)[1]
    if not len(ids):
        return []
    np.savetxt(work/"input.xyz", norm[ids], fmt="%.3f")
    subprocess.run([binary.resolve(), "input.xyz", "groups.xyz", "2.5", "1.5", "3"],
                   cwd=work, stdout=subprocess.DEVNULL, check=True)
    if not (work/"groups.xyz").stat().st_size:
        return []
    seg = np.loadtxt(work/"groups.xyz",ndmin=2)
    seg = seg[seg[:, 0].argsort(kind="stable")]

    def keys(p):
        return np.rint(p*100).astype(np.int64) @ [1 << 32, 1 << 16, 1]

    # Five-stop terrain has sub-centimeter heights. Match the serialized values.
    source = norm[ids] if dense else np.loadtxt(work/"input.xyz",ndmin=2)
    codes = keys(source)
    lookup = codes.argsort()
    match = lookup[np.searchsorted(codes[lookup], keys(seg[:, 1:]))]
    assert np.array_equal(codes[match], keys(seg[:, 1:]))
    groups = np.split(ids[match], np.flatnonzero(np.diff(seg[:, 0]))+1)
    paths = []
    for group in groups:
        if dense:
            # Segment with context, then trace on the owning tile only.
            group = group[core[group]]
        edges = trace_tree(xyz[group], h[group], dense=dense)
        if edges:
            paths.append([[int(group[a]), int(group[b]), kind] for a, b, kind in edges])
    print(work.name, len(paths), "partial stems,", sum(len(g) for g in paths), "segments", flush=True)
    return paths


def tree_points(laz, recent, work, east, north, z, exclude, binary):
    bounds = f"([{east-88},{east+88}],[{north-88},{north+88}])"
    keep = ("MajorityClassification == 5" if recent else
            "(Classification == 1 || (Classification >= 3 && Classification <= 5))")
    pipeline = [str(laz), {"type": "filters.crop", "bounds": bounds},
                {"type": "filters.expression", "expression": "Withheld == 0 && "+keep},
                {"type": "writers.ply", "filename": str(work/"observations.ply"),
                 "dims": "X,Y,Z,NumberOfReturns", "storage_mode": "little endian"}]
    subprocess.run(["pdal", "pipeline", "--stdin"], input=json.dumps(pipeline), text=True, check=True)
    with (work/"observations.ply").open("rb") as stream:
        header = stream.read(512).split(b"end_header\n")[0]
        assert header.count(b"property float64") == 3 and b"property uint8 numberofreturns" in header
        stream.seek(len(header) + len(b"end_header\n"))
        points = np.fromfile(stream, dtype="f8,f8,f8,u1")
    x, y = points["f0"]-east, points["f1"]-north
    absolute = points["f2"]
    # Select the same one-meter cell after centimeter encoding as the viewer.
    col = 96 + (np.rint(x*100).astype(int)+50)//100
    row = 96 + (np.rint(-y*100).astype(int)+50)//100
    h = absolute - z[row, col]
    mask = (h >= .6) & (h < 50)
    if exclude is not None:
        mask &= ~shapely.contains_xy(exclude, x, y)
    if not recent:
        # Keep observed points in 2 m cells with multi-return evidence and
        # vertical structure. A single flat roof or high wire is insufficient.
        cell = np.floor((x+88)/2).astype(int)*89 + np.floor((y+88)/2).astype(int)
        multi = np.bincount(cell[mask & (points["f3"] > 1)], minlength=89**2)
        bins = np.unique(cell[mask]*64 + h[mask].astype(int))
        layers = np.bincount(bins//64, minlength=89**2)
        mask &= (multi[cell] >= 3) & (layers[cell] >= 3)
    assert mask.sum() > 1000
    xyz = np.column_stack([x[mask], y[mask], absolute[mask]])
    base = int(z.min())
    cm = np.rint((xyz-[0, 0, base])*100)
    assert cm.min() >= -32768 and cm.max() <= 32767
    print(laz.name, len(x), "candidate returns,", len(cm), "displayed", flush=True)
    paths = structure(cm, h[mask], work, binary)
    return base, paths, base64.b64encode(cm.astype("<i2").tobytes()).decode("ascii")


def build(args, name):
    x, y, tile, size = SITES[name]
    east, north = 431000.5+x, 4509999.5-y
    recent = tile in ("3204", "3304")
    project = "UT_2023SaltLakeCo_C24" if recent else "UT_StatewideNCentral_2020_A20"
    laz = args.recent/f"12TVL{tile}-consensus.laz" if recent else CACHE/f"12TVL{tile}.laz"
    assert laz.stat().st_size == size
    summary = json.loads(subprocess.check_output(["pdal", "info", "--summary", laz]))["summary"]
    assert "6341" in str(summary["metadata"]["srs"]) or "NAD83(2011) / UTM zone 12N" in str(summary["metadata"]["srs"])
    bounds = summary["bounds"]
    for axis, center in zip("xy", (east, north)):
        assert bounds["min"+axis] < center-96 and bounds["max"+axis] > center+96
    z = terrain(args.dem, project, east, north)
    faces, exclusion = buildings(args.roofs, east, north) if name == "wasatch" else ([], None)
    work = CACHE/name
    work.mkdir(parents=True, exist_ok=True)
    base, paths, points = tree_points(laz, recent, work, east, north, z, exclusion, args.cftree/"separate")
    grid = np.rint(z[BUFFER:-BUFFER, BUFFER:-BUFFER]*10).astype(int)
    data = dict(x=x+.5, y=y+.5, tile=tile, project=project, ground=grid.flatten().tolist(), base=base, points=points, paths=paths, faces=faces)
    Path(f"public/{name}.json").write_text(json.dumps(data, separators=(",", ":"), allow_nan=False)+"\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for key in ("dem", "recent", "roofs", "cftree"):
        parser.add_argument("--"+key, type=Path, required=True)
    parser.add_argument("sites", nargs="*")
    args = parser.parse_args()
    for site in args.sites or SITES:
        build(args, site)

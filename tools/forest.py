"""Find tree tops in the USGS clouds and pack the canyon forest for the main map.

scan: a one-meter surface, then the tree tops, for each LAZ tile in .lidar/forest (resumable).
pack: public/trees.bin, public/grove.bin and public/canopy.webp from every scanned tile, with
      LANDFIRE cover and height filling the ground that has no scanned tile.
"""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import argparse
import csv
import gzip
import json
import re
import subprocess

import numpy as np
import rasterio
from rasterio.features import rasterize
from PIL import Image

LIDAR = Path(".lidar")
OUT = LIDAR/"forest"
WEST, TOP = 431000, 4510000
WIDTH, HEIGHT, CELL = 20000, 10000, 5   # The window and one pixel of the pictures, in meters.
PX, PY, STEP = WIDTH//CELL, HEIGHT//CELL, CELL*5   # LANDFIRE grids have one cell for every five pixels.
EARLY = "UT_StatewideNCentral_2020_A20"
RECENT = "UT_2023SaltLakeCo_C24"
CHUNK = 512*CELL/5   # One tile of trees, in meters.
COLS, ROWS = int(np.ceil(WIDTH/CHUNK)), int(np.ceil(HEIGHT/CHUNK))
INSIDE = Path("work/inside.npy")   # The area someone drew, if they did.
BASE = 22  # percent
LOW, HIGH = 3, 45  # Meters above ground. Shrubs stay in the canopy layer only.

# LANDFIRE 2024 existing vegetation types, grouped for display.
CONIFER, SUBALPINE, ASPEN, MAPLE, OAK, WOODLAND, OTHER, MIXED = range(8)
TYPES = {7051:CONIFER, 7052:CONIFER, 7055:SUBALPINE, 7056:SUBALPINE, 7020:SUBALPINE, 7049:SUBALPINE,
         7011:ASPEN, 7061:MIXED, 7012:MAPLE, 7107:OAK, 9336:OAK, 7016:WOODLAND, 7019:WOODLAND,
         7062:WOODLAND, 7900:OTHER, 7901:OTHER, 7920:OTHER, 7921:OTHER, 7904:OTHER, 9329:OTHER, 9328:OTHER}
# A new area uses this table from starter/trees.py instead. It gives each type a mix of groups.
MIXES = Path("work/tree_groups.csv")


def tiles(extra):
    """Newest survey first. A tile that is still downloading is skipped by its size check."""
    sizes = {}
    for item in json.loads((LIDAR/"tnm.json").read_text())["items"]:
        sizes[item["downloadURL"].split("/")[-1]] = item["sizeInBytes"]
    found = {}
    for folder in [LIDAR/"corridor", LIDAR/"shed", LIDAR, *extra]:
        for path in sorted(folder.glob("*.laz")):
            key = re.search(r"(?:^|-|TVL)(\d{4})\.laz$", path.name)
            if not key or path.name in ("3705.laz", "4106.laz", "4503.laz") and folder == LIDAR:
                continue
            key = key[1]
            if not "3100" <= key < "5100":  # Outside the map window.
                continue
            year = 23 if path.name.startswith("23-") or RECENT in path.name or folder.name == "shed" and key < "3608" else 20
            name = f"USGS_LPC_{RECENT if year == 23 else EARLY}_12TVL{key}.laz"
            if name in sizes and folder != LIDAR/"corridor" and path.stat().st_size != sizes[name]:
                continue
            if folder == LIDAR/"shed" and name not in sizes and f"{key} ok" not in (folder/"get.log").read_text():
                continue
            found.setdefault((key, year), path)
    return found


def window(path, left, top, width, height):
    """Elevation in atlas meters, with a margin already included by the caller."""
    with rasterio.open(path) as src:
        assert src.crs.to_epsg() == 26912 and src.res == (1, 1)
        r, c = src.index(WEST+left+.5, TOP-top-.5)
        z = src.read(1, window=((r, r+height), (c, c+width)), boundless=True, fill_value=-9999)
    return np.where((z > 1000) & (z < 3700), z, np.nan)


def shifts(radius):
    n = int(np.ceil(radius))
    return [(j, i) for j in range(-n, n+1) for i in range(-n, n+1) if (i or j) and i*i+j*j <= radius*radius]


def share(mask, n):
    """Share of true cells in the square around each cell."""
    c = np.pad(np.pad(mask.astype("f4"), n), ((1, 0), (1, 0))).cumsum(0, dtype="f8").cumsum(1)
    k = 2*n+1
    return (c[k:, k:]-c[:-k, k:]-c[k:, :-k]+c[:-k, :-k])/k**2


def roofs(z, h):
    """Houses and tanks outside the outlined corridor. Roofs are smooth and tree crowns are not."""
    z = np.nan_to_num(z)
    around = [(j, i) for j in (-1, 0, 1) for i in (-1, 0, 1)]
    near = [np.roll(z, (-j, -i), (0, 1)) for j, i in around]
    mean = sum(near)/9
    a, b = (sum(s[axis]*n for s, n in zip(around, near))/6 for axis in (0, 1))
    rough = np.sqrt(sum((n-mean-a*j-b*i)**2 for (j, i), n in zip(around, near))/9)
    return share(share((h > 2.2) & (rough < .12), 2) >= .5, 2) > 1e-6


def corner(key):
    """Atlas position of a tile's northwest corner. Keys count kilometers east, then north."""
    return (int(key[:2])+400)*1000-WEST, TOP-(int(key[2:])+4501)*1000


def surface(job):
    """The highest return in each meter of one tile, without noise, wires or classed buildings."""
    (key, year), path, _ = job
    dest = OUT/f"{year}-{key}.tif"
    if dest.exists():
        return
    x0, y0 = corner(key)
    tmp = OUT/f"{year}-{key}.part.tif"
    subprocess.run(["pdal", "pipeline", "--stdin", "--stream"], check=True, capture_output=True, text=True, input=json.dumps([
        {"type":"readers.las", "filename":str(path)},
        {"type":"filters.expression", "expression":"Classification != 7 && Classification != 18 && Classification != 6 && Classification != 17"},
        {"type":"writers.gdal", "filename":str(tmp), "output_type":"max", "resolution":1, "binmode":True, "data_type":"float32",
         "origin_x":WEST+x0, "origin_y":TOP-y0-1000, "width":1000, "height":1000, "nodata":-9999, "gdalopts":"COMPRESS=DEFLATE"}]))
    with rasterio.open(tmp) as src:
        assert src.shape == (1000, 1000) and abs(src.transform.c-WEST-x0) < .01 and abs(src.transform.f-TOP+y0) < .01
    tmp.rename(dest)


def scan(job):
    (key, year), path, dem = job
    dest = OUT/f"{year}-{key}.npz"
    x0, y0 = corner(key)
    west, north = WEST+x0, TOP-y0
    pad = 8
    # The margin comes from the neighboring tiles, so a crown on the line has one top.
    around = np.full((3000, 3000), np.nan, dtype="f4")
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            near = f"{int(key[:2])+dx:02d}{int(key[2:])-dy:02d}"
            for y in (year, 43-year):
                file = OUT/f"{y}-{near}.tif"
                if file.exists():
                    with rasterio.open(file) as src:
                        z = src.read(1)
                    around[1000*(dy+1):1000*(dy+2), 1000*(dx+1):1000*(dx+2)] = np.where(z > 0, z, np.nan)
                    break
    top = around[1000-pad:2000+pad, 1000-pad:2000+pad]
    ground = window(dem, x0-pad, y0-pad, 1000+2*pad, 1000+2*pad)
    seen = np.isfinite(top) & np.isfinite(ground)
    h = np.where(seen, top-ground, 0)
    h[(h < 0) | (h > HIGH)] = 0
    h[roofs(top, h)] = 0
    # Wires and single stray returns have few supported neighbors.
    near = sum(np.roll(h, s, (0, 1)) > .4*np.maximum(h, .1) for s in shifts(1.5))
    h[near < 3] = 0
    outlines = json.loads((LIDAR/"corridor"/"outlines.json").read_text())
    shapes = []
    for rings in outlines:
        ring = np.asarray(rings[0], dtype=float)
        if ring[:, 0].max() > west-20 and ring[:, 0].min() < west+1020 and ring[:, 1].max() > north-1020 and ring[:, 1].min() < north+20:
            shapes.append({"type":"Polygon", "coordinates":rings})
    if shapes:
        mask = rasterize(shapes, h.shape, transform=rasterio.transform.from_origin(west-pad, north+pad, 1, 1), all_touched=True)
        for s in shifts(1.5):
            mask |= np.roll(mask, s, (0, 1))
        h[mask > 0] = 0
    smooth = sum(w*np.roll(h, s, (0, 1)) for s, w in [((0,0),.4), ((0,1),.1), ((1,0),.1), ((0,-1),.1), ((-1,0),.1),
                                                       ((1,1),.05), ((1,-1),.05), ((-1,1),.05), ((-1,-1),.05)])
    smooth += np.random.default_rng(int(key)).random(h.shape)*1e-4
    peak = h >= LOW
    # A taller tree claims a wider crown before the next top can count.
    for radius, least in [(1.5, 0), (2.3, 8), (3.2, 15), (4.2, 25)]:
        ring = np.max([np.roll(smooth, s, (0, 1)) for s in shifts(radius)], axis=0)
        peak &= (h < least) | (smooth >= ring)
    peak[:pad] = peak[-pad:] = False
    peak[:, :pad] = peak[:, -pad:] = False
    j, i = np.nonzero(peak)
    tall = h[j, i]
    crown = np.zeros(len(j))
    for dj, di in [(0,1), (1,0), (0,-1), (-1,0), (1,1), (1,-1), (-1,1), (-1,-1)]:
        reach, open_ = np.full(len(j), .5), np.ones(len(j), dtype=bool)
        for step in range(1, 7):
            open_ &= h[j+dj*step, i+di*step] > .45*tall
            reach[open_] = step*np.hypot(dj, di)+.5
        crown += reach/8
    inner = h[pad:-pad, pad:-pad]
    five = inner.reshape(200, 5, 200, 5)
    np.savez_compressed(dest, x=(x0+i-pad+.5).astype("f4"), y=(y0+j-pad+.5).astype("f4"), h=tall.astype("f4"), r=crown.astype("f4"),
                        cover=(five > 2).mean((1, 3)).astype("f4"), height=five.mean((1, 3)).astype("f4"),
                        seen=seen[pad:-pad, pad:-pad].reshape(200, 5, 200, 5).mean((1, 3)).astype("f4"))
    return key, f"{len(j)} trees, {100*(inner > 2).mean():.0f}% cover"


def spread(grid, blank):
    """Fill cells that have no forest type from the nearest typed neighbor."""
    grid = grid.copy()
    while (grid == blank).any():
        empty = grid == blank
        for s in [(0,1), (1,0), (0,-1), (-1,0)]:
            other = np.roll(grid, s, (0, 1))
            take = empty & (grid == blank) & (other != blank)
            grid[take] = other[take]
    return grid


def landfire(name):
    with rasterio.open(LIDAR/"landfire"/(name+".tif")) as src:
        assert src.crs.to_epsg() == 26912 and src.res == (STEP, STEP) and src.bounds.left == WEST-4*STEP and src.bounds.top == TOP+4*STEP
        return src.read(1)[4:4+PY//5, 4:4+PX//5]


def mixes(evt):
    """Wooded cells, a type for every cell, each type's running group shares, a group for every cell and the cover of leafy shrubs."""
    rows = list(csv.DictReader(MIXES.open()))
    types, low = np.full(evt.shape, -1), np.full(evt.shape, -1)
    for n, r in enumerate(rows):
        (low if r.get("plant") == "shrub" else types)[evt == int(r["code"])] = n
    wooded = types >= 0
    assert wooded.any(), "No wooded type in this window"
    types = spread(types, -1)
    shares = np.array([[float((r[g] or "").strip() or 0) for g in ["conifer", "spruce", "aspen", "maple", "oak", "small", "leafy"]] for r in rows])/100
    wrong = [r["code"] for r, total in zip(rows, shares.sum(axis=1)) if abs(total-1) > 1e-4]
    assert not wrong, f"The groups in {MIXES} must add up to 100. Fix {', '.join(wrong)}"
    # Groups come in patches about 100 m wide, so a mixed forest looks mottled and not like static.
    rng = np.random.default_rng(2024)
    noise = rng.random((7, *evt.shape))
    for _ in range(2):
        noise = sum(np.roll(noise, s, (1, 2)) for s in [(j, i) for j in (-1, 0, 1) for i in (-1, 0, 1)])
    even = (noise.reshape(7, -1).argsort(1).argsort(1)+.5).reshape(noise.shape)/evt.size
    with np.errstate(divide="ignore"):
        kind = (np.log(shares[types]).transpose(2, 0, 1)-np.log(-np.log(even))).argmax(0).astype(np.uint8)
    shrub = np.zeros(evt.shape)
    if (low >= 0).any():   # LANDFIRE's cover codes from 210 to 279 are shrubs, 10 to 79 percent.
        shrub = np.where(low >= 0, np.clip(landfire("EVC").astype(float)-200, 0, 79)/100, 0)
    return wooded, types, shares.cumsum(1), kind, np.where(low >= 0, shares[low].argmax(-1), kind).astype(np.uint8), shrub


def pack():
    evt, cc, ch = (landfire(n).astype(float) for n in ["EVT", "CC", "CH"])
    if MIXES.exists():
        stands, types, running, kind, ground, shrub = mixes(evt)
    else:
        kind = np.full(evt.shape, 255, dtype=np.uint8)
        for code, group in TYPES.items():
            kind[evt == code] = group
        stands = (kind != 255) & (kind != OTHER)
        ground = kind = spread(kind, 255)
        shrub = np.zeros(evt.shape)
    cover = np.zeros((PY, PX), dtype="f4")
    height = np.zeros_like(cover)
    scanned = np.zeros(cover.shape, dtype=bool)
    found = []
    files = sorted(OUT.glob("*.npz"), key=lambda p: -int(p.name[:2]))
    for path in files:
        d = np.load(path)
        x0, y0 = corner(path.stem[3:])
        area = np.s_[y0//5:y0//5+200, x0//5:x0//5+200]
        new = (d["seen"] > .1) & ~scanned[area]
        cover[area] = np.where(new, d["cover"], cover[area])
        height[area] = np.where(new, d["height"], height[area])
        own = new[((d["y"]-y0)//5).astype(int), ((d["x"]-x0)//5).astype(int)]
        found.append(np.stack([d["x"], d["y"], d["h"], np.minimum(d["r"], .9+.17*d["h"])], 1)[own])
        scanned[area] |= new
    # Small gaps are water, road or shadow. Only broad gaps are unsurveyed.
    scanned |= scanned.reshape(PY//10, 10, PX//10, 10).mean((1, 3)).repeat(10, 0).repeat(10, 1) > .4
    measured = np.concatenate(found) if found else np.zeros((0, 4), "f4")
    rng = np.random.default_rng(1312)
    # Elsewhere: a jittered grid thinned by the mapped cover, at the mapped height. Each tree stands for many where cells are large.
    up = lambda a: a.repeat(5, 0).repeat(5, 1)
    wooded = up(stands)
    if INSIDE.exists():
        wooded &= np.load(INSIDE)
        shrub = shrub*np.load(INSIDE)[2::5, 2::5]
    mapped = np.where(wooded, up(cc)/100, 0)
    fill = ~scanned
    # Drawn softer than the scan, since these cells come from a 30 m map.
    soft = lambda a: np.asarray(Image.fromarray(a[::5, ::5].astype("f4")).resize((PX, PY), Image.Resampling.BICUBIC))
    cover[fill] = np.clip(soft(mapped), 0, 1)[fill]
    height[fill] = np.clip(soft(mapped*up(ch)/10), 0, 30)[fill]
    j, i = np.nonzero(fill & (rng.random(cover.shape) < mapped*.24*min(1, (CELL/5)**2)))
    tall = up(ch)[j, i]/10*rng.uniform(.65, 1.25, len(j))
    keep = tall >= LOW
    j, i, tall = j[keep], i[keep], np.minimum(tall[keep], 32)
    estimate = np.stack([(i+rng.random(len(i)))*CELL, (j+rng.random(len(j)))*CELL, tall, .8+.1*tall], 1)
    trees = np.concatenate([measured, estimate])
    # Offset the lookup within a 30 m type cell so stand edges do not form squares.
    u = np.clip((trees[:, 0]+rng.normal(0, 9, len(trees)))//STEP, 0, PX//5-1).astype(int)
    v = np.clip((trees[:, 1]+rng.normal(0, 9, len(trees)))//STEP, 0, PY//5-1).astype(int)
    group = kind[v, u].copy()
    if MIXES.exists():
        # Two trees in five differ from their patch. The mix over the whole type stays as given.
        other = rng.random(len(group)) < .4
        group[other] = (rng.random(other.sum())[:, None] >= running[types[v[other], u[other]]][:, :6]).sum(1)
    mixed = group == MIXED
    group[mixed] = np.where(rng.random(mixed.sum()) < .5, ASPEN, CONIFER)
    col = (trees[:, 0]//CHUNK).astype(int)
    row = (trees[:, 1]//CHUNK).astype(int)
    # Any prefix of a chunk is an even sample that favors its taller trees.
    order = np.lexsort((-rng.random(len(trees))**(1/trees[:, 2]), row*COLS+col))
    col, row, group, t = col[order], row[order], group[order].astype("<u4"), trees[order]
    px = np.minimum((t[:, 0]-col*CHUNK)*1024/CHUNK, 1023).astype("<u4")
    py = np.minimum((t[:, 1]-row*CHUNK)*1024/CHUNK, 1023).astype("<u4")
    ph = np.clip(np.rint(t[:, 2])-2, 0, 31).astype("<u4")
    pr = np.clip(np.rint((t[:, 3]-1)*2), 0, 7).astype("<u4")
    counts = np.bincount(row*COLS+col, minlength=COLS*ROWS).astype("<u4")
    packed = px | py << 10 | ph << 20 | pr << 25 | group << 28
    planes = lambda part: packed[part].view(np.uint8).reshape(-1, 4).T.tobytes()
    # The first trees of every chunk load with the page. The rest load when someone zooms in.
    start = np.cumsum(counts)-counts
    first = np.arange(len(t))-start[row*COLS+col] < (counts*BASE+99)[row*COLS+col]//100
    head = np.asarray([len(t), len(measured), COLS, ROWS, BASE], "<u4").tobytes()+counts.tobytes()+ground.tobytes()
    Path("public/trees.bin").write_bytes(gzip.compress(head+planes(first), 9, mtime=0))
    Path("public/grove.bin").write_bytes(gzip.compress(planes(~first), 9, mtime=0))
    # Gray crown shading, with cover as transparency. Light comes from the northwest like the relief.
    g = np.gradient(np.minimum(height, 24))
    shade = np.clip(150-(-g[1]-g[0])*16+(height-6)*1.5, 40, 255).astype(np.uint8)
    tint = np.where(fill, np.maximum(cover, soft(up(shrub))), cover)   # Shrubs show as color on the ground.
    alpha = np.clip(tint*300-12, 0, 235).astype(np.uint8)
    Image.fromarray(np.dstack([shade]*3+[alpha]), "RGBA").save("public/canopy.webp", quality=62, alpha_quality=55, method=6)
    np.save(OUT/"cover.npy", cover)
    np.save(OUT/"scanned.npy", scanned)
    summary = {"tiles":[p.stem for p in files], "trees":len(t), "measured":len(measured), "scannedKm2":round(float(scanned.sum())*25/1e6, 2),
               **{name:Path("public", name).stat().st_size for name in ["trees.bin", "grove.bin", "canopy.webp"]},
               "types":np.bincount(group, minlength=7).tolist()}
    (OUT/"summary.json").write_text(json.dumps(summary, indent=1))
    print(json.dumps(summary))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("step", choices=["scan", "pack"])
    parser.add_argument("--dem", type=Path, help="folder of USGS one-meter elevation tiles")
    parser.add_argument("--laz", type=Path, action="append", default=[], help="another folder of original USGS tiles")
    parser.add_argument("--jobs", type=int, default=5)
    args = parser.parse_args()
    OUT.mkdir(exist_ok=True)
    if args.step == "scan":
        jobs = []
        for (key, year), path in tiles(args.laz).items():
            strip = "43" if key < "4000" else "44"
            jobs.append(((key, year), path, args.dem/f"USGS_1M_12_x{strip}y451_{RECENT if year == 23 else EARLY}.tif"))
        with ProcessPoolExecutor(args.jobs) as pool:
            list(pool.map(surface, jobs))
            for result in pool.map(scan, jobs):
                print(*result, flush=True)
    else:
        pack()

"""Build the slope-angle image and the route data for hikers and skiers.

Reads public/data.js, the USGS one-meter elevation tiles and the forest cover
written by tools/forest.py. Writes public/slope.png and public/outdoors.js.
"""
from pathlib import Path
import argparse
import json
import subprocess

import numpy as np
import rasterio
import shapely as sh
from PIL import Image

WEST, TOP = 431000, 4510000
WIDTH, HEIGHT, CELL = 20000, 10000, 5   # The window and one pixel of the pictures, in meters.
PX, PY = WIDTH//CELL, HEIGHT//CELL
STEPS = [25, 30, 35, 40, 45]
# Transparent below 25 degrees, then yellow through purple.
COLORS = [(0,0,0,0), (247,222,96,150), (240,160,48,185), (217,83,37,195), (170,32,50,205), (92,42,110,210)]
JOIN = 15   # Meters between two mapped lines that still counts as a junction.
END = 30    # Meters from a line's end to the nearest other line.

# USGS Geographic Names, read 2026-12-21. Coordinates are atlas meters.
NAMES = [("Grandeur Peak","peak",4827,3488), ("Mount Aire","peak",10272,2079), ("Gobblers Knob","peak",11283,7568),
         ("Mount Raymond","peak",9654,8927), ("Mount Olympus","peak",3830,9074), ("Hobbs Peak","peak",5195,9268),
         ("Little Water Peak","peak",15944,7474), ("Murdock Peak","peak",17882,5104), ("White Fir Pass","pass",10024,5488),
         ("Dog Lake","lake",14949,7988), ("Lake Desolation","lake",18071,8866), ("Alexander Basin","basin",11824,6335),
         ("Thousand Springs","spring",12417,5630), ("Bowman Spring","spring",10729,5278), ("Baker Spring","spring",10597,7158)]


def elevation(folder):
    """Exact 5 by 5 averages of the one-meter tiles, plus the highest meter in each cell."""
    total = np.zeros((2000, 4000))
    high = np.zeros((2000, 4000))
    # Same order as the atlas relief: statewide 2020 first, then newer or older flights in its gaps.
    for strip, left, right in [(43, 0, 9000), (44, 9000, 19000), (45, 19000, 20000)]:
        files = [f"USGS_1M_12_x{strip}y451_UT_StatewideNCentral_2020_A20.tif", f"USGS_1M_12_x{strip}y451_UT_2023SaltLakeCo_C24.tif",
                 f"USGS_1M_12_x{strip}y451_NV_USFSR4_D23.tif"]
        for name in files:
            if not (folder/name).exists():
                continue
            with rasterio.open(folder/name) as src:
                assert src.crs.to_epsg() == 26912 and src.res == (1, 1)
                r, c = src.index(WEST+left+.5, TOP-.5)
                z = src.read(1, window=((r, r+10000), (c, c+right-left)))
            ok = (z > 1000) & (z < 3700)
            blocks = np.where(ok, z, 0).reshape(2000, 5, -1, 5)
            whole = ok.reshape(2000, 5, -1, 5).all((1, 3))
            area = np.s_[:, left//5:right//5]
            new = whole & (total[area] == 0)
            total[area] = np.where(new, blocks.mean((1, 3), dtype=float), total[area])
            high[area] = np.where(new, blocks.max((1, 3)), high[area])
    gaps = total == 0
    assert gaps.mean() < .0005, gaps.mean()
    while (total == 0).any():
        for s in [(0,1), (1,0), (0,-1), (-1,0)]:
            total = np.where(total == 0, np.roll(total, s, (0, 1)), total)
    return total, high


def bilinear(grid, x, y):
    u, v = np.clip(np.asarray(x)/CELL-.5, 0, PX-1.001), np.clip(np.asarray(y)/CELL-.5, 0, PY-1.001)
    i, j = u.astype(int), v.astype(int)
    a, b = u-i, v-j
    return (grid[j,i]*(1-a)+grid[j,i+1]*a)*(1-b)+(grid[j+1,i]*(1-a)+grid[j+1,i+1]*a)*b


def slopes(z):
    p = np.pad(z.astype(float), 1, mode="edge")
    dx = (p[:-2,2:]+2*p[1:-1,2:]+p[2:,2:]-p[:-2,:-2]-2*p[1:-1,:-2]-p[2:,:-2])/(8*CELL)
    dy = (p[2:,:-2]+2*p[2:,1:-1]+p[2:,2:]-p[:-2,:-2]-2*p[:-2,1:-1]-p[:-2,2:])/(8*CELL)
    return np.degrees(np.arctan(np.hypot(dx, dy)))


def junctions(sections):
    """Nearest sample pairs where two mapped lines meet, cross or run together."""
    lines = [sh.LineString([p[:2] for p in pts]) for _, pts in sections]
    coords = [np.asarray([p[:2] for p in pts]) for _, pts in sections]
    beside = lambda points, k: sh.LineString(points[max(0, k-1):k+2])
    tree = sh.STRtree(lines)
    joins = []
    for a, line in enumerate(lines):
        for b in sorted(tree.query(line, predicate="dwithin", distance=END)):
            if b <= a:
                continue
            pa, pb = sh.points(coords[a]), sh.points(coords[b])
            near = sh.distance(pa, lines[b])
            back = sh.distance(pb, line)
            picks = set()
            close = np.flatnonzero(near <= JOIN)
            if len(close):
                for run in np.split(close, np.flatnonzero(np.diff(close) > 3)+1):
                    # Shared tread gets a link at each end and every 200 m.
                    picks.update([run[near[run].argmin()], *(run[::20] if len(run) > 10 else []), *([run[-1]] if len(run) > 10 else [])])
            for i in (0, len(pa)-1):
                if near[i] <= END:
                    picks.add(i)
            pairs = {(int(i), int(sh.distance(pa[i], pb).argmin())) for i in picks}
            for j in (0, len(pb)-1):
                if back[j] <= END:
                    pairs.add((int(sh.distance(pb[j], pa).argmin()), j))
            for i, j in sorted(pairs):
                joins.append([a, i, int(b), j, round(float(min(sh.distance(pa[i], beside(coords[b], j)), sh.distance(pb[j], beside(coords[a], i)))), 1)])
    return joins


def build(folder):
    z, high = elevation(folder)
    angle = slopes(z)
    group = np.digitize(angle, STEPS).astype(np.uint8)
    image = Image.fromarray(group, "P")
    image.putpalette([c for color in COLORS for c in color[:3]])
    image.save("public/slope.png", optimize=True, transparency=bytes(c[3] for c in COLORS))
    atlas = json.loads(subprocess.check_output(["node", "-e",
        'const f=new Function(require("fs").readFileSync("public/data.js","utf8")+";return D");const D=f();console.log(JSON.stringify({routes:D.routes,roads:D.roads,places:D.places,booth:D.booth}))']))
    cover = np.load(".lidar/forest/cover.npy")
    scanned = np.load(".lidar/forest/scanned.npy")
    kernel = 2
    padded = np.pad(cover, kernel, mode="edge")
    around = sum(padded[j:j+PY, i:i+PX] for j in range(5) for i in range(5))/25

    def digits(points):
        x, y = np.asarray(points)[:, :2].T
        i, j = np.clip(x//CELL, 0, PX-1).astype(int), np.clip(y//CELL, 0, PY-1).astype(int)
        trees = np.minimum(around[j, i]*10, 9).astype(int)
        # The steepest cell beside the tread, since a cut trail bed reads flatter than its hillside.
        steep = np.max([group[np.clip(j+a, 0, PY-1), np.clip(i+b, 0, PX-1)] for a in (-1,0,1) for b in (-1,0,1)], axis=0)
        return "".join(map(str, trees)), "".join(map(str, steep)), round(100*float(scanned[j, i].mean()))

    road = sh.line_merge(sh.MultiLineString(atlas["roads"]))
    assert road.geom_type == "LineString"
    if road.coords[0][0] > road.coords[-1][0]:
        road = road.reverse()
    at = np.linspace(0, road.length, int(np.ceil(road.length/10))+1)
    xy = sh.get_coordinates(sh.line_interpolate_point(road, at))
    feet = bilinear(z, *xy.T)*3.28084
    feet = np.convolve(np.pad(feet, 3, mode="edge"), np.ones(7)/7, "valid")
    points = [[round(x, 2), round(y, 2), round(f)] for (x, y), f in zip(xy.tolist(), feet)]
    gate = next(p for p in atlas["places"] if p[0] == "Winter Gate")
    gate_at = int(np.hypot(*(xy-np.asarray(gate[2:4])).T).argmin())
    booth_at = int(np.hypot(*(xy-np.asarray(atlas["booth"])).T).argmin())

    sections, keys, trees, steep, lidar = [], [], {}, {}, {}
    for key, r in atlas["routes"].items():
        trees[key], steep[key], lidar[key] = [], [], []
        for part, profile in enumerate(r["profiles"]):
            a, b, c = digits(profile["points"])
            trees[key].append(a), steep[key].append(b), lidar[key].append(c)
            # The snow inventory repeats the road, and older BST records repeat current ones.
            if not key.startswith("SNO") and not r.get("historicLayer"):
                sections.append((key, profile["points"]))
                keys.append([key, part])
    a, b, c = digits(points)
    keys.append(["road", 0])
    sections.append(("road", points))
    joins = junctions(sections)

    places = []
    for name, kind, x, y in NAMES:
        meters = float(bilinear(z, x, y))
        if kind == "peak":
            n = max(1, 80//CELL)
            j, i = max(0, int(y//CELL)-n), max(0, int(x//CELL)-n)
            box = high[j:j+2*n+1, i:i+2*n+1]
            dj, di = np.unravel_index(box.argmax(), box.shape)
            x, y, meters = (i+di+.5)*CELL, (j+dj+.5)*CELL, float(box.max())
        places.append([name, kind, round(x), round(y), round(meters*3.28084/10)*10])

    data = {"road":{"points":points, "length":round(road.length, 2), "gate":gate_at, "booth":booth_at},
            "sections":keys, "joins":joins, "trees":{**trees, "road":[a]}, "steep":{**steep, "road":[b]},
            "scanned":{**lidar, "road":[c]}, "places":places, "steps":STEPS}
    Path("public/outdoors.js").write_text("const O="+json.dumps(data, separators=(",", ":"))+"\n")

    # Report what the route builder can and cannot reach from the road.
    parent = list(range(len(keys)))
    def root(n):
        while parent[n] != n:
            n = parent[n]
        return n
    for p, _, q, _, _ in joins:
        parent[root(p)] = root(q)
    apart = [f"{k}/{n}" for i, (k, n) in enumerate(keys) if root(i) != root(len(keys)-1)]
    share = {STEPS[i-1] if i else 0:round(100*float((group == i).mean()), 1) for i in range(6)}
    print(json.dumps({"joins":len(joins), "over15m":[j for j in joins if j[4] > JOIN], "notConnected":apart, "slopeShare":share,
                      "slope.png":Path("public/slope.png").stat().st_size, "outdoors.js":Path("public/outdoors.js").stat().st_size,
                      "roadMiles":round(road.length/1609.344, 2), "gateMile":round(at[gate_at]/1609.344, 2)}))
    print(places)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("elevation", type=Path, help="folder of USGS one-meter elevation tiles")
    build(parser.parse_args().elevation)

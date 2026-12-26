"""Build a first public/data.js and public/relief.jpg for a new area.

Starter script from the atlas wiki, in docs/wiki/.
Run from the repository root of your own copy. It overwrites both files.
"""
from collections import defaultdict
from pathlib import Path
import base64
import csv
import json
import re

import numpy as np
import rasterio
from rasterio.features import rasterize
import shapely as sh
from PIL import Image

from area import CELL, ENTRANCE, EPSG, GATE, HEIGHT, OUTLINE, TOP, TRAIL_ID, TRAIL_NAME, WEST, WIDTH, plain, stretch, to_grid, trail_lines

IN = Path("work")   # dem5.tif, trails.geojson, roads.geojson, places.csv, and lakes.geojson and streams.geojson if you have them
FEET = 3.28084
PX, PY = WIDTH//CELL, HEIGHT//CELL   # The size of the pictures. The surface has one height for every five pixels.

with rasterio.open(IN/"dem5.tif") as src:
    assert src.shape == (PY, PX) and src.res == (CELL, CELL), f"dem5.tif must be {PX} x {PY} cells of {CELL} m"
    assert src.crs.to_epsg() == EPSG and (src.bounds.left, src.bounds.top) == (WEST, TOP), "dem5.tif is not on the window"
    z = src.read(1).astype("f4")
    assert np.isfinite(z).all() and z.min() > -100, "dem5.tif has holes. Add another source or fill them first"

window = sh.box(0, 0, WIDTH, HEIGHT)
area = []   # Your outline, if you drew one. Trails that touch it stay whole, and the ground outside it is paler.
if OUTLINE:
    OUTLINE = sh.make_valid(sh.simplify(sh.transform(OUTLINE, lambda a: (a-[WEST, TOP])*[1, -1]), CELL))
    area = [[sh.get_coordinates(ring).round().tolist() for ring in (p.exterior, *p.interiors)] for p in sh.get_parts(OUTLINE) if p.geom_type == "Polygon"]
    np.save(IN/"inside.npy", rasterize([OUTLINE], (PY, PX), transform=rasterio.Affine(CELL, 0, 0, 0, CELL, 0)).astype(bool))
else:
    (IN/"inside.npy").unlink(missing_ok=True)


def read(name, key):
    """GeoJSON in longitude and latitude, grouped by a field, in atlas meters."""
    groups = defaultdict(list)
    path = IN/name
    if path.exists():
        for f in trail_lines(path) if name == "trails.geojson" else json.loads(path.read_text())["features"]:
            if not f["geometry"]:
                continue
            g = sh.force_2d(sh.geometry.shape(f["geometry"]))
            g = sh.transform(g, lambda a: (np.column_stack(to_grid.transform(*a.T))-[WEST, TOP])*[1, -1])
            groups[key(f["properties"])].append(g)
    return groups


def lines(geometries):
    """Joined, clipped to the window, longest part first."""
    parts = sh.get_parts(sh.union_all(geometries))
    whole = sh.line_merge(sh.MultiLineString([p for p in parts if p.geom_type == "LineString"]))
    cut = [p for p in sh.get_parts(sh.intersection(whole, window)) if p.geom_type == "LineString" and p.length > 10]
    return sorted(cut, key=lambda p: -p.length), not window.contains(whole)


def height(x, y):
    u, v = np.clip(np.asarray(x)/CELL-.5, 0, PX-1.001), np.clip(np.asarray(y)/CELL-.5, 0, PY-1.001)
    i, j = u.astype(int), v.astype(int)
    a, b = u-i, v-j
    return (z[j, i]*(1-a)+z[j, i+1]*a)*(1-b)+(z[j+1, i]*(1-a)+z[j+1, i+1]*a)*b


def profile(line):
    """A sample at most every 10 m, bilinear heights, five-point weighted average, in whole feet."""
    n = int(np.ceil(line.length/10))+1
    xy = sh.get_coordinates(sh.line_interpolate_point(line, np.linspace(0, line.length, n)))
    ft = np.convolve(np.pad(height(*xy.T)*FEET, 2, mode="edge"), np.array([1, 2, 3, 2, 1])/9, "valid")
    return {"length":round(line.length, 2), "points":[[round(x, 2), round(y, 2), round(f)] for (x, y), f in zip(xy.tolist(), ft.tolist())]}


# Share of each trail within 25 m of an OpenStreetMap path. Without osm.geojson every trail is marked for review.
osm = [g for group in read("osm.geojson", lambda p: 0).values() for g in group]
osm_tree = sh.STRtree(osm)


def agreement(profiles):
    points = sh.points([p[:2] for q in profiles for p in q["points"]])
    return round(100*len(np.unique(osm_tree.query(points, predicate="dwithin", distance=25)[0]))/len(points)) if osm else 0


def tidy(name):
    """NAMES IN CAPITALS become Names In Capitals. Other names stay as they are."""
    return re.sub(r"[^\W\d_]+(['\u2019\u02bb][^\W\d_]+)*", lambda m: m[0].capitalize(), name) if name.isupper() else name


names = {}
def trail_key(p):
    key = plain(p[TRAIL_ID])
    names.setdefault(key, tidy(plain(p[TRAIL_NAME])))
    return key

routes = {}
for key, geometries in sorted(read("trails.geojson", trail_key).items()):
    parts, clipped = lines(geometries)
    if not parts or OUTLINE and not any(p.intersects(OUTLINE) for p in parts):
        continue
    profiles = [profile(p) for p in parts]
    ft = [p[2] for q in profiles for p in q["points"]]
    routes[key] = {"name":names[key], "lines":[sh.get_coordinates(p).round(2).tolist() for p in parts],
                   "mi":round(sum(p.length for p in parts)/1609.344, 2), "lo":round(min(ft)/FEET), "hi":round(max(ft)/FEET), "old":None,
                   "clip":clipped, "profiles":profiles, "wilderness":"", "watershed":"", "bikeLimit":False, "osm":agreement(profiles)}

road_parts, _ = lines([g for group in read("roads.geojson", lambda p: 0).values() for g in group])
assert road_parts, "roads.geojson has no line inside the window"
if len(road_parts) > 1:
    print("Warning: the road is in", len(road_parts), "pieces. Fix this before the route planner or the LiDAR ride.")
roads = [sh.get_coordinates(p).round().tolist() for p in road_parts]
axis, sign = {"west":(0, 1), "east":(0, -1), "north":(1, 1), "south":(1, -1)}[ENTRANCE]
start = min((p for r in roads for p in (r[0], r[-1])), key=lambda p: sign*p[axis])

places = []
with open(IN/"places.csv", newline="") as fp:
    for r in csv.DictReader(fp):   # name,kind,lon,lat,zone,note,trails
        r = {k:plain(v or "") for k, v in r.items() if k}
        x, y = to_grid.transform(float(r["lon"]), float(r["lat"]))
        x, y = round(x-WEST), round(TOP-y)
        assert 0 <= x <= WIDTH and 0 <= y <= HEIGHT, r["name"]+" is outside the window"
        row = [r["name"], r["kind"], x, y, round(float(height(x, y))), r["zone"] or "sites"]
        places.append(row+[r["note"], r["trails"]] if r["kind"] == "PARKING" else row)

assert routes, "There are no trails inside the window. Check work/trails.geojson"
assert any(p[0] == GATE for p in places), f"GATE is {GATE!r}, but places.csv has: {', '.join(p[0] for p in places)}"

# Named water, if you downloaded it.
lakes = [[sh.get_coordinates(ring).round().tolist() for ring in (p.exterior, *p.interiors)]
         for group in read("lakes.geojson", lambda p: 0).values() for g in group
         for p in sh.get_parts(sh.intersection(sh.simplify(sh.make_valid(g), 2), window)) if p.geom_type == "Polygon" and p.area > 500]
streams = [sh.get_coordinates(sh.simplify(p, 2)).round().tolist() for p in lines([g for group in read("streams.geojson", lambda p: 0).values() for g in group])[0]]
others = [sh.get_coordinates(sh.simplify(p, CELL)).round().tolist() for p in lines([g for group in read("others.geojson", lambda p: 0).values() for g in group])[0]]   # Other main roads.

D = {"cities":[], "forest":[], "wilderness":[], "watershed":[], "lakes":lakes, "streams":streams, "roads":roads, "places":places, "routes":routes,
     "history":[], "bstCodes":[], "accessCodes":[], "upper":[], "osmLines":[], "osmWays":0, "wasatch":others,
     "junction":start, "canyonStart":start, "roadLabels":[start, start, start], "booth":start, "boothMiles":0}

if area:
    D["area"] = area

# The 3D surface: one height every five cells, little-endian. Tenths of a meter above -100 m, or whole meters in a copy made before that change.
mesh = np.asarray(Image.fromarray(z).resize((PX//5+1, PY//5+1), Image.Resampling.BILINEAR))
fine = "v=>v/10-100" in Path("public/app.js").read_text()
raw = base64.b64encode(np.rint((mesh.clip(-100, 6400)+100)*10 if fine else np.maximum(mesh, 0)).astype("<u2").tobytes()).decode()

# Relief: tinted heights, light from the northwest, and contours every 50 m, or closer in flat country.
steeper = stretch(float(z.min()), float(z.max()))/1.45
STEP = next(s for s in (50, 20, 10, 5, 2, 1) if s <= max(1, 72/steeper))
light = 0
for smooth in (1, 4, 12):
    small = np.asarray(Image.fromarray(z).resize((PX//smooth, PY//smooth), Image.Resampling.BOX))
    g = np.gradient(small, CELL*smooth)
    slope, aspect = np.arctan(1.6*steeper*np.hypot(*g)), np.arctan2(g[0], -g[1])
    one = np.sin(np.pi/4)*np.cos(slope)+np.cos(np.pi/4)*np.sin(slope)*np.cos(np.radians(135)-aspect)
    light = light+np.asarray(Image.fromarray(one.astype("f4")).resize((PX, PY), Image.Resampling.BICUBIC))/3
low, high = np.percentile(z, [1, 99])
stops = np.array([[232, 226, 190], [186, 206, 158], [146, 184, 146], [198, 204, 166], [252, 238, 218]], float)   # low to high
t = np.clip((z-low)/max(high-low, 1), 0, 1)*4
k = np.minimum(t.astype(int), 3)
color = stops[k]+(stops[k+1]-stops[k])*(t-k)[..., None]
color *= np.clip(.42+.72*light, .35, 1.03)[..., None]
band = np.floor(z/STEP)
edge = (band != np.roll(band, 1, 0)) | (band != np.roll(band, 1, 1))
edge[0] = edge[:, 0] = False
color[edge] *= .88
Image.fromarray(np.clip(color, 0, 255).astype("u1")).save("public/relief.jpg", quality=88)

Path("public/data.js").write_text(f"const Area={{width:{WIDTH},height:{HEIGHT},cell:{CELL}}}\nconst D="+json.dumps(D, separators=(",", ":"), ensure_ascii=False)
    +'\nconst imgs={"relief":"relief.jpg"}\nconst sheets=[]\nconst documentsByName={}\nconst raw=atob("'+raw+'")\n')
print(len(routes), "trails,", sum(len(r["profiles"]) for r in routes.values()), "profiles,", len(places), "places,", len(lakes), "lakes. Heights",
      round(float(z.min())), "to", round(float(z.max())), "m")

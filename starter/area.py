"""Settings for your area. Edit this file once. Every starter script reads it.

Starter script from the atlas wiki, in docs/wiki/.
"""
from pathlib import Path
import html
import json
import re
import sys

from pyproj import Transformer
import shapely as sh

# ---- Change these for your area ----
# Did you draw your area with starter/draw.py? Then leave these two as they are. The outline sets them.
WEST, TOP = 431000, 4510000           # northwest corner of the window, in meters
EPSG = 26912                          # NAD83 / UTM zone of the window, 26900 plus the zone number
ENTRANCE = "west"                     # the end of the road where visitors arrive: west, east, north or south
TIMEZONE = "America/Denver"           # a name from the IANA time zone list
CLOCK = "MT"                          # how the page labels local times
TITLE = "Example Canyon"              # the place, as visitors call it
PUBLISHER = "City of Example"
ROAD = "Example Canyon Road"          # the main road, as visitors call it
ROAD_ON_MAP = ""                      # its name or number in OpenStreetMap, if that is different, such as "NF 275"
GATE = "Upper trailhead"              # name of a place in places.csv near the far end of the road
WINTER_GATE = False                   # True if cars are stopped at GATE for the winter
RULES = "https://www.example.gov/"    # the land manager's page for access rules
CONTACT = "gis@example.gov"
COLOR = None                          # best fall color as month and day, such as "10-12", if someone local knows it. None uses satellites
STRETCH = None                        # how many times to stretch heights. None picks 1.45 for hills and more for flat country
TRAIL_ID, TRAIL_NAME = "trail_no", "trail_name"   # field names in work/trails.geojson
# ------------------------------------

DRAWN = Path("work/area.geojson")     # The outline of your area, in longitude and latitude. Any polygon file in this form works.
WIDTH, HEIGHT, CELL = 20000, 10000, 5   # Size of the window and of one picture cell, in meters
OUTLINE = None                        # The drawn area on the map grid


def shapes(found):
    """Every shape in a GeoJSON file. Rows without one are skipped."""
    rows = found.get("features", [found])
    return [sh.force_2d(sh.geometry.shape(g)) for g in (f.get("geometry", f) for f in rows) if g]


def plain(text):
    """A name from a public map or someone's file, on one line and without the characters that could add code to a web page."""
    return " ".join(re.sub(r'[<>"\\]', "", html.unescape(str(text))).split())


def has_name(properties):
    """True when a trail line has an ID, which may be 0, and a name."""
    return all(str("" if properties.get(k) is None else properties[k]).strip() for k in (TRAIL_ID, TRAIL_NAME))


def trail_lines(path):
    """The lines in a trail file, each with an ID and a name. Lines off the map may lack them and are skipped. Anything that would break a later step stops here with a plain message."""
    try:
        rows = [f for f in json.loads(path.read_text())["features"] if f.get("geometry") and "Line" in f["geometry"]["type"] and not sh.geometry.shape(f["geometry"]).is_empty]
    except Exception as error:
        sys.exit(f"{path} can't be read as GeoJSON ({error}). Export it again in longitude and latitude, EPSG 4326")
    bare = [f for f in rows if not has_name(f.get("properties") or {})]
    if here := sum(sh.geometry.shape(f["geometry"]).intersects(sh.box(*BBOX)) for f in bare):
        sys.exit(f"{here} lines in {path} have no {TRAIL_ID} or no {TRAIL_NAME}. Set TRAIL_ID and TRAIL_NAME in starter/area.py to the fields in your file, and give every line an ID and a name")
    return [f for f in rows if has_name(f.get("properties") or {})]


def window(found):
    """The zone, corner, size and detail that hold a whole drawn area, with a margin around it. It reads GeoJSON."""
    area = sh.union_all([p for g in shapes(found) for p in sh.get_parts(sh.make_valid(g)) if "Polygon" in p.geom_type])
    if area.is_empty:
        sys.exit("The drawn area has no polygon in it")
    if not (-180 <= area.bounds[0] and area.bounds[2] <= -60 and 15 <= area.bounds[1] and area.bounds[3] <= 72):
        sys.exit("The drawn area must be in longitude and latitude, inside the United States")
    zone = 26900+int((area.centroid.x+180)//6)+1
    grid = Transformer.from_crs(4326, zone, always_xy=True)
    area = sh.transform(area, lambda a: [*zip(*grid.transform(*a.T))])
    west, south, east, north = area.bounds
    margin = max(300, .03*max(east-west, north-south))
    wide, high = (max(0, 2000-side-2*margin)/2+margin for side in (east-west, north-south))   # At least 2 km each way.
    for cell in (2, 5, 10, 15, 20, 25, 30):
        step = 40*cell   # Whole steps, so every grid the scripts use fits.
        left, top = int((west-wide)//step)*step, -int((-north-high)//step)*step
        width, height = -int((left-east-wide)//step)*step, -int((south-high-top)//step)*step
        if max(width, height) <= 4096*cell and width*height <= 9e6*cell**2:
            return zone, left, top, width, height, cell, area
    sys.exit("This area is too large for one map. The limit is about 83 by 83 km. Draw a smaller one, or make two maps")


def detail(cell):
    """What a map with this cell size can show."""
    if cell <= 5:
        return "Fine enough for single bends in a trail and for slope angle"
    if cell == 10:
        return "Fine enough for trails, forest and slope angle. Small cliffs blur"
    return "Good for a whole forest at a glance. Too coarse for slope angle, and each drawn tree stands for many"


if DRAWN.exists() and Path(sys.argv[0]).name != "draw.py":   # The drawing page must open even when the saved outline can't be used.
    try:
        EPSG, WEST, TOP, WIDTH, HEIGHT, CELL, OUTLINE = window(json.loads(DRAWN.read_text()))
    except Exception as error:
        sys.exit(f"{DRAWN} can't be read as GeoJSON polygons ({error}). Draw the area again with starter/draw.py, or save a GeoJSON file there")

assert 26901 <= EPSG <= 26923, "EPSG must be a NAD83 UTM zone, 26901 to 26923"
assert ENTRANCE in ("west", "east", "north", "south"), "ENTRANCE must be west, east, north or south"
MERIDIAN = 6*(EPSG-26900)-183
to_grid = Transformer.from_crs(4326, EPSG, always_xy=True)
to_degrees = Transformer.from_crs(EPSG, 4326, always_xy=True)
BBOX = [round(v, 4) for v in to_degrees.transform_bounds(WEST, TOP-HEIGHT, WEST+WIDTH, TOP)]   # west, south, east, north
REGION = "AK" if BBOX[1] > 50 else "HI" if BBOX[2] < -140 else "PRVI" if BBOX[3] < 20 else "CONUS"   # which LANDFIRE map


def stretch(low, high):
    """Small rises would not show at Millcreek's 1.45, so flat country gets more, and so does a wider view."""
    wider = max(1, WIDTH/20000, HEIGHT/10000)**(1/3)
    return STRETCH or round(min(8*wider, max(1.45, 400*wider/max(high-low, 1))), 2)


if __name__ == "__main__":
    print(*BBOX, sep=",")
    size = f"{WIDTH/1000:g} x {HEIGHT/1000:g} km, {CELL} m cells, {WIDTH//CELL} x {HEIGHT//CELL} pixels. Corner {WEST} E, {TOP} N, EPSG {EPSG}"
    print("Window:", size+(f". Your area is {OUTLINE.area/1e6:.0f} km2" if OUTLINE else ". No area drawn"), file=sys.stderr)

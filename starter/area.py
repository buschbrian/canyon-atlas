"""Settings for your area. Edit this file once. Every starter script reads it.

Starter script from the atlas wiki, in docs/wiki/.
"""
from pyproj import Transformer

# ---- Change these for your area ----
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
STRETCH = None                        # how many times to stretch heights. None picks 1.45 for hills and up to 8 for flat country
TRAIL_ID, TRAIL_NAME = "trail_no", "trail_name"   # field names in work/trails.geojson
# ------------------------------------

assert 26901 <= EPSG <= 26923, "EPSG must be a NAD83 UTM zone, 26901 to 26923"
assert ENTRANCE in ("west", "east", "north", "south"), "ENTRANCE must be west, east, north or south"
MERIDIAN = 6*(EPSG-26900)-183
to_grid = Transformer.from_crs(4326, EPSG, always_xy=True)
to_degrees = Transformer.from_crs(EPSG, 4326, always_xy=True)
BBOX = [round(v, 4) for v in to_degrees.transform_bounds(WEST, TOP-10000, WEST+20000, TOP)]   # west, south, east, north
REGION = "AK" if BBOX[1] > 50 else "HI" if BBOX[2] < -140 else "PRVI" if BBOX[3] < 20 else "CONUS"   # which LANDFIRE map


def stretch(low, high):
    """Small rises would not show at Millcreek's 1.45, so flat country gets more."""
    return STRETCH or round(min(8, max(1.45, 400/max(high-low, 1))), 2)


if __name__ == "__main__":
    print(*BBOX, sep=",")

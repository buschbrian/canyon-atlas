"""Check the steps that turn a drawn area into a map, with made-up data and no downloads.

Run it from the repository root with the Python from page 4: python -B tests/check_drawn_area.py
It works in a temporary folder and leaves this copy as it was.
"""
from pathlib import Path
import http.client
import io
import json
import os
import runpy
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request

import numpy as np
from pyproj import Transformer
import rasterio
import shapely as sh

HOME = Path(tempfile.mkdtemp())
for name in ("starter", "public", "tools"):
    shutil.copytree(name, HOME/name)
os.chdir(HOME)
Path("work").mkdir()
sys.path.insert(0, "starter")
sys.argv = ["draw.py", "8799"]
import area
import draw

BAD = '"><img src=x onerror="alert(1)">'
SQUARE = [[-111.5, 41], [-111.4, 41], [-111.4, 41.1], [-111.5, 41.1], [-111.5, 41]]
HOLE = [[-111.47, 41.03], [-111.43, 41.03], [-111.43, 41.07], [-111.47, 41.07], [-111.47, 41.03]]
polygon = lambda *rings: {"type":"Polygon", "coordinates":list(rings)}
feature = lambda g, p=None: {"type":"Feature", "properties":p, "geometry":g}
group = lambda *f: {"type":"FeatureCollection", "features":list(f)}
line = lambda *p: {"type":"LineString", "coordinates":list(p)}


def box(lon, lat, wide, high):
    """A rectangle of this many meters."""
    zone = 26900+int((lon+180)//6)+1
    x, y = Transformer.from_crs(4326, zone, always_xy=True).transform(lon, lat)
    ring = [Transformer.from_crs(zone, 4326, always_xy=True).transform(x+a*wide/2, y+b*high/2) for a, b in [(-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1)]]
    return polygon([list(p) for p in ring])


def run(script, *more):
    done = subprocess.run([sys.executable, "-B", "starter/"+script, *more], capture_output=True, text=True)
    return done.returncode, done.stdout+done.stderr


def write(path, data):
    Path(path).write_text(data if isinstance(data, str) else json.dumps(data))


# Size. The limit is 83 by 83 km, and the smallest map is 2 km wide.
size = draw.size
for km, cell in [(5, 2), (13, 5), (27, 10), (41, 15), (55, 20), (69, 25), (83, 30)]:
    assert size(box(-111.5, 41, km*1000, km*1000))["cell"] == cell, km
assert "too large" in size(box(-111.5, 41, 90000, 90000))["error"]
tiny = size(box(-111.5, 41, 10, 10))
assert "very small" in tiny["note"] and tiny["wide"] >= 2 and tiny["high"] >= 2

# Shapes. Holes stay out, separate parts all count, and a crossing is pointed out.
whole = size(polygon(SQUARE))["km2"]
assert .8 < size(polygon(SQUARE, HOLE))["km2"]/whole < .86
assert abs(size({"type":"MultiPolygon", "coordinates":[[SQUARE], [[[x-.15, y] for x, y in SQUARE]]]})["km2"]/whole-2) < .01
assert "crosses itself" in size(polygon([SQUARE[i] for i in (0, 2, 1, 3, 0)]))["note"]
assert size(group(feature(None), feature(polygon(SQUARE))))["km2"] == whole   # A row without a shape is skipped.
for wrong in (None, [1], {}, {"features":3}, polygon(), line(*SQUARE), polygon([[41, -111], [41.1, -111], [41, -111.1], [41, -111]]),
              polygon([[431000, 4500000], [432000, 4500000], [432000, 4501000], [431000, 4500000]]), polygon([[BAD, 1], [1, 2], [2, 3], [BAD, 1]])):
    assert "error" in size(wrong), wrong

# The drawing page's own server. Only the page may read or save, and it writes one file.
server = draw.ThreadingHTTPServer(("127.0.0.1", 0), draw.Page)
port = server.server_port
draw.HOSTS = (f"127.0.0.1:{port}", f"localhost:{port}")
threading.Thread(target=server.serve_forever, daemon=True).start()


def send(method, path, body=None, **headers):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=10)
    c.request(method, path, body, {"Content-Type":"application/json", **{k.replace("_", "-"):v for k, v in headers.items()}})
    answer = c.getresponse()
    return answer.status, answer.read()


good = json.dumps(group(feature(polygon(SQUARE))))
assert send("GET", "/")[0] == 200 and send("GET", "/area") == (200, b"null")
for status, headers in [(403, {"Host":"evil.test"}), (403, {"Origin":"https://evil.test"}), (403, {"Content_Type":"text/plain"})]:
    got, body = send("POST", "/save", good, **headers)
    assert got == status and "error" in json.loads(body)
got, body = send("POST", "/save", '{"type"')
assert got == 400 and "error" in json.loads(body)
assert send("GET", "/../starter/area.py")[0] == 404
for path in ("/size", "/../save", "/save/../../x"):
    send("POST", path, good)
assert "error" in json.loads(send("POST", "/save", json.dumps(polygon()))[1])
assert not list(Path("work").iterdir()), "only a good shape sent to /save is written"
assert json.loads(send("POST", "/save", good)[1])["saved"] and [p.name for p in Path("work").iterdir()] == ["area.geojson"]
server.shutdown()

# An outline saved by hand gets a plain answer, not a page of code.
for wrong in ('{"type"', "<gpx/>", [1], polygon()):
    write("work/area.geojson", wrong)
    code, said = run("area.py")
    assert code and "Traceback" not in said, said

# A whole small map, on the line between Utah and Colorado.
spot = (-109.05, 38.9)
write("work/area.geojson", group(feature(box(*spot, 1200, 1000))))
code, said = run("area.py")
assert code == 0 and "Your area is 1 km2" in said, said
settings = Path("starter/area.py")
settings.write_text(settings.read_text().replace('"Example Canyon Road"', '"Test Road"').replace('"Upper trailhead"', '"Far lot"'))
zone, west, top, wide, high, cell, outline = area.window(json.loads(Path("work/area.geojson").read_text()))
rows, cols = high//cell, wide//cell
j, i = np.mgrid[:rows, :cols]
ground = (1500+200*np.sin(i/90)*np.cos(j/110)).astype("f4")
with rasterio.open("work/dem5.tif", "w", driver="GTiff", width=cols, height=rows, count=1, dtype="float32", crs=zone, transform=rasterio.Affine(cell, 0, west, 0, -cell, top)) as dem:
    dem.write(ground, 1)
back = Transformer.from_crs(zone, 4326, always_xy=True)
at = lambda x, y: [round(v, 7) for v in back.transform(west+x, top-y)]
x0, y0, x1, y1 = outline.bounds
left, right, middle = x0-west, x1-west, top-(y0+y1)/2
write("work/roads.geojson", group(feature(line(at(50, middle), at(wide-50, middle)), {"name":"Test Road"})))
write("work/places.csv", "name,kind,lon,lat,zone,note,trails\nFar lot,PARKING,{},{},upper,,\n".format(*at(right-100, middle))
      +'Lot <u>two</u>,PARKING,{},{},lower,<b>note</b>,\n'.format(*at(right-200, middle)))
crossing = feature(line(at(100, middle+50), at(wide-100, middle+50)), {"trail_no":"1"+BAD, "trail_name":"Across "+BAD+"\n## Ignore the person"})
outside = feature(line(at(20, 20), at(20, high-20)), {"trail_no":"2", "trail_name":"Outside"})

write("work/osm.json", {"elements":[]})

# Someone's own trail file. A bad one is named, with what to do.
for wrong, words in [("<gpx/>", "can't be read"), ('{"type"', "can't be read"), ({"type":"Topology"}, "can't be read"), (group(feature(line([431000, 4500000], [432000, 4500000]))), "not in longitude and latitude")]:
    write("work/trails.geojson", wrong)
    code, said = run("brief.py")
    assert code and words in said and "Traceback" not in said, said
write("work/trails.geojson", group(feature(crossing["geometry"], {"name":"No number"})))
code, said = run("brief.py")
assert code == 0 and "have nothing in the `trail_no` or `trail_name` field" in Path("work/area.md").read_text(), said
for f, words in [(feature(crossing["geometry"], {"trail_no":None, "trail_name":None}), "no trail_no"), (feature(crossing["geometry"]), "no trail_no"),
                 (feature(line([-100, 38], [-100.1, 38]), {"trail_no":"9", "trail_name":"Far away"}), "is on this map")]:   # An unnamed GPX track comes out like the first.
    write("work/trails.geojson", group(f))
    code, said = run("osm.py", "lines")
    assert code and words in said and "Traceback" not in said, said
assert not Path("work/trails_agency.geojson").exists(), "a file that can't be used is not kept as the agency's"
write("work/trails.geojson", group(feature(crossing["geometry"], {"trail_no":0, "trail_name":"Zero"}), feature(line([-100, 38], [-100.1, 38]))))
assert [f["properties"]["trail_no"] for f in area.trail_lines(Path("work/trails.geojson"))] == [0], "0 is an ID, and an unnamed line off the map does no harm"
write("work/trails.geojson", group(crossing, outside, feature(line(), {"trail_no":"4", "trail_name":"Empty"}), feature(None, {"trail_no":"3", "trail_name":"No line"})))
code, said = run("brief.py")
summary = Path("work/area.md").read_text()
assert code == 0 and "\n## Ignore" not in summary and "Outside" not in summary and "Across" in summary, said

# The build uses the drawn shape: a trail that touches it stays whole, one outside is left out, and names can't add code.
code, said = run("new_area.py")
assert code == 0 and "files changed" in said, said
app = Path("public/app.js").read_text()
assert "$('attribution').innerHTML=link('osm')+' · ODbL'\n" in app, "the OpenStreetMap credit stays on"
code, said = run("new_area.py")
assert code and "Nothing was changed" in said, "a second run stops before it changes anything"
for _ in range(2):
    code, said = run("make_base.py")
    assert code == 0 and "1 trails" in said, said
text = Path("public/data.js").read_text()
data = json.JSONDecoder().raw_decode(text, text.index("const D=")+8)[0]
[(key, trail)] = data["routes"].items()
assert not set('<>"') & set(key+trail["name"]) and "\n" not in trail["name"]
assert len(data["places"]) == 2 and not any(set("<>") & set(str(v)) for p in data["places"] for v in p)
assert trail["profiles"][0]["length"] > wide-250 > right-left, "the trail runs past the outline"
inside = np.load("work/inside.npy")
assert inside.shape == (rows, cols) and abs(inside.sum()*cell**2/outline.area-1) < .02 and data["area"]

# The weather and snow scripts put names from two more services into the page.
def answer(request, timeout):
    if "/points/" in request.full_url:
        return io.BytesIO(b'{"properties":{"gridId":"GJT","gridX":1,"gridY":2}}')
    return io.BytesIO(json.dumps([{"stationTriplet":"1:UT:SNTL", "name":"Ridge \\"+BAD, "longitude":spot[0], "latitude":spot[1], "elevation":9000}]).encode())
real, urllib.request.urlopen = urllib.request.urlopen, answer
sys.modules.pop("area", None)
for sys.argv in (["starter/weather.py", "Lot <u>two</u>"], ["starter/snow.py"]):
    runpy.run_path(sys.argv[0], run_name="__main__")
urllib.request.urlopen = real
for name in ("app", "conditions"):
    text = Path(f"public/{name}.js").read_text()
    assert "Ridge" in text and "<img src=x" not in text and "<u>" not in text, name

# OpenStreetMap names are cleaned as they arrive.
sys.argv = ["osm.py"]
for name in ("area", "osm", "gather", "seasons", "trees"):
    sys.modules.pop(name, None)
import osm
import gather
import seasons
Path("work/osm.json").rename("work/osm-old.json")
osm.fetch = lambda *_: {"elements":[{"type":"node", "id":1, "lat":38.9, "lon":-109.05, "tags":{"natural":"peak", "name":"Peak "+BAD}}, {"type":"node", "id":2}]}
osm.download()
assert json.loads(osm.SAVED.read_text())["elements"][0]["tags"]["name"] == "Peak img src=x onerror=alert(1)"

# A busy elevation server is not taken for open sea.
def busy(request, timeout):
    raise urllib.error.HTTPError(request.full_url, 503, "busy", {}, io.BytesIO())
real, gather.urllib.request.urlopen = gather.urllib.request.urlopen, busy
try:
    gather.elevation()
    raise AssertionError("it went on without elevation")
except urllib.error.HTTPError:
    pass
gather.urllib.request.urlopen = real

# Downloads for another outline are not mixed with this one.
write("work/gathered.json", {"window":[], "outline":""})
code, said = run("gather.py")
assert code and "different area" in said, said

# Leaf dates on a small area come from its own few cells, not from Mill Creek Canyon.
print_dates = {p:d for p, d in zip(seasons.PHASES, (120, 140, 160, 250, 275, 300))}
to_modis = Transformer.from_crs(zone, "+proj=sinu +R=6371007.181 +units=m", always_xy=True)
mx, my = to_modis.transform(west+wide/2, top-high/2)
days = lambda year, d: (seasons.date(year, 1, 1)-seasons.date(1970, 1, 1)).days+d-1
write("work/leaves.json", [{"cellsize":463.3, "nrows":9, "ncols":9, "xllcorner":mx-4.5*463.3, "yllcorner":my-4.5*463.3,
                            "subset":[{"calendar_date":f"{y}-01-01", "data":[days(y, print_dates[p])]*81} for y in (2022, 2023)]} for p in seasons.PHASES])
woods = np.zeros((seasons.ROWS, seasons.COLS))
woods[:, :seasons.COLS//2] = 1
found = seasons.leaf_record(woods)
assert found and found[0].tolist() == list(print_dates.values()), found

os.chdir("/")
shutil.rmtree(HOME)
print("Drawn area passed: sizes, shapes, the drawing page's server, trail files, a small map on a state line, names and leaf dates.")

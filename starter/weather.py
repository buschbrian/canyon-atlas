"""Turn on National Weather Service forecasts for up to three places. Works in every state.

Starter script from the atlas wiki, in docs/wiki/. Run it after new_area.py, with names from places.csv,
or from names.csv for a peak. Text after = is a shorter label for the button:
python starter/weather.py "Lower lot" "Big Peak=High crest"
"""
from pathlib import Path
import csv
import json
import re
import sys
import urllib.request

from area import TOP, WEST, plain, to_grid, to_degrees

APP, PAGE, HOST = Path("public/app.js"), Path("public/index.html"), Path("public/staticwebapp.config.json")
SERVICE = "https://api.weather.gov"
known = {}
if Path("work/names.csv").exists():
    for r in csv.DictReader(open("work/names.csv")):
        known[r["name"]] = to_degrees.transform(WEST+float(r["x"]), TOP-float(r["y"]))
known |= {r["name"]:(float(r["lon"]), float(r["lat"])) for r in csv.DictReader(open("work/places.csv"))}
names = [n.partition("=") for n in sys.argv[1:]]
assert 1 <= len(names) <= 3, "Give one to three place names, each in quotes"
points = []
for name, _, label in names:
    assert name in known, f"{name!r} is not in work/places.csv or work/names.csv. They have: {', '.join(known)}"
    lon, lat = known[name]
    request = urllib.request.Request(f"{SERVICE}/points/{lat:.4f},{lon:.4f}", headers={"User-Agent":"atlas-builder"})
    grid = json.load(urllib.request.urlopen(request, timeout=30))["properties"]
    x, y = to_grid.transform(lon, lat)
    point = {"name":plain(name), "label":plain(label or name), "grid":f"{grid['gridId']}/{grid['gridX']},{grid['gridY']}", "lat":round(lat, 4), "lon":round(lon, 4),
             "x":round(x-WEST), "y":round(TOP-y)}
    points.append(" "+json.dumps(point, ensure_ascii=False))
    print(f"{name}: forecast office {grid['gridId']}, grid {grid['gridX']},{grid['gridY']}")

app, page, host = (p.read_text() for p in (APP, PAGE, HOST))
app, n = re.subn(r"^const pointsWX=\[.*?\n\]$", lambda m: "const pointsWX=[\n"+",\n".join(points)+"\n]", app, flags=re.S | re.M)
app = app.replace("async function loadWeather(){\n return\n", "async function loadWeather(){\n").replace("/gridpoints/SLC/", "/gridpoints/")
assert n == 1 and "/gridpoints/'+wx.grid" in app, "public/app.js has changed. Follow page 11 by hand"
if 'data-nav="Weather"' not in page:
    assert page.count('<button data-nav="Land"') == 1, "public/index.html has changed. Add the Weather button by hand"
    page = page.replace('<button data-nav="Land"', '<button data-nav="Weather">Weather</button><button data-nav="Land"')
if SERVICE not in host:
    host = host.replace("connect-src 'self'", "connect-src 'self' "+SERVICE)
for path, text in [(APP, app), (PAGE, page), (HOST, host)]:
    path.write_text(text)
print("The Weather tab is on.")

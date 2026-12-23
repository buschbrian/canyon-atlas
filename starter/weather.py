"""Turn on National Weather Service forecasts for up to three of your places. Works in every state.

Starter script from the atlas wiki, in docs/wiki/. Run it after new_area.py, with names from places.csv:
python starter/weather.py "Lower lot" "Upper trailhead"
"""
from pathlib import Path
import csv
import json
import re
import sys
import urllib.request

from area import TOP, WEST, to_grid

APP, PAGE, HOST = Path("public/app.js"), Path("public/index.html"), Path("public/staticwebapp.config.json")
SERVICE = "https://api.weather.gov"
known = {r["name"]:r for r in csv.DictReader(open("work/places.csv"))}
names = sys.argv[1:]
assert 1 <= len(names) <= 3, "Give one to three place names, each in quotes"
points = []
for name in names:
    assert name in known, f"{name!r} is not in work/places.csv. It has: {', '.join(known)}"
    lon, lat = float(known[name]["lon"]), float(known[name]["lat"])
    request = urllib.request.Request(f"{SERVICE}/points/{lat:.4f},{lon:.4f}", headers={"User-Agent":"atlas-builder"})
    grid = json.load(urllib.request.urlopen(request, timeout=30))["properties"]
    x, y = to_grid.transform(lon, lat)
    point = {"name":name, "label":name, "grid":f"{grid['gridId']}/{grid['gridX']},{grid['gridY']}", "lat":round(lat, 4), "lon":round(lon, 4),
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

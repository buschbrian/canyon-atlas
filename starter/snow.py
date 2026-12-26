"""Show live snow depth from the nearest SNOTEL stations on the Weather tab. Western states and Alaska only.

Starter script from the atlas wiki, in docs/wiki/. Run it after weather.py:
python starter/snow.py                  use the one or two nearest stations
python starter/snow.py 427:MT:SNTL      use the stations you name, three at most
"""
from pathlib import Path
import json
import re
import sys
import urllib.request

import shapely as sh

from area import HEIGHT, TOP, WEST, WIDTH, plain, to_grid

APP, FEEDS, HOST = Path("public/app.js"), Path("public/conditions.js"), Path("public/staticwebapp.config.json")
if 'data-nav="Weather"' not in Path("public/index.html").read_text():
    sys.exit("The Weather tab is off. Run starter/weather.py first")
SERVICE = "https://wcc.sc.egov.usda.gov"
NEAR = 15000   # A station farther than this from the window says little about it.
WINDOW = sh.box(WEST, TOP-HEIGHT, WEST+WIDTH, TOP)

request = urllib.request.Request(SERVICE+"/awdbRestApi/services/v1/stations?stationTriplets=*:*:SNTL&activeOnly=true", headers={"User-Agent":"atlas-builder"})
stations = {}
for s in json.load(urllib.request.urlopen(request, timeout=60)):
    away = WINDOW.distance(sh.Point(to_grid.transform(s["longitude"], s["latitude"])))
    stations[s["stationTriplet"]] = (away, s)
if sys.argv[1:]:
    assert len(sys.argv) <= 4 and all(k in stations for k in sys.argv[1:]), "Name one to three stations, such as 427:MT:SNTL"
    picked = [stations[k] for k in sys.argv[1:]]
else:
    picked = [p for p in sorted(stations.values(), key=lambda p: p[0])[:2] if p[0] <= NEAR]
if not picked:
    sys.exit(f"No SNOTEL station within {NEAR/1609.344:.0f} miles of the window. Nothing was changed. Eastern states and most of California have none")

rows = []
for away, s in picked:
    note = "In this area" if away == 0 else f"{away/1609.344:.0f} miles outside this map"
    rows.append({"id":plain(s["stationTriplet"]), "name":plain(s["name"]), "feet":round(s["elevation"]), "note":note})
    print(f"{s['stationTriplet']}: {s['name']}, {s['elevation']:.0f} ft, {note.lower()}")

app, feeds, host = (p.read_text() for p in (APP, FEEDS, HOST))
zone = {s.get("dataTimeZone", -8) for _, s in picked}
assert len(zone) == 1, "These stations keep different clocks. Use one of them"
feeds, clock = re.subn(r":00[+-]\d\d:00'\)", f":00{int(zone.pop()):+03d}:00')", feeds)
feeds, a = re.subn(r"^const snowStations=\[.*?\]$", lambda m: "const snowStations="+json.dumps(rows, ensure_ascii=False), feeds, flags=re.S | re.M)
# Only the stations. The other feeds in Millcreek's loadWinter are for Utah, or need permission.
feeds, b = re.subn(r"^async function loadWinter\(\)\{\n.*?^\}$", lambda m: """async function loadWinter(){
 if(Winter.loading)return
 Winter.loading=true;updateWinter()
 const day=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10)
 await getJSON('"""+SERVICE+"""/awdbRestApi/services/v1/data?stationTriplets='+snowStations.map(s=>s.id).join()+
  '&elements=SNWD,WTEQ,TOBS&duration=HOURLY&returnFlags=true&beginDate='+day(-10)+'&endDate='+day(1)).then(v=>{
   if(Array.isArray(v)){Winter.snow=v;Winter.snowAt=Date.now()}
  }).catch(()=>{})
 Winter.loading=false;updateWinter()
}""", feeds, flags=re.S | re.M)
assert a == b == clock == 1, "public/conditions.js has changed. Follow page 11 by hand"
app = re.sub(r"\+\n '<section class=\"sensor\"><div class=\"caps\">Snow on the ground now.*?</section>'", "", app)   # From an earlier run.
after = " '<p class=\"sub\">Forecasts reflect a grid area, not a trail surface.</p>'"
assert app.count(after) == 1 and 'id="snowBody"' not in app, "public/app.js has changed. Follow page 11 by hand"
links = " &nbsp; ".join(f'<a href="{SERVICE}/nwcc/site?sitenum={r["id"].split(":")[0]}" target="_blank" rel="noopener">{r["name"]} station ↗</a>' for r in rows)
app = app.replace(after, after+"+\n '<section class=\"sensor\"><div class=\"caps\">Snow on the ground now</div><div id=\"snowBody\">'+snowBody()+'</div>"
                      "<p class=\"sub\">Each station measures one spot. Depth on a trail can differ a lot.</p><p>"+links.replace("'", "\\'")+"</p></section>'")
if SERVICE not in host:
    host = host.replace("connect-src 'self'", "connect-src 'self' "+SERVICE)
for path, text in [(APP, app), (FEEDS, feeds), (HOST, host)]:
    path.write_text(text)
print("Live snow depth is on the Weather tab.")

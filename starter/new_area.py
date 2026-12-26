"""Point a fresh copy of the atlas at a new area.

Starter script from the atlas wiki, in docs/wiki/.
Fill in starter/area.py first. Then run this once, from the repository root of your own copy.
It changes coordinates and settings, turns every live feed off, and removes the Millcreek
access rules, feature lists and data files. It stops if a line it expects has changed.
"""
from pathlib import Path
import csv
import html
import json
import re
import numpy as np
import rasterio

from area import (CELL, CLOCK, CONTACT, ENTRANCE, EPSG, GATE, HEIGHT, MERIDIAN, OUTLINE, PUBLISHER, ROAD, RULES, TIMEZONE, TITLE, TOP,
                  WEST, WIDTH, WINTER_GATE, stretch)

with rasterio.open("work/dem5.tif") as src:
    assert src.crs.to_epsg() == EPSG and (src.bounds.left, src.bounds.top) == (WEST, TOP), "work/dem5.tif is not on the window"
    z = src.read(1)
    LOW, HIGH = float(z.min()), float(z.max())
    MIDDLE, STRETCH = round((LOW+HIGH)/2), stretch(LOW, HIGH)
    assert z.min() > -100, "work/dem5.tif has holes. Fill them first"
    FLAT = float((np.hypot(*np.gradient(z.astype("f4"), CELL)) > np.tan(np.radians(25))).mean()) < .0001
    COARSE = CELL > 10   # Cells this wide cut the tops off steep slopes, so their angle would read too low.
quote = lambda s: json.dumps(html.escape(s, quote=False), ensure_ascii=False)
files = {}


def edit(name, find, new, count=1):
    """Replace exact text, or a compiled pattern, exactly count times."""
    text = files.get(name) or Path(name).read_text()
    if isinstance(find, re.Pattern):
        text, n = find.subn(lambda m: new, text)
    else:
        n = text.count(find)
        text = text.replace(find, new)
    assert n == count, f"{name}: expected {count} of {find!r}, found {n}. Nothing was changed"
    files[name] = text


def function(name, call, body):
    """Replace a whole function in one of the page scripts."""
    edit(name, re.compile(r"^function "+re.escape(call)+r"\{(?:[^\n]*\}$|\n.*?^\}$)", re.S | re.M), "function "+call+"{\n "+body+"\n}")


APP, WINTER, TRIPS, FLIGHT, TREES = ("public/"+n+".js" for n in ["app", "conditions", "outings", "flight", "forest"])

# Position. MERIDIAN is the central meridian of the UTM zone.
edit(WINTER, "431000", str(WEST), 3)
edit(WINTER, "4510000", str(TOP), 3)
edit(WINTER, "lon:-111+", f"lon:{MERIDIAN}+")
edit(WINTER, "(lon+111)", f"(lon+{-MERIDIAN})")
edit(WINTER, "outSR=26912", f"outSR={EPSG}")
for name, count in [(APP, 6), (FLIGHT, 5), (TREES, 1), (TRIPS, 1)]:
    edit(name, re.compile(r"-2050\)"), f"{-MIDDLE:+d})", count)   # Below sea level this reads +5, because --5 is not JavaScript.

# Heights. New maps keep tenths of a meter, from 100 m below sea level, so that flat ground does not turn into steps.
edit(APP, "const mesh=new Uint16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer)", "const mesh=Float32Array.from(new Uint16Array(Uint8Array.from(raw,c=>c.charCodeAt(0)).buffer),v=>v/10-100)")
for name, count in [(APP, 4), (FLIGHT, 1), (TRIPS, 1)]:
    edit(name, "1.133*(", f"{STRETCH*.61566/.788:.3f}*(", count)
for name, find, count in [(APP, ")*1.45", 2), (APP, "1.45× vertical scale", 1), (TREES, ")*1.45}", 1), (FLIGHT, ")*1.45+3)", 1), (FLIGHT, "flightRise/1.45", 1)]:
    edit(name, find, find.replace("1.45", f"{STRETCH:g}"), count)
if STRETCH > 1.45:   # Flyovers use nearly true heights. Trees keep their size there while the ground is pressed down.
    edit(FLIGHT, "Forest.uniforms.tall.value=1\n", f"Forest.uniforms.tall.value={STRETCH/1.45:.3g}\n")
if OUTLINE or STRETCH > 1.45 or (HIGH-MIDDLE)*STRETCH > 1050:   # The sides of the block reach below the lowest ground.
    edit(APP, "p.getZ(id):-1350)", f"p.getZ(id):{-round((HIGH-MIDDLE)*STRETCH)-round(300*min(1, max(WIDTH/20000, HEIGHT/10000)))})")
NAMES = Path("work/names.csv")
if NAMES.exists() and not any(r["kind"] == "peak" for r in csv.DictReader(NAMES.open())):
    edit(APP, "lake:1.6,pass:2.2,basin:2.2,spring:4}", "lake:.7,pass:2.2,basin:.7,spring:1.2}")   # With no peaks, water leads.

# Time and sun. The sun is worked out for the middle of the window.
for name, count in [(APP, 2), (WINTER, 4)]:
    edit(name, "America/Denver", TIMEZONE, count)
for name, count in [(APP, 4), (WINTER, 4)]:
    edit(name, re.compile(r" MT(?![A-Za-z])"), " "+CLOCK, count)
edit(WINTER, "+7*3600000", f"+{round(-MERIDIAN/15)}*3600000")
edit(WINTER, "lat=40.692,lon=-111.70", "lat=toLatLon(WIDE/2,HIGH/2).lat,lon=toLatLon(WIDE/2,HIGH/2).lon")
edit(APP, "season:true", "season:false")   # The snow line and leaf dates describe the Wasatch.
edit(APP, "cities:true", "cities:false")

# Live feeds stay off until you choose your own.
edit(APP, "async function loadWeather(){", "async function loadWeather(){\n return")
edit(WINTER, "async function loadWinter(){", "async function loadWinter(){\n return")
edit("public/staticwebapp.config.json", re.compile(r"connect-src [^;]+;"), "connect-src 'self';")

# Access rules. Nothing is stated until someone has read the official source.

files["public/access.js"] = """// Access rules that no agency publishes as a live feed. Add each one with its dates and official link.
const Access={reviewed:'',reviewBy:'',usual:['',''],fees:{},booth:[],
 links:{},
 periods:[]}
const accessPeriod=d=>Access.periods.find(p=>p.from<=d&&d<=p.to)
const rulesOverdue=()=>!Access.reviewBy||today()>Access.reviewBy
const plainDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric',year:'numeric'})
"""
function(APP, "dayRules(d)", """const p=accessPeriod(d),is=kind=>p?.kind===kind,md=d.slice(5)
 return {cold:md>='11-01'||md<='03-31',spring:false,works:is('works'),closed:is('closed'),announced:is('announced'),valid:false,
  blocked:is('closed'),odd:Number(d.slice(8))%2===1,source:p?.source||'rules',road:p?.road||'Check road access',
  info:p?.info||'No dated notice in this edition covers this day.',dogs:'Check dog rules',bikes:'Check bicycle rules'}""")
function(APP, "overdueNote()", """return rulesOverdue()?'<div class="notice">'+icon('date')+'<div><b>Check access rules before you go</b><br>'+
  (Access.reviewed?'These rules were last checked '+plainDate(Access.reviewed)+'. ':'This edition holds no local rules. ')+link('rules')+'</div></div>':''""")
function(APP, "routeAdvice(k)", "return '<p class=\"notice\">Check dog, bicycle and access rules for this trail. '+link('rules')+'</p>'")
function(APP, "roadNote(upper)", "return ''")
function(APP, "entrancePanel()", "return ''")
function(TRIPS, "tripRules()", "return '<p class=\"notice\">Check dog, bicycle and access rules along this route. '+link('rules')+'</p>'")
edit(APP, "$('reviewed').textContent='Rules checked '+plainDate(Access.reviewed)", "$('reviewed').textContent=Access.reviewed?'Rules checked '+plainDate(Access.reviewed):'No local rules entered'")
edit(APP, "$('parity').textContent=(dayRules(date).odd?'Odd':'Even')+' day'", "$('parity').textContent=''")

# Panels and lists.
function(APP, "plan()", """const q=dayRules(date)
 return '<div class="line"><h2>Plan your visit</h2><button class="textbtn" data-nav="Trails">Find a trail →</button></div>'+overdueNote()+(Access.reviewed?ruleCard('road','Road access',q.road,q.info,link(q.source)):'')+
 '<button class="entrance routeLink" id="openTrip"><span><b>Build a route</b><small>Distance, time, sun and turnaround</small></span><span>Start →</span></button>'+
 linkRow('PARKING','Parking')+'<p><a href="Sources.html" target="_blank" rel="noopener">Map sources ↗</a></p><div id="offlineBox">'+offlineHTML()+'</div>'""")
function(APP, "activityMessage()", "return '<p>Choose a trail for its elevation profile. Check access and conditions before visiting.</p>'")
function(APP, "evidence(k)", """return '<details class="more evidence"><summary>Trail alignment</summary><p>'+R[k].osm+'% of profile points lie within 25 m of a mapped OpenStreetMap path. This does not establish permission or continuity.</p><p>'+link('osm')+'</p></details>'""")
function(APP, "zoneOf(p)", "return 'lower'")
edit(APP, "const activities=['All','Hike','Bike','XC ski','Backcountry','BST']", "const activities=['All']")
edit(APP, re.compile(r"^const localHikes=\[.*?\]$", re.M), "const localHikes=Object.keys(D.routes)")
edit(APP, re.compile(r"^const (bikeRoutes)=\[.*?\]$", re.M), "const bikeRoutes=[]")
edit(APP, re.compile(r"^const (skiRoutes)=\[.*?\]$", re.M), "const skiRoutes=[]")
edit(APP, re.compile(r"^const picnic=\{.*?\n\}$", re.S | re.M), "const picnic={}")
edit(APP, re.compile(r"^const picnicText=\{.*?\n\}$", re.S | re.M), "const picnicText={}")
edit(APP, re.compile(r"^const layers=\[.*?\]\]$", re.S | re.M), "const layers=[\n ['roads','Road','#d1a049',''],\n ['trails','Trails','#164e46','See Sources for the agency and date.'],\n ['places','Trailheads','#173c32',''],\n ['streams','Water','#2588a6','See Sources for the agency and date.']]")
edit(APP, "...O.places,['Millcreek','city',1360,5560]", "...O.places")
edit(APP, "if(era==='relief'&&visible.roads&&(tab==='Plan'", "if(D.boothMiles&&era==='relief'&&visible.roads&&(tab==='Plan'")
edit(APP, re.compile(r"'<p>Approximate '\+\(source==='heads'.*?every day\.</p>'"), "'<p>Approximate trailhead location.</p>'")
edit(APP, "Summer picnic hours are normally 8 am–10 pm. Check seasonal road and facility access. Leash dogs every day.", "Check hours and access with the land manager.")
edit(APP, "The Forest Service lists individual picnic tables in this area.", "Picnic area.")
edit(APP, "11 areas · 10 group sites across four areas. Summer access varies. ", "Check hours and access with the land manager. ")
edit(APP, "Selected county and Forest Service locations. Check signs for current entrances.", "Check signs for current entrances.")
edit(APP, "['lower','Lower canyon & nearby']", "['lower','In this area']")
edit(APP, "<p>Salt Lake County handles group picnic and yurt reservations with the Forest Service. City limits, ownership and recreation rules describe different things.</p>", "")
edit(APP, "'USFS · '+selected", "selected")
edit(APP, "+'<button class=\"textbtn\" id=\"compare06\">Compare with 2006 →</button></div>'", "+'</div>'")
edit(APP, "legend(q.blocked?'#a4391a':'#a35d1b',q.blocked?", "if(D.upper.length)legend(q.blocked?'#a4391a':'#a35d1b',q.blocked?")
edit(APP, "['Winter Gate','Rattlesnake','Elbow Fork','Upper Big Water','Church Fork','Alexander Basin','Porter Fork','Neffs Canyon']", "[]")
edit(APP, "p[0]==='Winter Gate'", "p[0]==="+quote(GATE) if WINTER_GATE else "false")   # The gate symbol.
edit(APP, re.compile(r"^const pointsWX=\[.*?\n\]$", re.S | re.M), f"""for(const k in links)if(k!=='osm')links[k]=[{quote(RULES)},'Land manager']
links.avy=['https://avalanche.org/','Find an avalanche forecast']
Object.assign(links,Access.links)
const pointsWX=[
 {{name:'Example',label:'Example',grid:'0,0',lat:0,lon:0,x:0,y:0}}
]""")
edit(APP, "let wxIndex=1", "let wxIndex=0")
edit(APP, " '<div id=\"dangerBody\">'+dangerBody()+'</div>'+\n '<section class=\"sensor\">", " '<section class=\"sensor\">")
edit(APP, re.compile(r" '<section class=\"sensor\"><div class=\"caps\">Snow stations.*?Stream gauges.*?</details>'", re.S), " '<p class=\"sub\">Forecasts reflect a grid area, not a trail surface.</p>'")
edit(TRIPS, re.compile(r"^const ideas=\{.*?\n\}$", re.S | re.M), "const ideas={hike:[],nordic:[]}")
edit(TRIPS, re.compile(r",\n nordic:\['Groomed ski'.*?\n tour:.*?\]\}", re.S), "}")
edit(TRIPS, "'<div class=\"caps section\">'+(Trip.style==='nordic'?'Along the ski road':'Places to start')+'</div>'+ideaRows()", "ideaRows()")
edit(TRIPS, " return (winter?'<p class=\"notice\">Trail suggestions return in spring.", " if(!ideas.hike.length&&!ideas[key].length)return ''\n return (winter?'<p class=\"notice\">Trail suggestions return in spring.")
edit(TRIPS, "'Winter Gate'", quote(GATE), 3)
edit(TRIPS, "const trailStarts={'Top of Terraces':['1307',8499,4638]}", "const trailStarts={}")
edit(TRIPS, "const roadName='Mill Creek Canyon Road'", "const roadName="+quote(ROAD))
edit(TRIPS, 'creator="Mill Creek Canyon atlas"', 'creator="'+html.escape(TITLE)+' atlas"')
edit(TRIPS, "'Mill Creek route'", "'Route'")
edit(TRIPS, "Coming up Mill Creek, this start is past the gate. If you are starting from another canyon, this does not apply.", "This start is past the gate if you come in from the entrance.")
edit(FLIGHT, "'canopy.webp','slope.png','trees.bin','grove.bin',", "")   # Add these back once you have built them.
edit(FLIGHT, "Weather, snow and alerts still need a connection.", "")
edit(FLIGHT, ", about 17 MB.", ".")

# Plain words that also suit a range, a shore or a forest.
edit(APP, "'Canyon entrance'", "'Entrance'")
edit(APP, "'Canyon overview'", "'Overview'")
edit(FLIGHT, "No signal in the canyon", "Save this map for offline use")
edit(TRIPS, "the canyon road", "the road", 3)
edit(TRIPS, "Add time for stops, snow and heat.", "Add time for stops and weather.")
edit(TRIPS, "% clear of mountain shadow", "% clear of terrain shadow")
edit(TRIPS, "It does not confirm access, conditions or a safe winter route.", "It does not confirm access, conditions or safety.")
if not WINTER_GATE:
    edit(APP, ":'Lower'):", ":'Parking'):")
# Offer only the kinds of place this map has.
edit(APP, "['TRAILHEAD','Trailheads']].map(", "['TRAILHEAD','Trailheads']].filter(([k])=>k==='PARKING'||D.places.some(p=>p[1]===k)).map(")
edit(APP, "['PICNIC SITE','table','Picnics']].map(", "['PICNIC SITE','table','Picnics']].filter(([k])=>k!=='PICNIC SITE'||D.places.some(p=>p[1]===k)).map(")
edit(APP, "'Canyon trails'", "'Trails'")

# Trails, roads and names can all come from OpenStreetMap here, so its credit stays on in every view and in a flyover.
edit(APP, "visible.osm||(era==='relief'&&visible.roads&&tab!=='Weather')?link('osm')+' · ODbL':''", "link('osm')+' · ODbL'")
edit("public/style.css", ".flying #attribution,", "")

# Page header, footer and notices.
PAGE, name = "public/index.html", html.escape(TITLE)
edit(APP, "USGS 3DEP · LiDAR relief", "USGS 3DEP · Shaded relief")   # Some of the ground may come from older surveys.
if FLAT or COARSE:   # With almost nothing as steep as 25 degrees there is no slope layer to show and no avalanche terrain.
    edit(APP, "+'</div>':'')+\n  row('slope','Slope angle','25° and steeper from LiDAR')+(Steep.state==='failed'?'<small>The slope layer could not load.</small>':'')", "+'</div>':'')")
    edit(APP, " Avalanche information is separate.", "")
    function(TRIPS, "tripAvalanche()", "return ''" if FLAT else "return '<p class=\"notice\">This map is too coarse to show slope angle. Check the terrain and the avalanche forecast somewhere else.</p>'")
    edit(TRIPS, """'<text x="40" y="137" text-anchor="end">Slope</text>'+strip(129,q=>slopeColors[q[6]])+\n  '<text x="40" y="152" text-anchor="end">Sun</text>'+strip(144,""",
         """\n  '<text x="40" y="137" text-anchor="end">Sun</text>'+strip(129,""")
    edit(TRIPS, 'y="168"', 'y="153"', 2)
    edit(TRIPS, "' 8V154'", "' 8V139'")
    edit(TRIPS, 'viewBox="0 0 340 172" id="tripChart" role="img" aria-label="Elevation, trees, side slope and sun', 'viewBox="0 0 340 157" id="tripChart" role="img" aria-label="Elevation, trees and sun')
    edit(TRIPS, "+(steep>.02?' · '+Math.round(steep*100)+'% beside slopes of 30° or more':'')", "")
    edit(PAGE, "Map look: trees, season, sun and slope angle", "Map look: trees, season and sun")
else:
    edit(APP, "25° and steeper from LiDAR", "25° and steeper")
edit(PAGE, re.compile(r"<title>.*?</title>"), "<title>"+name+" • Recreation atlas</title>")
edit(PAGE, re.compile(r'<meta name="description" content=".*?">'), '<meta name="description" content="Trails, parking and terrain for '+name+' on a 3D map.">')
edit(PAGE, re.compile(r'<link rel="canonical".*?>'), "")
edit(PAGE, "City of Millcreek", html.escape(PUBLISHER))
edit(PAGE, "Mill Creek <br>Canyon", name)
edit(PAGE, "Mill Creek Canyon &nbsp;", name+" &nbsp;")
edit(PAGE, "Visit date in Utah", "Visit date")
edit(PAGE, '<button data-nav="Weather">Weather</button>', "")
edit(PAGE, '<button data-nav="Archive">Archive</button>', "")
edit(PAGE, re.compile(r'(?<= · Conditions can change<br>).*?(?=</div></aside>)', re.S),
     f'<a href="{html.escape(RULES)}" target="_blank" rel="noopener">Land manager ↗</a> &nbsp; <a href="mailto:{html.escape(CONTACT)}">Report a problem</a>')
edit("public/404.html", "Mill Creek Canyon", name, 2)
files["public/Sources.html"] = f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Sources | {name}</title><link rel="stylesheet" href="style.css">
<main style="display:block;overflow:auto;max-width:44rem;margin:auto;padding:2rem"><h1>Sources</h1>
<p>List every layer here with its publisher, date, link, license and limits before you publish.</p>
<h2 id="closeups">Terrain</h2><p>U.S. Geological Survey, 3D Elevation Program. Add the project names and dates.</p>
<h2>Trails</h2><p>Add the agency, layer and download date.</p>
<h2>OpenStreetMap</h2><p>© OpenStreetMap contributors, ODbL 1.0.</p></main></html>
"""

# Empty data until the later steps fill it.
files["public/route.js"] = "// No road LiDAR yet.\n"
files["public/outdoors.js"] = "const O={road:{points:[],length:0,gate:0,booth:0},sections:[],joins:[],trees:{},steep:{},scanned:{},places:[],steps:[25,30,35,40,45]}\n"

# Forest and route tools.
edit(APP, "Forest.measured.toLocaleString('en-US')+' trees measured by LiDAR, others estimated'", "(Forest.measured?Forest.measured.toLocaleString('en-US')+' trees measured by LiDAR, others estimated':'Trees are estimated from LANDFIRE 2024 maps')")
edit("tools/forest.py", "WEST, TOP = 431000, 4510000", f"WEST, TOP = {WEST}, {TOP}")
for name in ("tools/forest.py", "tools/outdoors.py"):
    edit(name, "WIDTH, HEIGHT, CELL = 20000, 10000, 5", f"WIDTH, HEIGHT, CELL = {WIDTH}, {HEIGHT}, {CELL}")
edit("tools/forest.py", "src.crs.to_epsg() == 26912 and src.res == (STEP, STEP)", f"src.crs.to_epsg() == {EPSG} and src.res == (STEP, STEP)")
edit("tools/outdoors.py", "WEST, TOP = 431000, 4510000", f"WEST, TOP = {WEST}, {TOP}")
edit("tools/outdoors.py", "import argparse\n", "import argparse\nimport csv\n")
edit("tools/outdoors.py", re.compile(r"# USGS Geographic Names.*?\nNAMES = \[.*?\]\n", re.S),
     '# Labels from work/names.csv, in meters from the northwest corner.\nNAMES = [(r["name"].translate(dict.fromkeys(map(ord, \'<>"\'))), r["kind"], int(r["x"]), int(r["y"])) for r in csv.DictReader(open("work/names.csv"))] if Path("work/names.csv").exists() else []\n')
edit("tools/outdoors.py", re.compile(r"def elevation\(folder\):.*?return total, high\n", re.S), '''def elevation(folder):
    """The prepared grid. Peak heights then come from its cells, not from the highest meter."""
    with rasterio.open(folder/"dem5.tif") as src:
        assert src.shape == (PY, PX) and (src.bounds.left, src.bounds.top) == (WEST, TOP)
        z = src.read(1).astype(float)
    return z, z
''')
edit("tools/outdoors.py", 'p[0] == "Winter Gate"', "p[0] == "+json.dumps(GATE))
backward = {"west":"[0][0] > road.coords[-1][0]", "east":"[0][0] < road.coords[-1][0]", "north":"[0][1] > road.coords[-1][1]", "south":"[0][1] < road.coords[-1][1]"}
edit("tools/outdoors.py", "road.coords"+backward["west"], "road.coords"+backward[ENTRANCE])

for name, text in files.items():
    Path(name).write_text(text)
for name in "data.js relief.jpg booth.json church.json elbow.json wasatch.json water.json early.jpg late.jpg print.jpg trees.bin grove.bin canopy.webp slope.png".split():
    Path("public", name).unlink(missing_ok=True)
if FLAT or COARSE:
    print("No slope layer:", "almost nothing here is as steep as 25 degrees" if FLAT else f"{CELL} m cells are too coarse to measure steep slopes")
print(len(files), "files changed. Heights are stretched", f"{STRETCH:g} times. Next: make_base.py")
for name in [APP, WINTER, TRIPS, FLIGHT, "public/detail.js", PAGE]:
    lines = [i for i, line in enumerate(Path(name).read_text().splitlines(), 1) if re.search(r"Mill ?[Cc]reek|Wasatch|Winter Gate|Salt Lake|Utah|Forest Service", line)]
    print("  Millcreek wording left in", name, "lines", *lines)

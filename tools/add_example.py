"""Copy a finished map into examples/ as a labeled test map.

For this repository's own test maps. Run it from the root of this repository:
python tools/add_example.py ../my-map name "Place, State"
Write my-map/work/Sources.html first. It becomes the test map's sources page.
"""
from pathlib import Path
import json
import re
import shutil
import sys

folder, name, place = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
assert re.fullmatch(r"[a-z][a-z-]*", name), "The name is for the web address. Use small letters and dashes"
source, dest = folder/"public", Path("examples")/name
readme = dest/"README.md"
kept = readme.read_text() if readme.exists() else None
if dest.exists():
    assert (dest/"app.js").exists() and (dest/"trees.bin").exists(), f"{dest} does not look like a test map"
    shutil.rmtree(dest)
# robots.txt, 404.html and the host settings only work at the top of a site.
shutil.copytree(source, dest, ignore=shutil.ignore_patterns("robots.txt", "404.html", "staticwebapp.config.json", ".*"))
shutil.copy(folder/"work/Sources.html", dest/"Sources.html")
if kept:
    readme.write_text(kept)


def edit(file, *pairs):
    text = (dest/file).read_text()
    for find, new, count in pairs:
        assert text.count(find) == count, f"{file}: expected {count} of {find!r}, found {text.count(find)}"
        text = text.replace(find, new)
    (dest/file).write_text(text)


page = (dest/"index.html").read_text()
page, a = re.subn(r"<title>.*?</title>", f"<title>{place} • Test map</title>", page)
page, b = re.subn(r' &nbsp; <a href="mailto:[^"]*">Report a problem</a>', ' &nbsp; <a href="https://github.com/buschbrian/canyon-atlas#test-maps" target="_blank" rel="noopener">More test maps ↗</a>', page)
page, c = re.subn(r'<div class="note">', '<div class="note"><b>Test map. Do not plan a trip with it.</b> Nobody has checked these trails.<br>', page)
assert a == b == c == 1, "index.html has changed"
(dest/"index.html").write_text(page)

edit("app.js", ("Markers show the general area. Use signed spaces only. No reserved spots or live counts.", "Markers show the general area. Nobody has checked parking on the ground.", 1),
     ("Approximate area only. Follow posted signs for legal spaces. No live occupancy or reserved parking.", "Approximate area only.", 1))
sources = folder/"work/line_sources.json"
if sources.exists():   # "osm" is how much of a line runs near a mapped path. "own" is how much of it was drawn from OpenStreetMap.
    share = json.loads(sources.read_text())
    text = (dest/"data.js").read_text()
    data, end = json.JSONDecoder().raw_decode(text, len("const D="))
    for key, route in data["routes"].items():
        route["own"] = share[key]
    (dest/"data.js").write_text("const D="+json.dumps(data, separators=(",", ":"), ensure_ascii=False)+text[end:])
    edit("app.js", ("Alignment uncertain. Only '+r.osm+'% of profile samples are near a mapped community path. Check the route before relying on this line.",
                    "Only '+r.osm+'% of this line runs near a path on OpenStreetMap. '+(r.own?'Part of it':'It')+' comes from the land agency and can sit well away from the real trail.", 1),
         ("+R[k].osm+'% of profile points lie within 25 m of a mapped OpenStreetMap path. This does not establish permission or continuity.",
          "+(R[k].own?R[k].own+'% of this line comes from OpenStreetMap'+(R[k].own<100?' and the rest from the land agency':''):'This line comes from the land agency. '+R[k].osm+'% of it runs within 25 m of a path on OpenStreetMap')+'. Names and numbers come from the land agency. None of this shows that a trail is open.", 1))
# Test maps share one web address, so each keeps its saved copy apart.
edit("sw.js", ("const prefix='canyon-atlas-'", f"const prefix='{name}-sandbox-'", 1))
edit("flight.js", ("const offlineName='canyon-atlas-'", f"const offlineName='{name}-sandbox-'", 1), ("'savedOffline'", f"'{name}Saved'", 4),
     (" for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister()\n", " await (await navigator.serviceWorker.getRegistration())?.unregister()\n", 1),
     ("'Sources.html']", "'Sources.html','icon.svg']", 1))
size = sum(p.stat().st_size for p in dest.iterdir())/1e6
print(f"{dest}: {len(list(dest.iterdir()))} files, {size:.1f} MB. Write its README.md, add it to the README's test map list, then look at it in a browser.")

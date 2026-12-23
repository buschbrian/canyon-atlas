"""Decide what the trees look like in your area, from LANDFIRE's list of vegetation types.

Starter script from the atlas wiki, in docs/wiki/. Run it after new_area.py.
It downloads three LANDFIRE maps, suggests a mix of tree groups for each wooded type in the window and
writes work/tree_groups.csv. Correct that file, then run this again. It keeps your edits and
updates the group names and colors in public/forest.js.
"""
from pathlib import Path
import csv
import re
import urllib.parse
import urllib.request

import numpy as np
import rasterio

from area import BBOX, EPSG, REGION, TOP, WEST

MAPS, TABLE = Path(".lidar/landfire"), Path("work/tree_groups.csv")
GROUPS = ["conifer", "spruce", "aspen", "maple", "oak", "small", "leafy"]   # Same order as in tools/forest.py.
LARCH, LIVE = "larch", "broadleaf evergreen"
EAST = BBOX[0] > -97 and REGION == "CONUS"
has = lambda words, name: re.search(words, name, re.I)


def leafy(name):
    """Group shares for the trees that drop their leaves."""
    if has("bigtooth maple", name):
        return {"maple":1}
    if has("aspen|birch", name) or REGION == "AK":
        return {"aspen":1}
    if has("spruce-fir", name):   # Birch and some maple grow in northeastern spruce and fir.
        return {"aspen":.6, "maple":.4}
    if has("northern hardwood|acadian.*hardwood|maple-basswood|beech-maple", name):
        return {"maple":.5, "leafy":.3, "aspen":.2}
    if not EAST and has("riparian|floodplain|swamp|draw|wash|bosque|mesquite|north pacific.*(hardwood|broadleaf)|ruderal", name):
        return {"leafy":1}        # Cottonwood, willow, alder and bigleaf maple.
    if has(r"swamp|wetland|flatwoods|\bbog|\bpond\b|seepage", name):
        return {"maple":.5, "leafy":.5}
    if has("floodplain|riparian|bottomland|river", name):
        return {"leafy":.7, "maple":.3}
    if has("cove|mesophytic|mesic|ravine|loess|moist", name) and not has("dry-mesic", name):
        return {"leafy":.5, "maple":.3, "oak":.2}
    if has("oak|hickory|crosstimbers|savanna|glade|barrens|dry", name):
        return {"oak":.75, "leafy":.15, "maple":.1}
    return {"maple":.35, "oak":.3, "leafy":.35} if EAST else {"leafy":1}


def evergreen(name):
    """Group shares for the trees that stay green. Larch is counted here because it is shaped like a conifer."""
    if has("tamarack", name):
        return {"spruce":.6, LARCH:.4}
    if has("cypress", name):      # Bald cypress drops its needles too.
        return {LARCH:1}
    if has("western larch", name):
        return {LARCH:.6, "conifer":.4}
    if has("mixed evergreen", name):   # Tanoak, madrone and live oak among Douglas-fir.
        return {"conifer":.5, LIVE:.5}
    if has("madrean.*oak", name):
        return {"conifer":.5, LIVE:.5}
    if has("edwards plateau", name):
        return {"small":.6, LIVE:.4}
    if has("live oak|encinal|california.*oak woodland|(plain|delta) maritime|hammock|mangrove|hawai|polynesian|micronesian|tropical|caribbean|everglades|bayhead", name):
        return {LIVE:1}
    if has("limber|bristlecone", name):
        return {"spruce":1}
    if has("pinyon|juniper|mahogany", name):
        return {"small":1}
    if has("spruce|balsam|red fir|silver fir|mountain hemlock|subalpine", name) and not has("lodgepole|pine-black spruce|douglas-fir", name):
        # Western larch grows from the northern Rockies to the east side of the Cascades.
        return {"spruce":1}
    if has("northern rocky mountain.*(mixed conifer|subalpine)", name) and BBOX[0] < -113 and BBOX[1] > 44.3:
        return {"conifer":.85, LARCH:.15}
    return {"conifer":1}


def mix(row):
    """Shares for one vegetation type. LANDFIRE says whether its canopy is evergreen, deciduous or mixed."""
    name, form, kind = row["EVT_NAME"], row["EVT_SBCLS"].split()[0], row["EVT_PHYS"]
    green = {"Evergreen":1, "Deciduous":0}.get(form)
    if green is None:
        green = {"Hardwood":.15, "Conifer":.8, "Riparian":.25}.get(kind, .5)
        if has("spruce-fir forest", name):
            green = .75
        if has("california (mixed )?oak woodland|edwards plateau", name):
            green = .6
    if has("hammock|hawai|polynesian|micronesian|caribbean|tropical", name):
        green = 1   # Leafy, but green all year.
    if has("larch savanna|cypress", name):
        green = 1
    out = {}
    for part, share in [(evergreen(name), green), (leafy(name), 1-green)]:
        for group, s in part.items():
            out[group] = out.get(group, 0)+s*share
    return {g:s for g, s in out.items() if s > 0}


def download(url, path):
    if path.exists():
        return
    request = urllib.request.Request(url, headers={"User-Agent":"atlas-builder"})
    data = urllib.request.urlopen(request, timeout=120).read()
    assert not data.lstrip().startswith((b"{", b"<")), "The service returned an error. Wait a minute and run this again"
    path.write_bytes(data)


def suggest(share, names):
    """One row for each wooded type, with the groups as whole percentages that add up to 100."""
    rows, area = [], {}
    for code, percent in share.items():
        if names.get(code, {}).get("EVT_LF") == "Tree":
            rows.append((code, percent, names[code]["EVT_NAME"].strip(), mix(names[code])))
            for g, s in rows[-1][3].items():
                area[g] = area.get(g, 0)+s*percent
    # Two looks share a slot with another group. The larger one in this window gets it.
    slots = {LARCH:"small" if area.get(LARCH, 0) > area.get("small", 0) else "conifer"}
    slots[LIVE] = min(("leafy", "oak"), key=lambda g: area.get(g, 0))
    if area.get(LIVE, 0) <= area.get(slots[LIVE], 0):
        slots[LIVE] = "conifer"
    table = []
    for code, percent, name, shares in rows:
        whole = dict.fromkeys(GROUPS, 0)
        for g, s in shares.items():
            if g == "small" and slots[LARCH] == "small":
                g = "conifer"
            elif g == slots[LIVE] and area.get(LIVE):
                g = "leafy" if g == "oak" else "oak"
            whole[slots.get(g, g)] += round(100*s)
        whole[max(whole, key=whole.get)] += 100-sum(whole.values())
        table.append({"code":code, "percent":f"{percent:.2f}", "name":name, **whole})
    looks = [g for g in (LARCH, LIVE) if area.get(g) and slots[g] != "conifer"]
    return table, {slots[g]:g for g in looks}


def dress(looks, area):
    """Group names and colors in public/forest.js."""
    path = Path("public/forest.js")
    text = path.read_text()
    names = ["Pine and hemlock" if EAST else "Mixed conifer", "Spruce and fir", "Aspen and birch" if EAST or REGION == "AK" else "Aspen",
             "Maple", "Oak", "Juniper and pinyon", "Other leafy trees"]
    green = {0:"#35614a", 1:"#2b564d", 5:"#5d7352"}
    rows = {}
    if looks.get("small") == LARCH:
        names[5] = "Bald cypress" if EAST and BBOX[3] < 38 else "Larch"
        del green[5]
        rows[5] = "[[1,'#8d8069',.4],[118,'#8d8069',.4],[140,'#93b06a',.9],[180,'#6b9058',1],[255,'#7d9a58',1],[272,'#c9a93c',1],[288,'#dfae2f',1],[304,'#c08f3c',.7],[318,'#8d8069',.4],[366,'#8d8069',.4]]"
    for slot, look in looks.items():
        if look == LIVE:
            warm = REGION in ("HI", "PRVI") or BBOX[3] < 29
            names[GROUPS.index(slot)] = "Broadleaf evergreen" if warm else "Evergreen oak and similar"
            green[GROUPS.index(slot)] = "#3f6e3c" if warm else "#566b45"
    if EAST:   # Sugar and red maple turn brighter than bigtooth maple.
        text = re.sub(r"^ 3:\[.*$", lambda m: m[0].replace("#b9592f", "#cf6a2c").replace("#ab4a2e", "#c4482a").replace("#96623f", "#a5643c"), text, flags=re.M)
    quoted = lambda s: "'"+s+"'"
    text, a = re.subn(r"^const forestKinds=.*$", lambda m: "const forestKinds=["+",".join(map(quoted, names))+"]", text, flags=re.M)
    text, b = re.subn(r"^const evergreen=.*$", lambda m: "const evergreen={"+",".join(f"{k}:{quoted(v)}" for k, v in sorted(green.items()))+"}", text, flags=re.M)
    text = re.sub(r"^ 5:\[.*\n", "", text, flags=re.M)
    if rows:
        text, c = re.subn(r"^( 4:\[.*)$", lambda m: m[1]+"\n 5:"+rows[5]+",", text, flags=re.M)
        assert c == 1, "leafYear in public/forest.js has changed"
    assert a == b == 1, "public/forest.js has changed"
    path.write_text(text)
    for i in np.argsort([-area[g] for g in GROUPS]):
        if area[GROUPS[i]] >= .05:
            print(f"  {area[GROUPS[i]]:5.1f}% of the window  {GROUPS[i]:8} drawn as {names[i]}")


if __name__ == "__main__":
    MAPS.mkdir(parents=True, exist_ok=True)
    for layer in ("EVT", "CC", "CH"):
        query = {"bbox":f"{WEST-100},{TOP-10100},{WEST+20100},{TOP+100}", "bboxSR":EPSG, "imageSR":EPSG, "size":"808,408", "format":"tiff",
                 "pixelType":"S16", "interpolation":"RSP_NearestNeighbor", "f":"image"}
        download(f"https://lfps.usgs.gov/arcgis/rest/services/Landfire_LF2024/LF2024_{layer}_{REGION}/ImageServer/exportImage?"+urllib.parse.urlencode(query), MAPS/(layer+".tif"))
    download("https://landfire.gov/sites/default/files/CSV/2024/LF2024_EVT.csv", MAPS/"LF2024_EVT.csv")
    names = {int(r["VALUE"]):r for r in csv.DictReader(open(MAPS/"LF2024_EVT.csv", encoding="utf-8-sig"))}
    with rasterio.open(MAPS/"EVT.tif") as src:
        assert src.crs.to_epsg() == EPSG and (src.bounds.left, src.bounds.top) == (WEST-100, TOP+100), "Delete .lidar/landfire and run this again. It holds another area"
        codes, n = np.unique(src.read(1)[4:404, 4:804], return_counts=True)
    share = {int(c):100*k/320000 for c, k in sorted(zip(codes, n), key=lambda p: -p[1])}
    table, looks = suggest(share, names)
    if TABLE.exists():
        table = list(csv.DictReader(open(TABLE)))
        print("Read", TABLE, "with your edits. Delete it to start over.")
    else:
        with open(TABLE, "w", newline="") as fp:
            out = csv.DictWriter(fp, ["code", "percent", "name", *GROUPS])
            out.writeheader()
            out.writerows(table)
        print("Wrote", TABLE)
    area = dict.fromkeys(GROUPS, 0)
    for r in table:
        assert sum(float(r[g]) for g in GROUPS) == 100, f"The groups for {r['code']} must add up to 100"
        print(f"{float(r['percent']):5.1f}%  {r['code']}  {r['name'][:62]:62}  "+", ".join(f"{g} {r[g]}" for g in GROUPS if float(r[g])))
        for g in GROUPS:
            area[g] += float(r["percent"])*float(r[g])/100
    missing = {c:p for c, p in share.items() if names.get(c, {}).get("EVT_LF") == "Tree" and str(c) not in {str(r["code"]) for r in table}}
    if missing:
        print("No row in the table, so no trees:", ", ".join(f"{c} ({p:.1f}%)" for c, p in missing.items()))
    dress(looks, area)
    print("Next: python -B tools/forest.py pack")

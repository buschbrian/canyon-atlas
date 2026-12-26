"""Decide what the trees look like in your area, from LANDFIRE's list of vegetation types.

Starter script from the atlas wiki, in docs/wiki/. Run it after new_area.py.
It downloads four LANDFIRE maps, suggests a mix of tree groups for each wooded type in the window and
writes work/tree_groups.csv. Correct that file, then run this again. It keeps your edits and
updates the group names and colors in public/forest.js.
"""
from pathlib import Path
import csv
import json
import re
import urllib.parse
import urllib.request

import numpy as np
import rasterio

from area import BBOX, CELL, EPSG, HEIGHT, REGION, TOP, WEST, WIDTH

MAPS, TABLE, SEASONS, INSIDE = Path(".lidar/landfire"), Path("work/tree_groups.csv"), Path("work/seasons.json"), Path("work/inside.npy")
STEP = 5*CELL   # One cell of the LANDFIRE grids, which reach four cells past the window on every side.
COLS, ROWS = WIDTH//STEP, HEIGHT//STEP
GROUPS = ["conifer", "spruce", "aspen", "maple", "oak", "small", "leafy"]   # Same order as in tools/forest.py.
LARCH, LIVE = "larch", "broadleaf evergreen"
EAST = BBOX[0] > -97 and REGION == "CONUS"
has = lambda words, name: re.search(words, name, re.I)

# Day of the year, color and leaf cover, as set by hand for Mill Creek Canyon. seasons.py finds the days for your area.
LEAVES = {
 2:[[1,"#a89f8e",.35],[128,"#a89f8e",.35],[148,"#96b862",.9],[185,"#7ba354",1],[250,"#8aa84d",1],[266,"#dcb035",1],[282,"#e3a526",.95],[300,"#bf9a4b",.5],[312,"#a89f8e",.35],[366,"#a89f8e",.35]],
 3:[[1,"#93806f",.35],[118,"#93806f",.35],[138,"#8aad5a",.95],[180,"#5f8c49",1],[246,"#78904a",1],[260,"#b9592f",1],[276,"#ab4a2e",.95],[294,"#96623f",.5],[305,"#93806f",.35],[366,"#93806f",.35]],
 4:[[1,"#8c7a62",.45],[132,"#8c7a62",.45],[154,"#86a25a",.95],[190,"#64854a",1],[258,"#7d8748",1],[276,"#b0692f",1],[300,"#96683f",.75],[320,"#8c7a62",.45],[366,"#8c7a62",.45]],
 5:[[1,"#8d8069",.4],[118,"#8d8069",.4],[140,"#93b06a",.9],[180,"#6b9058",1],[258,"#7d9a58",1],[276,"#c9a93c",1],[290,"#dfae2f",1],[306,"#c08f3c",.7],[320,"#8d8069",.4],[366,"#8d8069",.4]],
 6:[[1,"#998c7b",.4],[110,"#998c7b",.4],[132,"#8cae66",.95],[180,"#668f55",1],[270,"#85984f",1],[290,"#d0a344",.95],[312,"#998c7b",.4],[366,"#998c7b",.4]]}
SOUTHERN_PINE = EAST and (BBOX[3] < 34 or BBOX[3] < 37 and BBOX[0] < -88)   # No hemlock grows there.
MILL_CREEK = [125, 151, 177, 220, 263, 297]   # NASA's leaf dates for the same place: start, half, full, first loss, half, bare.
BRIGHT = {"#b9592f":"#cf6a2c", "#ab4a2e":"#c4482a", "#96623f":"#a5643c"}   # Sugar and red maple turn brighter than bigtooth maple.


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
    if has("(northern rocky mountain|east cascades).*(mixed.conifer|subalpine)", name) and BBOX[0] < -113 and BBOX[1] > 44.3:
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


def brush(row):
    """The group whose fall color fits these shrubs, or None. Shrubs color the ground. They are never drawn as trees."""
    name = row["EVT_NAME"]
    if row["EVT_LF"] != "Shrub" or REGION in ("HI", "PRVI") or BBOX[3] < 34:
        return None
    if has("gambel oak", name):
        return "oak"
    if has("deciduous shrubland|lower montane-foothill shrubland|avalanche|north pacific montane shrubland|birch|alder|willow|lichen tundra|shrub-tussock|heath outcrop|shrub bald", name) and row["EVT_PHYS"] == "Shrubland":
        return "maple"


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
    # Two looks borrow a column from another group. They get it only where they cover more ground than that group.
    moved, looks = {LARCH:"conifer", LIVE:"conifer"}, {}
    if area.get(LARCH, 0) > area.get("small", 0):
        moved.update({LARCH:"small", "small":"conifer"})
        looks["small"] = LARCH
    fewer, more = sorted(("leafy", "oak"), key=lambda g: area.get(g, 0))
    if area.get(LIVE, 0) > area.get(fewer, 0):
        moved.update({LIVE:fewer, fewer:more})
        looks[fewer] = LIVE
    for look, column in [(LARCH, "small"), (LIVE, fewer)]:
        if area.get(look) and look not in looks.values():
            print(f"Note: {look} ({area[look]:.1f}% of the window) is drawn as conifer, because {column} covers more ground here ({area[column]:.1f}%).")
    table = []
    for code, percent, name, shares in rows:
        whole = dict.fromkeys(GROUPS, 0)
        for g, s in shares.items():
            whole[moved.get(g, g)] += round(100*s)
        whole[max(whole, key=whole.get)] += 100-sum(whole.values())
        table.append({"code":code, "percent":f"{percent:.2f}", "name":name, "plant":"tree", **whole})
    for code, percent in share.items():
        if code in names and (group := brush(names[code])):
            table.append({"code":code, "percent":f"{percent:.2f}", "name":names[code]["EVT_NAME"].strip(), "plant":"shrub",
                          **dict.fromkeys(GROUPS, 0), moved.get(group, group):100})
    return table, looks


def leaf_rows(group, dates):
    """One line of leafYear, with each day moved to the same point in the local season."""
    out, day = [], 0
    rows = LEAVES[group]
    if group == 6 and EAST:   # Beech, birch and tulip tree turn earlier than western cottonwood.
        rows = [[{270:258, 290:280, 312:308}.get(d, d), color, leaf] for d, color, leaf in rows]
    for d, color, leaf in rows:
        day = max(day+1, round(float(np.interp(d, [1, *MILL_CREEK, 366], [1, *dates, 366]))))
        out.append(f"[{day},'{BRIGHT.get(color, color) if EAST else color}',{leaf:g}]")
    assert day <= 366, "The leaf dates do not fit in one year"
    return f" {group}:["+",".join(out)+"]"


def dress(looks, table):
    """Group names, colors and dates in public/forest.js."""
    shrubs, maples = (sum(float(r["percent"])*float(r["maple"]) for r in table if (r.get("plant") == "shrub") == low) for low in (True, False))
    path = Path("public/forest.js")
    text = path.read_text()
    names = ["Pine" if SOUTHERN_PINE else "Pine and hemlock" if EAST else "Mixed conifer", "Spruce and fir", "Aspen and birch" if EAST or REGION == "AK" else "Aspen",
             "Maple", "Oak", "Juniper and pinyon", "Other leafy trees"]
    if shrubs > maples:
        names[3] = "Maple and leafy shrubs" if maples else "Leafy shrubs"
    green = {0:"#35614a", 1:"#2b564d", 5:"#5d7352"}
    for slot, look in looks.items():
        k = GROUPS.index(slot)
        if look == LARCH:
            names[k] = "Bald cypress" if EAST and BBOX[3] < 38 else "Larch"
            del green[k]
        else:
            warm = REGION in ("HI", "PRVI") or BBOX[3] < 29
            names[k] = "Broadleaf evergreen" if warm else "Evergreen oak and similar"
            green[k] = "#3f6e3c" if warm else "#566b45"
    seasons = json.loads(SEASONS.read_text()) if SEASONS.exists() else {}
    dates = [round(v) for v in seasons.get("leaves") or MILL_CREEK]
    lines = {"forestKinds":"["+",".join(f"'{n}'" for n in names)+"]", "evergreen":"{"+",".join(f"{k}:'{v}'" for k, v in sorted(green.items()))+"}",
             "leafYear":"{\n"+",\n".join(leaf_rows(k, dates) for k in LEAVES if k not in green)+"\n}"}
    for name in ("snowYear", "dryYear"):
        if name in seasons:
            lines[name] = json.dumps(seasons[name], separators=(",", ":"))
    for name, value in lines.items():
        shape = r"\{\n.*?\n\}$" if name == "leafYear" else ".*$"
        text, n = re.subn(rf"^const {name}="+shape, lambda m: f"const {name}={value}", text, flags=re.M | (re.S if name == "leafYear" else 0))
        assert n == 1, f"{name} in public/forest.js has changed"
    tall = "p.z=.5+.5*(p.z-.3)/.7;"
    if SOUTHERN_PINE and tall not in text:   # A narrow round crown on a bare trunk, not a cone.
        for find, new in [("k=kind===0||kind===1||", "k=kind===1||"), (" vec3 p=position;\n", " vec3 p=position;\n if(kind==0&&part<.5){p.xy*=.75;"+tall+"}\n")]:
            assert text.count(find) == 1, "public/forest.js has changed"
            text = text.replace(find, new)
    path.write_text(text)
    return names


def load():
    """The LANDFIRE maps, the table of groups and the looks they need."""
    MAPS.mkdir(parents=True, exist_ok=True)
    TABLE.parent.mkdir(exist_ok=True)
    for layer in ("EVT", "CC", "CH", "EVC"):
        query = {"bbox":f"{WEST-4*STEP},{TOP-HEIGHT-4*STEP},{WEST+WIDTH+4*STEP},{TOP+4*STEP}", "bboxSR":EPSG, "imageSR":EPSG, "size":f"{COLS+8},{ROWS+8}", "format":"tiff",
                 "pixelType":"S16", "interpolation":"RSP_NearestNeighbor", "f":"image"}
        download(f"https://lfps.usgs.gov/arcgis/rest/services/Landfire_LF2024/LF2024_{layer}_{REGION}/ImageServer/exportImage?"+urllib.parse.urlencode(query), MAPS/(layer+".tif"))
    download("https://landfire.gov/sites/default/files/CSV/2024/LF2024_EVT.csv", MAPS/"LF2024_EVT.csv")
    names = {int(r["VALUE"]):r for r in csv.DictReader(open(MAPS/"LF2024_EVT.csv", encoding="utf-8-sig"))}
    with rasterio.open(MAPS/"EVT.tif") as src:
        assert src.crs.to_epsg() == EPSG and (src.bounds.left, src.bounds.top) == (WEST-4*STEP, TOP+4*STEP) and src.shape == (ROWS+8, COLS+8), "Delete .lidar/landfire and run this again. It holds another area"
        types = src.read(1)[4:-4, 4:-4]
    if INSIDE.exists():   # Only the area someone drew.
        types = types[np.load(INSIDE)[2::5, 2::5]]
    codes, n = np.unique(types, return_counts=True)
    share = {int(c):100*k/types.size for c, k in sorted(zip(codes, n), key=lambda p: -p[1])}
    table, looks = suggest(share, names)
    if TABLE.exists():
        print("Using", TABLE, "with your edits. Delete it to start over.")
        table = list(csv.DictReader(open(TABLE)))
    else:
        with open(TABLE, "w", newline="") as fp:
            out = csv.DictWriter(fp, ["code", "percent", "name", "plant", *GROUPS])
            out.writeheader()
            out.writerows(table)
    area = dict.fromkeys(GROUPS, 0)
    for r in table:
        for g in GROUPS:
            r[g] = str(r[g] or "").strip() or 0   # A blank cell counts as 0.
        assert abs(sum(float(r[g]) for g in GROUPS)-100) < .01, f"The groups for {r['code']} must add up to 100"
        for g in GROUPS:
            area[g] += float(r["percent"])*float(r[g])/100
    listed = {int(r["code"]) for r in table}
    missing = {c:p for c, p in share.items() if names.get(c, {}).get("EVT_LF") == "Tree" and c not in listed}
    return table, looks, area, missing


if __name__ == "__main__":
    table, looks, area, missing = load()
    for r in table:
        print(f"{float(r['percent']):5.1f}%  {r['code']}  {r['name'][:62]:62}  "+("shrubs, ground color only: " if r.get("plant") == "shrub" else "")+", ".join(f"{g} {r[g]}" for g in GROUPS if float(r[g])))
    if missing:
        print("No row in the table, so no trees:", ", ".join(f"{c} ({p:.1f}%)" for c, p in missing.items()))
    names = dress(looks, table)
    for i in np.argsort([-area[g] for g in GROUPS]):
        if area[GROUPS[i]] >= .05:
            print(f"  {area[GROUPS[i]]:5.1f}% of the window  {GROUPS[i]:8} drawn as {names[i]}")
    print("Change the shares in", TABLE, "if you know better. Next: python -B tools/forest.py pack")

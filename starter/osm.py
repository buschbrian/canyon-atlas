"""Get trails, the main road, trailheads and the names of peaks, lakes and springs from OpenStreetMap. Works in every state.

Starter script from the atlas wiki, in docs/wiki/.
get:    download the window and write work/osm.geojson, work/roads.geojson, work/places_osm.csv and work/names.csv.
        If there is no work/trails.geojson, it also makes one from the named paths.
lines:  draw the trails in your agency's file on their OpenStreetMap lines, where the names match.
        Names and numbers stay with the agency. Unsure matches wait in work/osm_matches.csv for a person.
"""
from collections import defaultdict
from pathlib import Path
import csv
import heapq
import json
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
import shapely as sh

from area import BBOX, CELL, HEIGHT, OUTLINE, ROAD, ROAD_ON_MAP, TOP, TRAIL_ID, TRAIL_NAME, WEST, WIDTH, plain, to_degrees, to_grid, trail_lines

WORK = Path("work")
SAVED, MATCHES, AGENCY, NAMED = WORK/"osm.json", WORK/"osm_matches.csv", WORK/"trails_agency.geojson", WORK/"names.csv"
SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"]
PATHS = ("path", "track", "footway", "bridleway", "cycleway", "steps")
WINDOW = sh.box(WEST, TOP-HEIGHT, WEST+WIDTH, TOP)
AREA = OUTLINE.buffer(300) if OUTLINE else WINDOW   # Places to choose from are in the drawn area or at its edge.
TOWNS = ("city", "town", "village")
MAIN = ("motorway", "trunk", "primary", "secondary", *(["tertiary"] if CELL <= 10 else []))
MILE = 1609.344


def fetch(url, data=None, wait=100):
    request = urllib.request.Request(url, data=data, headers={"User-Agent":"atlas-builder"})
    return json.loads(urllib.request.urlopen(request, timeout=wait).read())


def pieces(w, s, e, n):
    """OpenStreetMap's own service, for when the query servers are down. It refuses a busy area, so that is cut in four."""
    try:
        return fetch(f"https://api.openstreetmap.org/api/0.6/map.json?bbox={w:.5f},{s:.5f},{e:.5f},{n:.5f}")["elements"]
    except urllib.error.HTTPError as error:
        if error.code != 400 or e-w < .02:
            raise
    x, y = (w+e)/2, (s+n)/2
    return [item for box in [(w, s, x, y), (x, s, e, y), (w, y, x, n), (x, y, e, n)] for item in pieces(*box)]


def download():
    """One request for the whole window. The public query servers are often busy."""
    if SAVED.exists():
        return print("Using", SAVED, "from an earlier download. Delete it for a fresh copy.")
    w, s, e, n = BBOX
    around = [""]
    if OUTLINE:   # Everything in the drawn area, and only main roads and towns in the rest of the window.
        near = sh.transform(OUTLINE.buffer(1000).simplify(300), lambda a: np.column_stack(to_degrees.transform(*a.T)))
        around = ['(poly:"'+" ".join(f"{y:.4f} {x:.4f}" for x, y in sh.get_coordinates(p.exterior))+'")' for p in sh.get_parts(near)]
    ways = 'way[highway][highway!~"^(service|residential)$"]' if CELL > 10 else "way[highway]"
    want = [ways, 'relation[route~"^(hiking|foot|bicycle|mtb|horse)$"]', "node[natural=peak]", "nwr[natural=spring][name]", "nwr[natural=water][name]",
            "node[highway=trailhead]", "way[amenity=parking]", "node[amenity=parking]", "wr[landuse=military]", 'wr[military~"^(range|danger_area|training_area)$"]']
    query = f"""[out:json][timeout:170][bbox:{s},{w},{n},{e}];
({";".join(part+place for place in around for part in want)};way[highway~"^({"|".join(MAIN)})$"];node[place~"^({"|".join(TOWNS)})$"][name];);
out geom;"""
    for server in SERVERS:
        try:
            found = fetch(server, urllib.parse.urlencode({"data":query}).encode(), 180)["elements"]
            assert found, "empty answer"
            break
        except Exception as error:
            print(server.split("/")[2], "did not answer:", error)
    else:
        if (e-w)*(n-s) > .1:   # Too much to ask of a service meant for editing the map.
            sys.exit("The query servers are busy. Wait a few minutes and run this again")
        print("Using api.openstreetmap.org instead")
        found = {(i["type"], i["id"]):i for i in pieces(w, s, e, n)}
        at = {k[1]:{"lon":i["lon"], "lat":i["lat"]} for k, i in found.items() if k[0] == "node"}
        for i in found.values():
            if i["type"] == "way":
                i["geometry"] = [at[k] for k in i["nodes"] if k in at]
        found = [i for i in found.values() if i.get("tags")]
    for i in found:   # Anyone can edit OpenStreetMap, and these names end up on a web page.
        if "tags" in i:
            i["tags"] = {k:plain(v) for k, v in i["tags"].items()}
    SAVED.write_text(json.dumps({"elements":found}))


def meters(points):
    return np.column_stack(to_grid.transform([p["lon"] for p in points], [p["lat"] for p in points]))


def ways():
    """Every mapped road and path in the window: id, tags and line in meters."""
    found = {}
    for e in json.loads(SAVED.read_text())["elements"]:
        if e["type"] == "way" and "highway" in e.get("tags", {}) and len(e.get("geometry", [])) > 1:
            found[e["id"]] = (e["tags"], sh.LineString(meters(e["geometry"])))
    return found


def is_path(tags):
    return tags["highway"] in PATHS and tags.get("access") not in ("private", "no") and tags.get("foot") not in ("private", "no") and tags.get("footway") not in ("sidewalk", "crossing")


def write(name, rows):
    """GeoJSON in longitude and latitude."""
    features = []
    for geometry, properties in rows:
        g = sh.transform(geometry, lambda a: np.column_stack(to_degrees.transform(*a.T)).round(7))
        features.append({"type":"Feature", "properties":properties, "geometry":sh.geometry.mapping(g)})
    (WORK/name).write_text(json.dumps({"type":"FeatureCollection", "features":features}))


def single_line(lines):
    """The longest way through connected pieces. This drops side loops and the second half of a divided road."""
    graph = defaultdict(dict)
    for line in lines:
        c = [tuple(p) for p in sh.get_coordinates(line).round(1).tolist()]
        for a, b in zip(c, c[1:]):
            graph[a][b] = graph[b][a] = float(np.hypot(a[0]-b[0], a[1]-b[1]))

    def farthest(start):
        best, before, heap = {start:0}, {start:None}, [(0, start)]
        while heap:
            d, p = heapq.heappop(heap)
            if d > best[p]:
                continue
            for q, step in graph[p].items():
                if d+step < best.get(q, 1e12):
                    best[q], before[q] = d+step, p
                    heapq.heappush(heap, (d+step, q))
        end = max(best, key=best.get)
        track = [end]
        while before[track[-1]] is not None:
            track.append(before[track[-1]])
        return end, best, track

    left, longest = set(graph), []
    while left:
        end, seen, _ = farthest(next(iter(left)))
        left -= seen.keys()
        _, best, track = farthest(end)
        longest.append((max(best.values()), track))
    longest.sort(key=lambda p: -p[0])
    return sh.LineString(longest[0][1]), [round(d) for d, _ in longest[1:]]


def fold(name):
    """Small letters without accents or apostrophes, so that Kokee matches Kōkeʻe."""
    return "".join(c for c in unicodedata.normalize("NFD", name.lower()) if not unicodedata.combining(c) and c not in "'’‘ʻ`")


def road(found):
    lines = [g for t, g in found.values() if t["highway"] not in PATHS and fold(ROAD_ON_MAP or ROAD) in (fold(t.get("name", "")), *(r.strip() for r in fold(t.get("ref", "")).split(";")))]
    if not lines:
        named = defaultdict(float)
        for t, g in found.values():
            if t["highway"] not in PATHS and (t.get("name") or t.get("ref")):
                named[t.get("name") or t["ref"]] += g.intersection(AREA).length
        print("No road is called", repr(ROAD_ON_MAP or ROAD)+". Set ROAD, or ROAD_ON_MAP if visitors use another name, in starter/area.py. Choose from this list, longest first:")
        for n, m in sorted(named.items(), key=lambda p: -p[1])[:15]:
            print(f"  {m/MILE:5.1f} mi  {n}")
        sys.exit(1)
    line, rest = single_line(lines)
    # A road that leaves the window and returns is cut in pieces. The route planner needs one.
    inside = sorted((p for p in sh.get_parts(line.intersection(WINDOW)) if p.geom_type == "LineString"), key=lambda p: -p.length)
    if not inside:
        return print(f"{ROAD} does not enter the window")
    write("roads.geojson", [(inside[0], {"name":ROAD})])
    print(f"Road: {ROAD}, {inside[0].length/MILE:.1f} mi as one line.")
    left = [round(p.length) for p in inside[1:]]+rest
    if left:
        print("  Left out pieces of", ", ".join(map(str, left)), "m that are not connected to it inside the window.")


def others(found):
    """The other main roads, drawn thinner so that people can see where they are."""
    same = {fold(ROAD_ON_MAP or ROAD), fold(ROAD)}
    write("others.geojson", [(g, {"name":t.get("name", t.get("ref", ""))}) for t, g in found.values()
                             if t["highway"] in MAIN and not same & {fold(t.get("name", "")), *(r.strip() for r in fold(t.get("ref", "")).split(";"))}])


def spot(e):
    """Size, name, kind and place of a lake or spring, inside the area."""
    kind = "spring" if e["tags"]["natural"] == "spring" else "lake"
    parts = [m["geometry"] for m in e.get("members", []) if m.get("role") != "inner" and m.get("geometry")] or [e.get("geometry") or [e]]
    if "lat" not in parts[0][0]:   # A lake drawn in parts, from the backup server, which leaves out its shape.
        return None
    shapes = [sh.LineString(meters(part)) if len(part) > 1 else sh.Point(meters(part)[0]) for part in parts]
    shape = sh.make_valid(sh.union_all(sh.get_parts(sh.polygonize(shapes))))   # A shore is often mapped in several pieces.
    shape = sh.intersection(sh.union_all(shapes) if shape.is_empty else shape, AREA)
    if shape.is_empty:
        return None
    at = shape.representative_point()
    return round(shape.area), e["tags"]["name"], kind, round(at.x-WEST), round(TOP-at.y)


def places():
    """Parking, trailheads and peaks to choose from, and labels for the map. A person decides what goes in places.csv."""
    rows, tall, water, towns = [], {}, [], []
    for e in json.loads(SAVED.read_text())["elements"]:
        t = e.get("tags", {})
        if t.get("natural") in ("spring", "water") and t.get("name"):
            water.append(spot(e))
            continue
        if t.get("place") in TOWNS and t.get("name") and "lat" in e:
            x, y = to_grid.transform(e["lon"], e["lat"])
            if WINDOW.contains(sh.Point(x, y)):
                towns.append((int(re.sub(r"\D", "", t.get("population", "")) or 0), t["name"], "city", round(x-WEST), round(TOP-y)))
            continue
        kind = "PARKING" if t.get("amenity") == "parking" else "TRAILHEAD" if t.get("highway") == "trailhead" else "peak" if t.get("natural") == "peak" else None
        if not kind or kind == "peak" and not t.get("name") or t.get("access") in ("private", "no"):
            continue
        c = e.get("geometry") or [e]
        lon, lat = (sum(p[k] for p in c)/len(c) for k in ("lon", "lat"))
        x, y = to_grid.transform(lon, lat)
        if AREA.contains(sh.Point(x, y)):
            rows.append([t.get("name", ""), kind, round(lon, 6), round(lat, 6), "lower" if kind == "PARKING" else "", "", "", round(x-WEST), round(TOP-y)])
            if kind == "peak":
                tall[t["name"]] = float(re.sub(r"[^\d.].*", "", t.get("ele", "")) or 0)
    rows.sort(key=lambda r: (r[1], not r[0], r[0]))
    with open(WORK/"places_osm.csv", "w", newline="") as fp:
        out = csv.writer(fp)
        out.writerow("name kind lon lat zone note trails x y".split())
        out.writerows(rows)
    print("Places to choose from:", ", ".join(f"{sum(r[1] == k for r in rows)} {k.lower()}" for k in ("PARKING", "TRAILHEAD", "peak")), "in work/places_osm.csv")
    if NAMED.exists():
        return
    labels = []   # The highest peaks, largest lakes and towns and named springs, set apart from each other. A person can edit this list.
    peaks = [(tall[r[0]], r[0], "peak", r[7], r[8]) for r in rows if r[1] == "peak"]
    wider = max(1, WIDTH/20000, HEIGHT/10000)
    for kind, most, apart in ("peak", 12, 1000), ("lake", 8, 500), ("spring", 8, 300), ("city", 8, 1500):
        for _, name, _, x, y in sorted((r for r in peaks+water+towns if r and r[2] == kind), key=lambda r: (-r[0], len(r[1]), r)):
            same = [r for r in labels if r[1] == kind]
            if len(same) < most and all(name != r[0] and np.hypot(x-r[2], y-r[3]) > apart*wider for r in same):
                labels.append([name, kind, x, y])
    with open(NAMED, "w", newline="") as fp:
        out = csv.writer(fp)
        out.writerow(["name", "kind", "x", "y"])
        out.writerows(labels)


def titles(found):
    """The trail name of each path: its own, or that of the marked route that uses it."""
    names = {i:t["name"] for i, (t, _) in found.items() if t.get("name") and is_path(t)}
    for e in json.loads(SAVED.read_text())["elements"]:
        if e["type"] == "relation" and e.get("tags", {}).get("name"):
            for m in e.get("members", []):
                if m["type"] == "way" and m["ref"] in found and is_path(found[m["ref"]][0]):
                    names.setdefault(m["ref"], e["tags"]["name"])
    return names


def trails(found):
    """Trails from OpenStreetMap alone, for places where no agency publishes them."""
    names, groups, left = titles(found), defaultdict(list), set()
    for i, name in names.items():
        tags, line = found[i]
        if line.intersects(WINDOW):
            # Dirt roads, climbers' routes and paths that people made themselves are not trails to send visitors to.
            road = tags["highway"] == "track" and re.search(r"\b(road|rd|drive|street|avenue|lane)$", name, re.I)
            if road or tags.get("informal") == "yes" or "alpine" in tags.get("sac_scale", "") or re.search("approach|descent|climb|scramble", name, re.I):
                left.add(name)
            else:
                groups[name].append(i)
    rows, ids = [], {}
    for name in sorted(groups):
        key = re.sub(r"[^a-z0-9]+", "-", re.sub(r"\btrail\b", "", fold(name))).strip("-")[:24] or "trail"
        while key in ids.values() or key.upper().startswith(("SNO", "1900G")):
            key = "T-"+key
        ids[name] = key
        rows += [(found[i][1], {TRAIL_ID:key, TRAIL_NAME:name, "source":"OpenStreetMap"}) for i in groups[name]]
    write("trails.geojson", rows)
    blank = sum(g.intersection(WINDOW).length for i, (t, g) in found.items() if is_path(t) and i not in names)
    print(f"Trails: {len(ids)} from OpenStreetMap, {sum(g.intersection(WINDOW).length for g, _ in rows)/MILE:.0f} mi. Another {blank/MILE:.0f} mi of paths have no name and were left out.")
    if left := sorted(left-set(groups)):
        print(f"  Left out {len(left)} dirt roads, climbers' routes and informal paths:", ", ".join(left))
    print("  Nobody has checked that these trails are open to the public. Compare them with the land manager's map.")


def bare(name):
    """A name without the words that agencies write in different ways."""
    words = re.sub(r"[^a-z0-9 ]", "", fold(name).replace("-", " ").replace("/", " ")).split()
    return " ".join(sorted(w.rstrip("s") for w in words if w not in ("trail", "tr", "the", "path", "nrt", "mount", "mountain", "mt", "mtn")))


def numbers(tags):
    """Trail numbers on a path, from its ref or from a name such as "Cottonwood Trail #489"."""
    return {n.strip().upper() for n in tags.get("ref", "").split(";")+re.findall(r"#\s?([\w-]+)", tags.get("name", "")) if n.strip()}


def saved_trails():
    """The trail lines you collected. An empty list means the agency has none here."""
    try:
        return json.loads((WORK/"trails.geojson").read_text())["features"]
    except (ValueError, KeyError, TypeError):
        sys.exit("work/trails.geojson is not a trail file, so the download probably failed. Download it again, or delete it to use OpenStreetMap's trails")


def lines(found):
    if not AGENCY.exists():
        assert saved_trails(), "work/trails.geojson is empty. Run: python starter/osm.py get"
        if (saved_trails()[0].get("properties") or {}).get("source") == "OpenStreetMap":
            sys.exit("These trails already come from OpenStreetMap, so there is nothing to match. Skip this step")
    groups, label = defaultdict(list), {}
    for f in trail_lines(AGENCY if AGENCY.exists() else WORK/"trails.geojson"):
        key = str(f["properties"][TRAIL_ID]).strip()
        label[key] = f["properties"][TRAIL_NAME]
        groups[key].append(sh.transform(sh.force_2d(sh.geometry.shape(f["geometry"])), lambda a: np.column_stack(to_grid.transform(*a.T))))
    agency = {k:sh.union_all(g) for k, g in groups.items()}
    if not any(g.intersects(WINDOW) for g in agency.values()):
        sys.exit("No line in your trail file is on this map. Check that it covers this area and is in longitude and latitude")
    if not AGENCY.exists():
        AGENCY.write_text((WORK/"trails.geojson").read_text())   # The agency's own lines stay here.
    names = titles(found)
    inside = {i:g.intersection(WINDOW) for i, (t, g) in found.items() if is_path(t) and g.intersects(WINDOW)}
    if not MATCHES.exists():
        # A path that shares its name with several agency trails goes to the nearest one.
        named = defaultdict(list)
        for i, line in inside.items():
            spots = sh.line_interpolate_point(line if line.geom_type == "LineString" else max(sh.get_parts(line), key=sh.length), np.linspace(0, 1, 20), normalized=True)
            away = {k:float(sh.distance(spots, g).mean()) for k, g in agency.items()
                    if (k.upper() in numbers(found[i][0]) or i in names and bare(names[i]) == bare(label[k]) != "") and line.distance(g) < 1000}
            if away:
                named[min(away, key=away.get)].append(i)
        ids, tree = list(inside), sh.STRtree(list(inside.values()))
        table = ["use trail_no trail_name agency_mi osm_mi why osm_names ways".split()]
        for k, g in sorted(agency.items()):
            old = g.intersection(WINDOW).length
            if old < 30:
                continue
            same = named[k]
            beside = g.buffer(60)
            near = [i for i in (ids[n] for n in sorted(tree.query(beside, predicate="intersects"))) if inside[i].length > 50 and inside[i].intersection(beside).length > .6*inside[i].length]
            pick = same or near
            new = sum(inside[i].length for i in pick)
            sure = bool(same) and .75 < new/old < 1.33
            why = "same name or number" if sure else "same name or number, but the length differs" if same else "close by, no matching name" if near else "nothing nearby"
            mapped = sh.union_all([inside[ids[n]].buffer(25) for n in tree.query(beside, predicate="intersects")]) if not sure else None
            fits = not sure and g.intersection(WINDOW).intersection(mapped).length > .9*old
            if fits:
                why = "already within 25 m of mapped paths"
            table.append(["yes" if sure else "ok" if fits else "", k, label[k], f"{old/MILE:.2f}", f"{new/MILE:.2f}", why,
                          "; ".join(sorted({names.get(i, "no name") for i in pick})), " ".join(map(str, pick))])
        with open(MATCHES, "w", newline="") as fp:   # Written at the end, so a stopped run leaves no half list.
            csv.writer(fp).writerows(table)
    rows, source, drawn = [], {}, {}
    for r in csv.DictReader(open(MATCHES)):
        if r["use"].strip().lower() == "yes":
            missing = [i for i in r["ways"].split() if int(i) not in found]
            assert r["ways"].split() and not missing, f"{r['trail_no']}: ways {missing} are not in this window"
            drawn[r["trail_no"]] = sh.union_all([found[int(i)][1] for i in r["ways"].split()])
    for k, g in agency.items():
        rows.append((drawn.get(k, g), {TRAIL_ID:k, TRAIL_NAME:label[k]}))
        source[k] = 100 if k in drawn else 0
    write("trails.geojson", rows)
    (WORK/"line_sources.json").write_text(json.dumps(source))
    total = sum(g.intersection(WINDOW).length for g in agency.values())
    print(f"{len(drawn)} of {len(agency)} trails now follow OpenStreetMap, {100*sum(agency[k].intersection(WINDOW).length for k in drawn)/total:.0f}% of the miles.")
    if fine := sum(r["use"].strip().lower() == "ok" for r in csv.DictReader(open(MATCHES))):
        print(f"{fine} more already sit on mapped paths, so they keep the agency's line. They say ok.")
    print("Blank rows in", MATCHES, "need a person. Look at each way at https://www.openstreetmap.org/way/NUMBER, write yes, and run this again.")
    final = {k:drawn.get(k, g) for k, g in agency.items()}
    for a in final:
        for b in final:
            if a < b and (a in drawn) != (b in drawn) and agency[a].distance(agency[b]) < 15 < final[a].distance(final[b]) and agency[a].intersects(WINDOW):
                print(f"  {a} {label[a]} and {b} {label[b]} used to meet. They are now {final[a].distance(final[b]):.0f} m apart.")


if __name__ == "__main__":
    step = sys.argv[1] if len(sys.argv) == 2 else ""
    assert step in ("get", "lines"), "Say: python starter/osm.py get, or python starter/osm.py lines"
    WORK.mkdir(exist_ok=True)
    if step == "get":
        download()
    found = ways()
    if step == "lines":
        lines(found)
    else:
        write("osm.geojson", [(g, {"id":i}) for i, (t, g) in found.items() if is_path(t)])
        road(found)
        others(found)
        places()
        own = WORK/"trails.geojson"
        if own.exists() and not saved_trails():
            print("work/trails.geojson is empty. The agency has no trails here, so this makes them from OpenStreetMap.")
            own.unlink()
        if not own.exists():
            trails(found)

"""Download everything the map needs for your whole area, then write a plain summary of what is there.

Starter script from the atlas wiki, in docs/wiki/. Run it after draw.py, or after you set WEST and TOP in area.py:
python starter/gather.py
It gets elevation, Forest Service trails, named water, OpenStreetMap, public land and county lines into work/.
Then it writes work/area.md, so that you, or an AI agent helping you, know the place before you choose names.
It keeps finished downloads, so run it again if a service was busy.
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import json
import math
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

import numpy as np
import rasterio
import shapely as sh

from area import BBOX, CELL, DRAWN, EPSG, HEIGHT, OUTLINE, TOP, TRAIL_ID, TRAIL_NAME, WEST, WIDTH, to_degrees
import osm

WORK, DEM, MARK = Path("work"), Path("work/dem5.tif"), Path("work/gathered.json")
USGS = "https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/13/TIFF/current"
AREA = sh.transform(OUTLINE, lambda a: np.column_stack(to_degrees.transform(*a.T))) if OUTLINE else sh.box(*BBOX)
DEGREE = 111000   # Meters. Only used to choose how closely lines are drawn.


def ask(url, query=None, wait=90):
    """JSON from a public service. They are often busy for a moment, so it tries three times."""
    for pause in (4, 15, None):
        try:
            request = urllib.request.Request(url+"?"+urllib.parse.urlencode(query or {"f":"json"}), headers={"User-Agent":"atlas-builder"})
            found = json.load(urllib.request.urlopen(request, timeout=wait))
            if "error" not in found:
                return found
            problem = found["error"]
        except (OSError, ValueError) as error:
            problem = error
        if pause is None:
            raise RuntimeError(f"{url.split('/')[2]} did not answer: {problem}")
        time.sleep(pause)


def layer(url, fields, where="1=1", detail=CELL/2):
    """Every feature of an ArcGIS layer that touches the area, a page at a time."""
    found, seen = [], 0
    while True:
        page = ask(url+"/query", {"geometry":",".join(map(str, BBOX)), "geometryType":"esriGeometryEnvelope", "inSR":4326, "spatialRel":"esriSpatialRelIntersects",
                                  "where":where, "outFields":fields, "outSR":4326, "maxAllowableOffset":detail/DEGREE, "resultOffset":seen, "f":"geojson"})
        rows = page.get("features", [])
        seen += len(rows)
        found += [f for f in rows if f["geometry"] and sh.make_valid(sh.geometry.shape(f["geometry"])).intersects(AREA)]
        if not rows or not (page.get("exceededTransferLimit") or page.get("properties", {}).get("exceededTransferLimit")):
            return found


def save(name, features):
    (WORK/name).write_text(json.dumps({"type":"FeatureCollection", "features":features}))
    return len(features)


def warp(sources, way):
    """Put elevation files on the map grid. The second call draws on top of the first."""
    new = ["-t_srs", f"EPSG:{EPSG}", "-te", *map(str, (WEST, TOP-HEIGHT, WEST+WIDTH, TOP)), "-tr", str(CELL), str(CELL), "-ot", "Float32", "-dstnodata", "-9999", "-co", "COMPRESS=DEFLATE"]
    subprocess.run(["gdalwarp", "-q", *([] if Path("work/part.tif").exists() else new), "-r", way, "-multi", "-wo", "NUM_THREADS=ALL_CPUS", "--config", "GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR",
                    "--config", "GDAL_HTTP_MAX_RETRY", "4", *["/vsicurl/"+s for s in sources], "work/part.tif"], check=True)


def elevation():
    """The seamless 10 m map of the whole country first. On a detailed map, one-meter surveys go on top, newest last."""
    (WORK/"part.tif").unlink(missing_ok=True)
    w, s, e, n = BBOX
    squares = [f"{USGS}/n{y:02d}w{x:03d}/USGS_13_n{y:02d}w{x:03d}.tif" for y in range(math.floor(s)+1, math.ceil(n)+1) for x in range(math.floor(-e)+1, math.ceil(-w)+1)]

    def there(url):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, method="HEAD", headers={"User-Agent":"atlas-builder"}), timeout=30).status == 200
        except urllib.error.HTTPError as error:
            if error.code not in (403, 404):
                raise   # A busy server is not open sea.
            return False   # Open sea has no file.
    with ThreadPoolExecutor(4) as pool:
        squares = [u for u, ok in zip(squares, pool.map(there, squares)) if ok]
    if not squares:
        raise RuntimeError("the USGS has no 10 m elevation here. Follow page 5 of the wiki")
    warp(squares, "average" if CELL > 10 else "bilinear")
    fine = []
    if CELL <= 5:
        found = ask("https://tnmaccess.nationalmap.gov/api/v1/products", {"datasets":"Digital Elevation Model (DEM) 1 meter", "bbox":",".join(map(str, BBOX)), "max":200})["items"]
        fine = [i["downloadURL"] for i in sorted(found, key=lambda i: i["publicationDate"]) if i["downloadURL"].endswith(".tif")]
        if fine:
            warp(fine, "average")
    with rasterio.open(WORK/"part.tif", "r+") as dem:
        z = dem.read(1)
        empty = z < -500
        if empty.any():
            if z[~empty].min() > 10:
                raise RuntimeError(f"{100*empty.mean():.1f} percent of the elevation is missing. Follow page 5 of the wiki")
            z[empty] = 0   # Open sea.
            dem.write(z, 1)
    (WORK/"part.tif").rename(DEM)
    return f"{z.min():.0f} to {z.max():.0f} m, from {'one-meter surveys over ' if fine else ''}the seamless 10 m map"+(f" ({len(fine)} survey files)" if fine else "")


def trails():
    """Forest Service trails. Where there are none, osm.py makes the list from OpenStreetMap."""
    found = layer("https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublish_01/MapServer/0", "trail_no,trail_name", detail=1)
    good = [f for f in found if str(f["properties"].get("trail_no") or "").strip() and str(f["properties"].get("trail_name") or "").strip()]
    if not good:
        return "no Forest Service trails here, so OpenStreetMap will supply them"
    for f in good:
        f["properties"] = {TRAIL_ID:f["properties"]["trail_no"], TRAIL_NAME:f["properties"]["trail_name"]}
    save("trails.geojson", good)
    return f"{len({f['properties'][TRAIL_ID] for f in good})} Forest Service trails"


def water():
    nhd = "https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer/"
    lakes = save("lakes.geojson", layer(nhd+"12", "gnis_name,areasqkm", f"gnis_name IS NOT NULL AND areasqkm > {16*CELL**2/1e6}"))
    return f"{lakes} named lakes, {save('streams.geojson', layer(nhd+'6', 'gnis_name', 'gnis_name IS NOT NULL'))} pieces of named streams"


def land():
    pad = "https://services.arcgis.com/v01gqwM5QqNysAAi/arcgis/rest/services/Manager_Name_PADUS/FeatureServer/0"
    words = {f["name"]:{c["code"]:c["name"] for c in f["domain"]["codedValues"]} for f in ask(pad)["fields"] if (f.get("domain") or {}).get("codedValues")}
    found = layer(pad, "Unit_Nm,Mang_Name,Des_Tp,Loc_Ds,FeatClass,Src_Date", detail=max(20, CELL))
    for f in found:
        f["properties"] = {k:words.get(k, {}).get(v, v) for k, v in f["properties"].items()}
    return f"{save('lands.geojson', found)} public or protected areas"


def counties():
    census = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/"
    states = {f["properties"]["STATE"]:f["properties"]["NAME"] for f in layer(census+"0", "NAME,STATE", detail=100)}
    found = layer(census+"1", "NAME,STATE", detail=100)
    for f in found:
        f["properties"]["state"] = states.get(f["properties"]["STATE"], "")
    save("counties.geojson", found)
    return ", ".join(f"{f['properties']['NAME']}, {f['properties']['state']}" for f in found)


def paths():
    osm.download()
    return f"{len(osm.ways()):,} roads and paths"


if __name__ == "__main__":
    WORK.mkdir(exist_ok=True)
    here = {"window":[EPSG, WEST, TOP, WIDTH, HEIGHT, CELL], "outline":DRAWN.read_text() if DRAWN.exists() else ""}
    old = [p.name for p in WORK.iterdir() if p != DRAWN]
    if MARK.exists() and json.loads(MARK.read_text()) != here:
        sys.exit("work/ holds downloads for a different area. Move them somewhere else, then run this again: "+", ".join(sorted(old)))
    MARK.write_text(json.dumps(here))
    jobs = [("Elevation", DEM, elevation), ("Trails", WORK/"trails.geojson", trails), ("Water", WORK/"streams.geojson", water), ("Public land", WORK/"lands.geojson", land),
            ("Counties", WORK/"counties.geojson", counties), ("OpenStreetMap", WORK/"osm.json", paths)]
    failed = []

    def run(job):
        name, path, get = job
        try:
            print(f"{name}: "+("kept from an earlier run" if path.exists() else get()), flush=True)
        except (Exception, SystemExit) as error:
            failed.append(name)
            print(f"{name}: NOT FINISHED. {error}", flush=True)
    with ThreadPoolExecutor(6) as pool:
        list(pool.map(run, jobs))
    if failed:
        sys.exit("Run this again in a few minutes to finish: "+", ".join(failed))
    import brief
    brief.write()

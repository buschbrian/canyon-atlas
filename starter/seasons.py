"""Find when leaves turn, when grass dries and where snow lies in your area, from satellite pictures.

Starter script from the atlas wiki, in docs/wiki/. Run it after trees.py. It takes a few minutes.
It reads several years of free Sentinel-2 pictures, works out typical dates and writes them into
public/forest.js. The results are typical for past years. They are not a report for this year.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from pathlib import Path
import csv
import json
import re
import urllib.request

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds

from area import BBOX, EPSG, TOP, WEST

YEARS = range(date.today().year-5, date.today().year+1)
SAVED = Path("work/satellite.npz")
BANDS = ["red", "green", "nir", "swir16", "scl"]
ROWS, COLS = 100, 200   # Cells of 100 m.
GROUPS = ["conifer", "spruce", "aspen", "maple", "oak", "small", "leafy"]
OPTIONS = {"GDAL_DISABLE_READDIR_ON_OPEN":"EMPTY_DIR", "GDAL_HTTP_MAX_RETRY":"3", "GDAL_HTTP_RETRY_DELAY":"1", "VSI_CACHE":"TRUE"}


def search(year):
    body = {"collections":["sentinel-2-l2a"], "bbox":BBOX, "datetime":f"{year}-01-01T00:00:00Z/{year}-12-31T23:59:59Z", "limit":250,
            "query":{"eo:cloud_cover":{"lt":60}}}
    request = urllib.request.Request("https://earth-search.aws.element84.com/v1/search", json.dumps(body).encode(),
                                     {"Content-Type":"application/json", "User-Agent":"atlas-builder"})
    return json.load(urllib.request.urlopen(request, timeout=60))["features"]


def covers(item):
    """True when this picture's square holds the whole window."""
    left, top = item["assets"]["scl"]["proj:transform"][2::3][:2]
    w, s, e, n = transform_bounds(EPSG, item["properties"]["proj:epsg"], WEST, TOP-10000, WEST+20000, TOP)
    return left <= w and e <= left+109800 and n <= top and top-109800 <= s


def read(item):
    """One picture on the 100 m grid. Values are reflectance times 10,000, and the last band names cloud, snow and shadow."""
    out = []
    try:
        with rasterio.Env(**OPTIONS):
            for band in BANDS:
                with rasterio.open(item["assets"][band]["href"]) as src:
                    with WarpedVRT(src, crs=f"EPSG:{EPSG}", transform=from_origin(WEST, TOP, 100, 100), width=COLS, height=ROWS,
                                   resampling=Resampling.nearest if band == "scl" else Resampling.average) as grid:
                        out.append(grid.read(1))
    except rasterio.errors.RasterioError:
        return None
    return np.stack(out).astype("i2")


def pictures():
    if SAVED.exists():
        saved = np.load(SAVED)
        return saved["days"], saved["cells"]
    with ThreadPoolExecutor(6) as pool:
        items = [i for found in pool.map(search, YEARS) for i in found]
    # Squares overlap. One that holds the whole window is enough.
    whole = Counter(i["properties"]["grid:code"] for i in items if covers(i))
    if whole:
        items = [i for i in items if i["properties"]["grid:code"] == whole.most_common(1)[0][0]]
    print("Reading", len(items), "pictures from", YEARS[0], "to", YEARS[-1])
    with ThreadPoolExecutor(24) as pool:
        cells = list(pool.map(read, items))
    keep = [n for n, c in enumerate(cells) if c is not None and (c[4] > 0).mean() > .02]
    days = np.array([date.fromisoformat(items[n]["properties"]["datetime"][:10]).timetuple().tm_yday for n in keep])
    cells = np.stack([cells[n] for n in keep])
    np.savez_compressed(SAVED, days=days, cells=cells)
    return days, cells


def smooth(days, values, reach, share=50):
    """A typical value for each day of the year, from all pictures within reach days. The year wraps around."""
    out = np.full(366, np.nan)
    for d in range(366):
        apart = np.abs(days-(d+1))
        near = np.minimum(apart, 366-apart) <= reach
        if near.sum() >= 3:
            out[d] = np.nanpercentile(values[near], share)
    known = np.flatnonzero(np.isfinite(out))
    assert len(known) > 60, "Too few clear pictures. Try more years in YEARS"
    out = np.interp(np.arange(366), np.concatenate([known-366, known, known+366]), np.tile(out[known], 3))
    return np.convolve(np.pad(out, 7, mode="wrap"), np.ones(15)/15, "valid")


def over(mask, values, days):
    """One value for each picture that shows at least a quarter of the cells in a mask."""
    seen = np.isfinite(values[:, mask]).mean(1) > .25
    return days[seen], np.nanmedian(values[seen][:, mask], axis=1)


def leaf_dates(days, ndvi, red, mask):
    """Days when leaves start, fill out, begin to turn, peak and fall."""
    d, v = over(mask, ndvi, days)
    green = smooth(d, v, 9)
    d, v = over(mask, red, days)
    warm = smooth(d, v, 7)
    top = int(np.argmax(np.where((np.arange(366) > 120) & (np.arange(366) < 270), green, -1)))
    low = min(green[45:top].min(), green[top:350].min())
    level = (green-low)/(green[top]-low)
    rise, fall = level[:top], level[top:]
    start = int(np.flatnonzero(rise < .2)[-1])+1 if (rise < .2).any() else 60
    full = int(np.flatnonzero(rise < .85)[-1])+1
    turn = top+int(np.flatnonzero(fall > .88)[-1])+1 if (fall > .88).any() else top+30
    bare = top+int(np.flatnonzero(fall < .2)[0])+1 if (fall < .2).any() else 350
    peak = turn+int(np.argmax(warm[turn:bare+1]))+1
    return start, full, turn, peak, bare, float(green[top]-low)


def snow_line(cover, height):
    """The height that best divides bare ground below from snow above, for cells that are 0 to 1 snow."""
    order = np.argsort(height)
    h, c = height[order], cover[order]
    wrong = np.concatenate([[0], np.cumsum(c)])+np.concatenate([np.cumsum((1-c)[::-1])[::-1], [0]])
    k = int(np.argmin(wrong))
    return h[0]-200 if k == 0 else h[-1]+300 if k == len(h) else h[k]


def table(rows):
    return "[["+"],[".join(",".join(f"{v:g}" for v in r) for r in rows)+"]]"


if __name__ == "__main__":
    days, cells = pictures()
    print(len(days), "clear enough to use")
    red, green, nir, swir = (np.where(cells[:, b] > 0, cells[:, b], np.nan).astype("f4") for b in range(4))
    scene = cells[:, 4]
    clear = np.isin(scene, [2, 4, 5, 6, 7, 11]) & np.isfinite(red+green+nir+swir)
    white = (green-swir)/(green+swir)
    ndvi = np.where(clear & (white < .1), (nir-red)/(nir+red), np.nan)
    warm = np.where(clear & (white < .1), (red-green)/(red+green), np.nan)

    # What grows in each 100 m cell, and how it faces.
    look = Path("public/forest.js").read_text()
    stays = {int(k) for k in re.findall(r"(\d):'#", re.search(r"^const evergreen=\{(.*)\}$", look, re.M)[1])}
    square = lambda a: a.reshape(ROWS, 4, COLS, 4).mean((1, 3))
    layer = lambda n: rasterio.open(f".lidar/landfire/{n}.tif").read(1)[4:404, 4:804]
    evt, cover = layer("EVT"), square(layer("CC").clip(0, 100)/100)
    share, wooded = np.zeros((7, ROWS, COLS)), np.zeros((ROWS, COLS))
    for r in csv.DictReader(open("work/tree_groups.csv")):
        part = square(evt == int(r["code"]))
        wooded += part
        share += np.array([float(r[g])/100 for g in GROUPS])[:, None, None]*part
    turns = [g for g in range(7) if g not in stays]
    leafy = share[turns].sum(0)
    land = {int(r["VALUE"]) for r in csv.DictReader(open(".lidar/landfire/LF2024_EVT.csv", encoding="utf-8-sig")) if r["EVT_LF"] in ("Herb", "Shrub", "Sparse", "Agriculture")}
    open_ground = (square(np.isin(evt, list(land))) > .8) & (wooded < .1)
    z = rasterio.open("work/dem5.tif").read(1).reshape(ROWS, 20, COLS, 20).mean((1, 3))
    south, east = np.gradient(z, 100)
    steep = np.hypot(south, east)
    facing = np.where(steep > .08, south/np.maximum(steep, 1e-6), 0)   # Falls to the north: 1. Falls to the south: -1.
    print({"leafy cells":int((leafy > .7).sum()), "open cells":int(open_ground.sum())})
    np.savez("work/seasons_debug.npz", ndvi=ndvi, warm=warm, white=white, clear=clear, days=days, leafy=leafy, share=share, open_ground=open_ground, z=z, facing=facing, cover=cover, evergreen=wooded-leafy, scene=scene, nir=nir)

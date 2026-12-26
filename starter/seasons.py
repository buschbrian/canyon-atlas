"""Find when leaves turn, when grass dries and where snow lies in your area, from satellite pictures.

Starter script from the atlas wiki, in docs/wiki/. Run it after trees.py. It takes a few minutes.
Leaf dates come from NASA's yearly record of leaf growth. Snow and dry grass come from several years of
Sentinel-2 pictures. Both are free and need no account. It writes typical dates into public/forest.js.
They describe past years. They are not a report for this year.
"""
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
import csv
import json
import re
import sys
import time
import urllib.parse
import urllib.request

import numpy as np
from pyproj import Transformer
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.vrt import WarpedVRT
from rasterio.warp import transform_bounds

from area import BBOX, CELL as PIXEL, COLOR, EPSG, HEIGHT, TOP, WEST, WIDTH, to_degrees
import trees

YEARS = range(date.today().year-5, date.today().year+1)
SAVED, LEAVES = Path("work/satellite.npz"), Path("work/leaves.json")   # Kept from the first run. Delete them for fresh data.
BANDS = ["red", "green", "nir", "swir16", "scl"]
CELL = 40*PIXEL   # Cells of 200 m on a 20 by 10 km map, so each picture's small preview is enough.
ROWS, COLS, PREVIEW = HEIGHT//CELL, WIDTH//CELL, min(3, int(np.log2(CELL/10))-1)
OPTIONS = {"GDAL_DISABLE_READDIR_ON_OPEN":"EMPTY_DIR", "GDAL_HTTP_MAX_RETRY":"3", "GDAL_HTTP_RETRY_DELAY":"1", "VSI_CACHE":"TRUE"}


def search(start, end):
    body = {"collections":["sentinel-2-l2a"], "bbox":BBOX, "datetime":f"{start}T00:00:00Z/{end}T23:59:59Z", "limit":250,
            "query":{"eo:cloud_cover":{"lt":50}}}
    request = urllib.request.Request("https://earth-search.aws.element84.com/v1/search", json.dumps(body).encode(),
                                     {"Content-Type":"application/json", "User-Agent":"atlas-builder"})
    found = json.load(urllib.request.urlopen(request, timeout=60))["features"]
    if len(found) < 250:
        return found
    half = start+(end-start)//2   # A full page may be cut short, so ask for each half.
    return search(start, half)+search(half+timedelta(days=1), end)


def covers(item):
    """True when this picture's square holds the whole window."""
    left, top = item["assets"]["scl"]["proj:transform"][2::3][:2]
    w, s, e, n = transform_bounds(EPSG, item["properties"]["proj:epsg"], WEST, TOP-HEIGHT, WEST+WIDTH, TOP)
    return left <= w and e <= left+109800 and n <= top and top-109800 <= s


def read(item):
    """One picture on the grid. Values are reflectance times 10,000, and the last band names cloud, snow and shadow."""
    out = []
    try:
        with rasterio.Env(**OPTIONS):
            for band in BANDS:
                level = PREVIEW-(band not in ("red", "green", "nir"))   # The 160 m preview inside each file, or finer on a small map.
                with rasterio.open(item["assets"][band]["href"], overview_level=level) as src:
                    with WarpedVRT(src, crs=f"EPSG:{EPSG}", transform=from_origin(WEST, TOP, CELL, CELL), width=COLS, height=ROWS,
                                   resampling=Resampling.nearest if band == "scl" else Resampling.average) as grid:
                        out.append(grid.read(1))
    except rasterio.errors.RasterioError:
        return None
    return np.stack(out).astype("i2")


def pictures():
    if SAVED.exists():
        saved = np.load(SAVED)
        if "window" in saved and saved["window"].tolist() == [WEST, TOP, EPSG] and saved["cells"].shape[2:] == (ROWS, COLS):
            return saved["days"], saved["cells"]
        print("The saved pictures show another area, so this gets new ones")
    with ThreadPoolExecutor(6) as pool:
        items = [i for found in pool.map(lambda y: search(date(y, 1, 1), date(y, 12, 31)), YEARS) for i in found]
    # Squares overlap. One that holds the whole window is enough.
    whole = Counter(i["properties"]["grid:code"] for i in items if covers(i))
    if whole:
        items = [i for i in items if i["properties"]["grid:code"] == whole.most_common(1)[0][0]]
    else:
        items = items[::max(1, len(items)//800)]   # A wide map needs several squares. An even share of their pictures will do.
    print("Reading", len(items), "pictures from", YEARS[0], "to", YEARS[-1], flush=True)
    with ThreadPoolExecutor(32) as pool:
        cells = list(pool.map(read, items))
    keep = [n for n, c in enumerate(cells) if c is not None and (c[4] > 0).mean() > .02]
    days = np.array([date.fromisoformat(items[n]["properties"]["datetime"][:10]).timetuple().tm_yday for n in keep])
    cells = np.stack([cells[n] for n in keep])
    np.savez_compressed(SAVED, days=days, cells=cells, window=[WEST, TOP, EPSG])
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


PEAK = {"maple":270, "aspen":275, "oak":285, "leafy":285, "small":290, "conifer":290}   # The best day of each group in trees.LEAVES.
PHASES = ["Greenup", "MidGreenup", "Maturity", "Senescence", "MidGreendown", "Dormancy"]


def leaf_record(leafy):
    """Typical day of the year for each phase, over the cells where most trees and shrubs drop their leaves."""
    middle = to_degrees.transform(WEST+WIDTH/2, TOP-HEIGHT/2)

    def ask(phase):
        query = {"latitude":round(middle[1], 4), "longitude":round(middle[0], 4), "band":phase+".Num_Modes_01", "startDate":f"A{YEARS[0]-3}001",
                 "endDate":f"A{YEARS[-1]}001", "kmAboveBelow":-(-HEIGHT//2000), "kmLeftRight":-(-WIDTH//2000)}
        request = urllib.request.Request("https://modis.ornl.gov/rst/api/v1/MCD12Q2/subset?"+urllib.parse.urlencode(query),
                                         headers={"Accept":"application/json", "User-Agent":"atlas-builder"})
        for wait in (5, 20, None):   # The service is often busy for a moment.
            try:
                return json.load(urllib.request.urlopen(request, timeout=60))
            except (OSError, ValueError) as error:
                if wait is None:
                    sys.exit(f"NASA's leaf record did not answer ({error}). Nothing was changed. Run this again later")
                time.sleep(wait)

    if LEAVES.exists():
        found = json.loads(LEAVES.read_text())
    else:
        with ThreadPoolExecutor(6) as pool:
            found = list(pool.map(ask, PHASES))
        LEAVES.write_text(json.dumps(found))
    size, rows, cols = found[0]["cellsize"], found[0]["nrows"], found[0]["ncols"]
    x = float(found[0]["xllcorner"])+(np.arange(cols)+.5)*size
    y = float(found[0]["yllcorner"])+(np.arange(rows)[::-1]+.5)*size
    east, north = Transformer.from_crs("+proj=sinu +R=6371007.181 +units=m", EPSG, always_xy=True).transform(*np.meshgrid(x, y))
    i, j = ((east-WEST)//CELL).astype(int), ((TOP-north)//CELL).astype(int)
    inside = (i >= 0) & (i < COLS) & (j >= 0) & (j < ROWS)
    part = np.where(inside, leafy[j.clip(0, ROWS-1), i.clip(0, COLS-1)], 0)
    enough = min(15, max(4, int(inside.sum())//4))   # A small area has few cells of 500 m.
    pick = next((part > least for least in (.6, .4, .2) if (part > least).sum() >= enough), None)
    if pick is None:
        return None
    years = {}
    for phase, answer in zip(PHASES, found):
        for s in answer["subset"]:
            year = int(s["calendar_date"][:4])
            v = np.array(s["data"], float).reshape(rows, cols)[pick]
            v = v[(v > 0) & (v < 32767)]
            if len(v) >= min(10, enough):
                years.setdefault(year, {})[phase] = float(np.median(v))-(date(year, 1, 1)-date(1970, 1, 1)).days+1
    whole = [[y[p] for p in PHASES] for y in years.values() if len(y) == 6]
    return np.median(whole, axis=0), sorted(years), int(pick.sum())


def snow_line(cover, height):
    """The height that best divides bare ground below from snow above, for cells that are 0 to 1 snow."""
    order = np.argsort(height)
    h, c = height[order], cover[order]
    wrong = np.concatenate([[0], np.cumsum(c)])+np.concatenate([np.cumsum((1-c)[::-1])[::-1], [0]])
    k = int(np.argmin(wrong))
    return h[0]-200 if k == 0 else h[-1]+300 if k == len(h) else h[k]


def snow_year(days, cells_white, ground, z, facing):
    """Snow edge on shaded and sunny slopes, twice a month."""
    middle, edges = [], []
    sides = [facing > .3, facing < -.3]
    if min((ground & side).sum() for side in sides) < 80:   # Flat ground has no shaded or sunny side.
        sides = [facing > -2]*2
    for day in range(8, 366, 15):
        apart = np.abs(days-day)
        near = np.minimum(apart, 366-apart) <= 11
        looks = np.isfinite(cells_white[near]).sum(0)
        with np.errstate(invalid="ignore"):
            part = np.nansum(cells_white[near], 0)/looks
        pair = []
        for side in sides:
            use = ground & side & (looks >= 3)
            pair.append(snow_line(part[use], z[use]) if use.sum() >= 40 else np.nan)
        middle.append(day)
        edges.append(pair)
    edges = np.array(edges, float)
    for side in edges.T:   # Cloudy spells get the value between their neighbors.
        known = np.flatnonzero(np.isfinite(side))
        assert len(known) > 12, "Too few clear pictures for a snow line"
        side[:] = np.interp(np.arange(len(side)), np.concatenate([known-len(side), known, known+len(side)]), np.tile(side[known], 3))
    edges = (np.roll(edges, 1, 0)+2*edges+np.roll(edges, -1, 0))/4
    edges[:, 1] = np.maximum(edges[:, 0], edges[:, 1])
    turn = edges[[0, -1]].mean(0)   # The same value on December 31 and January 1.
    rows = [[1, *turn], *([d, *e] for d, e in zip(middle, edges) if d < 366), [366, *turn]]
    return [[int(d), int(round(a, -1)), int(round(b, -1))] for d, a, b in rows]


def dry_year(days, ndvi, ground):
    """Share of dry grass color, from how green open ground looks. Green meadow is near 0.65 and bare or dry ground near 0.2."""
    if ground.sum() < 40:
        return None
    seen = np.isfinite(ndvi[:, ground]).mean(1) > .25
    green = smooth(days[seen], np.nanmedian(ndvi[seen][:, ground], axis=1), 12)
    return [[d, round(float(np.clip(.8-.75*(green[d-1]-.2)/.45, .05, .8)), 2)] for d in [1, *range(31, 360, 30), 366]]


def plain_date(day):
    return (date(2026, 1, 1)+timedelta(days=int(round(day))-1)).strftime("%B %-d")


if __name__ == "__main__":
    table, looks, area, _ = trees.load()
    names = trees.dress(looks, table)
    stays = [k for k in range(7) if k not in map(int, re.findall(r"^ (\d):\[", Path("public/forest.js").read_text(), re.M))]

    # What grows in each cell, how high it is and which way it faces.
    square = lambda a: a.reshape(ROWS, 8, COLS, 8).mean((1, 3))
    layer = lambda n: rasterio.open(trees.MAPS/f"{n}.tif").read(1)[4:-4, 4:-4]
    evt, cover = layer("EVT"), square(layer("CC").clip(0, 100)/100)
    share = np.zeros((7, ROWS, COLS))
    for r in table:
        share += np.array([float(r[g])/100 for g in trees.GROUPS])[:, None, None]*square(evt == int(r["code"]))
    leafy = share.sum(0)-share[stays].sum(0)
    lands = [int(r["VALUE"]) for r in csv.DictReader(open(trees.MAPS/"LF2024_EVT.csv", encoding="utf-8-sig")) if r["EVT_LF"] in ("Herb", "Agriculture")]
    # Bare rock and brush say little about grass, so they count only where there is hardly any grass.
    open_ground = (square(np.isin(evt, lands)) > .6) & (share.sum(0) < .15)
    if open_ground.sum() < 40:
        lands += [int(r["VALUE"]) for r in csv.DictReader(open(trees.MAPS/"LF2024_EVT.csv", encoding="utf-8-sig")) if r["EVT_LF"] in ("Shrub", "Sparse") and not trees.brush(r)]
        open_ground = (square(np.isin(evt, lands)) > .75) & (share.sum(0) < .15)
    z = rasterio.open("work/dem5.tif").read(1).reshape(ROWS, 40, COLS, 40).mean((1, 3))
    south, east = np.gradient(z, CELL)
    steep = np.hypot(south, east)
    facing = np.where(steep > .08, south/np.maximum(steep, 1e-6), 0)   # Falls to the north: 1. Falls to the south: -1.
    found = {}

    # Western larch is scattered among evergreens, so a 500 m cell says little about it.
    clear_sign = leafy if trees.EAST or 5 in stays else leafy-share[5]
    record = leaf_record(clear_sign) if clear_sign.mean() > .01 else None
    if record:
        dates, years, count = record
        found["leaves"] = dates.tolist()
        print(f"Leaves, from {count} cells of 500 m, {years[0]} to {years[-1]}: out by {plain_date(dates[1])}, half gone by {plain_date(dates[4])}, bare by {plain_date(dates[5])}")
    else:
        print("Too few plants here drop their leaves, so the leaf dates are still those of Mill Creek Canyon in Utah. If someone local knows when color is best, put the day in COLOR in starter/area.py and run this again")

    dates = found.get("leaves", trees.MILL_CREEK)
    most = max((g for k, g in enumerate(trees.GROUPS) if k not in stays), key=area.get, default=None)
    if COLOR and most:   # Move the fall dates to the day someone gave. Spring stays as the satellites saw it.
        best = (date(2026, *map(int, COLOR.split("-")))-date(2026, 1, 1)).days+1
        fading, half, bare = (d+best-PEAK[most] for d in trees.MILL_CREEK[3:])
        if bare > 356:   # The year ends with bare trees, so a late fall is a short one.
            part = (PEAK[most]-trees.MILL_CREEK[4])/(trees.MILL_CREEK[5]-trees.MILL_CREEK[4])
            half, bare = (best-part*356)/(1-part), 356
        if best > 349 or not dates[2] < fading < half:
            sys.exit("COLOR in starter/area.py has to be between late summer and December 15, after the leaves are full")
        dates = found["leaves"] = [*dates[:3], fading, half, bare]
        print("Fall colors moved to", plain_date(best), "from COLOR in starter/area.py")
    elif record and BBOX[3] < 32 and dates[4] < 288:
        sys.exit("The leaf record is too early to be true this far south. Ask someone local when color is best, put the day in COLOR in starter/area.py and run this again")

    days, cells = pictures()
    print(len(days), "pictures clear enough to use")
    red, green, nir, swir = (np.where(cells[:, b] > 0, cells[:, b], np.nan).astype("f4") for b in range(4))
    clear = np.isin(cells[:, 4], [4, 5, 6, 7, 11]) & np.isfinite(red+green+nir+swir)
    white = (green-swir)/(green+swir)
    # Snow under evergreens can't be seen from above, so only open ground and leafy woods count.
    ground = share[stays].sum(0)*cover < .3
    # Bare woods read near -0.55 without snow and 0 to 0.3 with it. Open snow reads above 0.4.
    snow = np.where(clear, (white > np.where(cover > .3, -.2, .4)) & (green > 400), np.nan)
    found["snowYear"] = snow_year(days, snow, ground, z, facing)
    found["dryYear"] = dry_year(days, np.where(clear & (white < .1), (nir-red)/(nir+red), np.nan), open_ground)
    if not found["dryYear"]:
        del found["dryYear"]
        print("Too little open ground to see when grass dries, so those dates stay as they were")
    print("Snow edge in meters, shaded and sunny slopes. The ground runs from", round(float(z.min())), "to", round(float(z.max())))
    for d, a, b in found["snowYear"][1:-1:2]:
        print(f"  {plain_date(d):13} {a:5} {b:5}")
    trees.SEASONS.write_text(json.dumps(found))
    trees.dress(looks, table)
    page = Path("public/app.js")
    text = page.read_text().replace("season:false", "season:true")
    snowy = "'Season colors and snow','Typical for the visit date, not a snow report'"
    bare = "'Season colors','Typical for the visit date'"
    here = bare if min(shaded for _, shaded, _ in found["snowYear"]) > z.max()+150 else snowy
    assert text.count(snowy)+text.count(bare) == 1, "The season choice in public/app.js has changed"
    text = text.replace(snowy, here).replace(bare, here)
    if most and area[most] > .5:   # The Fall button opens on the best day of the most common leafy trees.
        best = np.interp(PEAK[most], trees.MILL_CREEK, dates)
        text, n = re.subn(r"Fall:'\d\d-\d\d'", (date(2026, 1, 1)+timedelta(days=round(best)-1)).strftime("Fall:'%m-%d'"), text)
        assert n == 1, "seasonDays in public/app.js has changed"
        print("Most color around", plain_date(best))
    assert "season:true" in text, "public/app.js has changed"
    page.write_text(text)
    print("Seasons are on. Reload the map and try all four seasons. Ask someone local whether the dates look right.")

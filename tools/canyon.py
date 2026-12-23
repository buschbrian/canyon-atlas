"""Prepare a continuous Mill Creek Canyon corridor in atlas coordinates (meters)."""
from pathlib import Path
import argparse
import os
import json
import subprocess

import numpy as np
import rasterio
import shapely as sh

INPUT = Path(".lidar/corridor")
WIDE = os.environ.get("CANYON_WIDE") == "1"
RADIUS = 128 if WIDE else 88
CACHE = INPUT.parent/"wide" if WIDE else INPUT
REFINED = os.environ.get("CANYON_REFINED") == "1"
BUILD = CACHE.parent/("wide-refined" if WIDE else "refined") if REFINED else CACHE
WEB = BUILD/"atlas" if REFINED or WIDE else CACHE.parent/"atlas"
DATA = WEB/"corridor"
WEST, TOP = 431000, 4510000
SIZE = 160
RECENT = "UT_2023SaltLakeCo_C24"
EARLY = "UT_StatewideNCentral_2020_A20"


def route():
    roads = json.loads(subprocess.check_output([
        "node", "-e", """eval(require("fs").readFileSync("public/data.js","utf8")+";console.log(JSON.stringify(D.roads))")"""]))
    road = sh.line_merge(sh.MultiLineString(roads))
    assert road.geom_type == "LineString"
    if road.coords[0][0] > road.coords[-1][0]:
        road = road.reverse()
    assert road.coords[0] == (1739, 5464) and road.coords[-1] == (14330, 6073)
    return road


def centers(road):
    # The last station is the road endpoint, even when length isn't integral.
    dist = np.arange(round(road.length)+1)
    return np.floor(sh.get_coordinates(sh.line_interpolate_point(road, dist))).astype(int)


def domain(dem):
    CACHE.mkdir(parents=True, exist_ok=True)
    road = route()
    stations = centers(road)
    # Union of all view windows plus context for point filters and roof fitting.
    mask = np.zeros((3300, 13500), dtype=bool)
    pad = RADIUS+8
    for x, y in stations:
        i,j = x-1400,y-3200
        mask[j-pad:j+pad+1, i-pad:i+pad+1] = True
    rows, cols = np.nonzero(mask)
    assert rows.min() > 0 and cols.min() > 0 and rows.max() < 3299 and cols.max() < 13499
    # Indexed in atlas coordinates. Zero is outside the acquisition window.
    ground = np.zeros((6500, 14900), dtype=np.int16)
    source = np.zeros_like(ground, dtype=np.uint8)
    for project, year, strip, left, right in [(EARLY,20,43,1400,9000),
                                             (EARLY,20,44,9000,14900),
                                             (RECENT,23,43,1400,9000)]:
        with rasterio.open(dem/f"USGS_1M_12_x{strip}y451_{project}.tif") as src:
            assert src.crs.to_epsg() == 26912 and src.res == (1, 1)
            r, c = src.index(WEST+left+.5, TOP-3200.5)
            assert np.allclose(src.xy(r,c), (WEST+left+.5, TOP-3200.5), atol=.001, rtol=0)
            z = src.read(1, window=((r,r+3300),(c,c+right-left)))
        take = mask[:,left-1400:right-1400] & (z > 1000) & (z < 3400)
        source[3200:,left:right][take] = year
        ground[3200:,left:right][take] = np.rint(10*z[take]).astype(np.int16)
    missing = mask & (source[3200:,1400:] == 0)
    assert not missing.any(), int(missing.sum())
    np.save(CACHE/"ground.npy", ground)
    np.save(CACHE/"source.npy", source)
    print(round(road.length,2), "m,", len(stations), "stations,", int(mask.sum()), "valid DEM cells")
    print("Source tiles:", sorted(required(source)))


def required(source):
    result = set()
    for x in range(1,15):
        for y in range(3,7):
            region = source[y*1000:(y+1)*1000,x*1000:(x+1)*1000]
            result.update(f"{year}-{31+x}{9-y:02d}" for year in np.unique(region) if year)
    return result


def cloud(key, path, supplement=False):
    """Keep field-free centimeter observations and PDAL classes for the build."""
    year, tile = key.split("-")
    col, row = (int(tile[:2])-31)*1000, (9-int(tile[2:]))*1000
    source = np.load(CACHE/"source.npy", mmap_mode="r")
    yy, xx = np.nonzero(source[row:row+1000,col:col+1000] == int(year))
    if not len(xx):
        return
    x0,x1 = WEST+col+int(xx.min()), WEST+col+int(xx.max())+1
    y0,y1 = TOP-row-int(yy.max())-1, TOP-row-int(yy.min())
    summary = json.loads(subprocess.check_output(["pdal","info","--summary",path]))["summary"]
    assert "6341" in str(summary["metadata"]["srs"]) or "NAD83(2011) / UTM zone 12N" in summary["metadata"]["comp_spatialreference"]
    assert summary["bounds"]["minx"] >= WEST+col-.1 and summary["bounds"]["maxy"] <= TOP-row+.1
    classified = "consensus" in path.name
    assert not classified or "MajorityClassification" in summary["dimensions"]
    dims = "X,Y,Z,Classification,NumberOfReturns,ReturnNumber" + (",MajorityClassification" if classified else "")
    if supplement:
        assert key=="23-3404" and not classified and summary["bounds"]["maxx"]>=x1-.1
        x0 = 434500
    elif key=="23-3404":
        assert classified and summary["bounds"]["maxx"]==434500
    tmp = CACHE/(key+("-east" if supplement else "")+".ply")
    job = [str(path), dict(type="filters.crop", bounds=f"([{x0},{x1}],[{y0},{y1}])"),
           dict(type="filters.expression",expression="Withheld == 0 && Classification <= 6 && Classification >= 1"),
           dict(type="writers.ply",filename=str(tmp),storage_mode="little endian",dims=dims)]
    subprocess.run(["pdal","pipeline","--stdin"],input=json.dumps(job),text=True,check=True)
    with tmp.open("rb") as fp:
        header = fp.read(1024).split(b"end_header\n")[0].decode()
    fields = [line.split()[1:] for line in header.splitlines() if line.startswith("property ")]
    assert [f[1] for f in fields] == dims.lower().split(",")
    types = {"float64":"<f8","float32":"<f4","uint8":"u1","uint16":"<u2","int32":"<i4"}
    dtype = np.dtype([(name,types[t]) for t,name in fields])
    src = np.memmap(tmp,mode="r",offset=len(header)+11,dtype=dtype)
    assert len(src) == int(header.split("element vertex ")[1].splitlines()[0])
    ground = np.load(CACHE/"ground.npy",mmap_mode="r")
    output = CACHE/(key+".points")
    count = output.stat().st_size//POINT.itemsize if supplement else 0
    with output.open("ab" if supplement else "wb") as fp:
        for begin in range(0,len(src),1000000):
            p = src[begin:begin+1000000]
            x = np.rint((p["x"]-WEST)*100).astype(int)
            y = np.rint((TOP-p["y"])*100).astype(int)
            z = np.rint(p["z"]*100).astype(int)
            h = z-ground[y//100,x//100].astype(int)*10
            mask = (source[y//100,x//100]==int(year)) & (h>=-200) & (h<=5000)
            if supplement:
                mask &= x>350000
            cls = p["majorityclassification"] if classified else p["classification"]
            records = np.empty(int(mask.sum()), dtype=POINT)
            for name,values in zip(POINT.names,(x,y,z,h,cls,p["numberofreturns"],p["returnnumber"])):
                records[name] = values[mask]
            records.tofile(fp)
            count += len(records)
    assert count
    if key!="23-3404" or supplement:
        (CACHE/(key+".ok")).write_text(str(count))
    print(key, len(src), count, "observations",flush=True)


POINT = np.dtype("i4,i4,i4,i2,u1,u1,u1")
POINT.names = ("x","y","z","h","cls","returns","number")


def sources(recent):
    inputs = {key:(INPUT/(key+".laz"),n) for key,n,_ in json.loads(Path(__file__).with_name("canyon_laz.json").read_text())}
    for tile, size in [(3705,110938722),(4106,146023375),(4503,296133719)]:
        inputs[f"20-{tile}"] = (CACHE.parent/f"12TVL{tile}.laz",size)
    for tile in (3204,3304,3404):
        inputs[f"23-{tile}"] = (recent/f"12TVL{tile}-consensus.laz",None)
    return inputs


def load(key):
    p = np.memmap(CACHE/(key+".points"),dtype=POINT,mode="r")
    assert len(p)==int((CACHE/(key+".ok")).read_text())
    return p


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--dem",type=Path)
    parser.add_argument("--recent",type=Path)
    parser.add_argument("--original",type=Path,help="Full 2023 USGS 12TVL3404 LAZ")
    parser.add_argument("--ready",action="store_true",help="Process only complete LAZ downloads")
    args = parser.parse_args()
    if args.dem:
        domain(args.dem)
    if args.recent:
        inputs = sources(args.recent)
        assert args.original and args.original.stat().st_size == 98708572
        for key in sorted(required(np.load(CACHE/"source.npy",mmap_mode="r"))):
            path,size = inputs[key]
            if args.ready and (not path.exists() or size and path.stat().st_size!=size):
                continue
            assert not size or path.stat().st_size == size
            marker = CACHE/(key+".ok")
            if args.dem or not marker.exists() or (key=="23-3404" and not (CACHE/"east.ok").exists()):
                cloud(key,path)
                if key=="23-3404":
                    cloud(key,args.original,True)
                    (CACHE/"east.ok").write_text(marker.read_text())

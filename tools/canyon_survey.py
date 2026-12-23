"""Measure current LiDAR support and export an area for requesting new surveys."""
import argparse
import json
from pathlib import Path
from collections import Counter

import numpy as np
import rasterio.features
import rasterio.warp
import shapely as sh
from shapely.geometry import mapping, shape

from canyon import CACHE, DATA, WEST, TOP, load, required
from canyon_index import Points

OUT = CACHE.parent / "survey"


def footprint(source):
    mask = source != 0
    affine = rasterio.transform.from_origin(WEST, TOP, 1, 1)
    parts = rasterio.features.shapes(mask.astype("uint8"), mask=mask, transform=affine)
    area = sh.union_all([shape(p) for p, _ in parts])
    assert area.is_valid and area.area == mask.sum()
    return area


def densities(source):
    totals = {}
    for key in sorted(required(source)):
        p = load(key)
        year = int(key[:2])
        counts = totals.setdefault(year, Counter())
        counts["returns"] += len(p)
        counts["first"] += int(np.count_nonzero(p["number"] == 1))
    for year, counts in totals.items():
        counts["area_m2"] = int(np.count_nonzero(source == year))
        for name in ("first", "returns"):
            counts[name+"_m2"] = round(counts[name]/counts["area_m2"], 2)
    return {str(2000+y): dict(counts) for y, counts in totals.items()}


def stops(store, manifest):
    for name, station in manifest["stops"].items():
        x, y = manifest["stations"][station]
        points = store.select(x-87.5, y-87.5, x+88.5, y+88.5)
        first = points["number"] == 1
        yield dict(stop=name, station_m=station, year=2000+int(store.source[y,x]),
                   first_m2=round(int(first.sum())/176**2, 2),
                   returns_m2=round(len(points)/176**2, 2))


def catalogs(area, national_map, project_geometry):
    # Extents are only a discovery screen. Verify dates and clipped points.
    tnm = json.loads(national_map.read_bytes())
    if len(tnm["items"]) != tnm["total"] or not tnm["items"]:
        raise ValueError("Incomplete National Map catalog response")
    products = Counter()
    for item in tnm["items"]:
        b = item["boundingBox"]
        if area.intersects(sh.box(b["minX"], b["minY"], b["maxX"], b["maxY"])):
            products[item["title"].removeprefix("USGS Lidar Point Cloud ").split()[0]] += 1
    tracker = json.loads(project_geometry.read_bytes())
    projects = tracker["task_geom"]["features"]
    if not projects:
        raise ValueError("Empty USGS tracker response")
    matches = [f["properties"]["project_name"] for f in projects
               if area.intersects(sh.make_valid(shape(f["geometry"])))]
    return dict(tile_extents=dict(sorted(products.items())), tracker_projects=sorted(matches))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalogs", nargs=2, type=Path, metavar=("TNM", "TRACKER"),
                        help="screen saved USGS product and tracker JSON responses")
    args = parser.parse_args()
    store = Points()
    src = store.source
    manifest = json.loads((DATA/"route.js").read_text().split("=",1)[1].rstrip(";\n"))
    years = Counter()
    for x, y in manifest["stations"]:
        years[str(2000+int(src[y,x]))] += 1
    report = dict(station_centers=years, retained=densities(src), windows=list(stops(store,manifest)))
    area = footprint(src)
    wgs = shape(rasterio.warp.transform_geom(6341, 4326, mapping(area), precision=8))
    assert wgs.is_valid
    feature = dict(type="Feature", properties=dict(area_m2=int(area.area)), geometry=mapping(wgs))
    OUT.mkdir(exist_ok=True)
    (OUT/"Mill-Creek-Canyon.geojson").write_text(json.dumps(feature)+"\n")
    (OUT/"baseline.json").write_text(json.dumps(report, indent=2)+"\n")
    print(json.dumps(report, indent=2), flush=True)
    if args.catalogs:
        print(json.dumps(catalogs(wgs, *args.catalogs), indent=2))


if __name__ == "__main__":
    main()

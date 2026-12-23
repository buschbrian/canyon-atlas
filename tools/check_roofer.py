"""Test local PDAL and roofer on one synthetic gable, without a city input."""
import json
from pathlib import Path
import subprocess

root = Path(".lidar").resolve()
folder = root/"gable"
folder.mkdir(exist_ok=True)
with (folder/"points.csv").open("w") as f:
    f.write("X,Y,Z,Classification\n")
    for i in range(-60, 61):
        for j in range(-48, 49):
            x, y = i/4, j/4
            roof = abs(x) <= 8 and abs(y) <= 5
            height = 108 - abs(y)*.6 if roof else 100
            f.write(f"{500000+x},{4500000+y},{height},{6 if roof else 2}\n")

def run(*args):
    subprocess.run(args, cwd=folder, check=True)

run("pdal", "translate", "points.csv", "points.laz", "--writers.las.a_srs=EPSG:6341")
ring = [[499992,4499995], [500008,4499995], [500008,4500005], [499992,4500005], [499992,4499995]]
footprint = dict(type="Feature", properties={"name":"gable"}, geometry=dict(type="Polygon",coordinates=[ring]))
(folder/"roof.geojson").write_text(json.dumps(dict(type="FeatureCollection", features=[footprint])))
run("ogr2ogr", "-a_srs", "EPSG:6341", "-overwrite", "roof.gpkg", "roof.geojson")
run(root/"roofer/bin/roofer", "-j", "1", "--lod22", "--bld-class", "6", "--grnd-class", "2",
    "points.laz", "roof.gpkg", "models")

model, = (folder/"models").glob("*.city.jsonl")
meta, feature = map(json.loads, model.read_text().splitlines())
building, = [obj for obj in feature["CityObjects"].values() if obj["type"] == "Building"]
part, = [obj for obj in feature["CityObjects"].values() if obj["type"] == "BuildingPart"]
attributes = building["attributes"]
assert attributes["rf_success"] and attributes["rf_roof_planes"] == 2
assert abs(attributes["rf_h_roof_ridge"]-108) < .02
assert attributes["rf_rmse_lod22"] < .02
solid, = [g for g in part["geometry"] if g["lod"] == "2.2" and g["type"] == "Solid"]
assert sum(s["type"] == "RoofSurface" for s in solid["semantics"]["surfaces"]) == 2
print("LoD 2.2 gable passed with two planes and 108 m ridge.")

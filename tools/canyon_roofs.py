"""Fit local LoD 2.2 candidates and retain only point-supported roof geometry."""
import argparse
import hashlib
from collections import Counter
import json
from pathlib import Path
import subprocess

import numpy as np
import shapely as sh
from shapely.geometry import shape, mapping
from canyon import CACHE, INPUT, RADIUS, WEST, TOP, route
from canyon_index import Points


def vertices(meta, feature):
    return np.array(feature["vertices"])*meta["transform"]["scale"]+meta["transform"]["translate"]


def solids(objects, obj, v):
    faces = []
    for child in obj.get("children", []):
        for geom in objects[child].get("geometry", []):
            if geom["lod"] != "2.2" or geom["type"] != "Solid":
                continue
            sem = geom["semantics"]
            for face, code in zip(geom["boundaries"][0], sem["values"][0], strict=True):
                kind = sem["surfaces"][code]["type"]
                if kind in ("RoofSurface","WallSurface"):
                    faces.append((int(kind == "RoofSurface"), [v[ring] for ring in face]))
    return faces


def city_models(path, corridor):
    d = json.loads(path.read_bytes())
    assert d["metadata"]["referenceSystem"].endswith("/6341")
    v = vertices(d,d)
    for obj in d["CityObjects"].values():
        if obj["type"] != "Building" or not obj.get("children"):
            continue
        for geom in obj["geometry"]:
            if geom["lod"] != "0":
                continue
            for ring,*holes in geom["boundaries"]:
                if v[ring[0],0] < 432450:
                    continue
                poly = sh.Polygon(v[ring,:2],[v[h,:2] for h in holes])
                if poly.is_valid and corridor.intersects(poly):
                    yield poly, obj["attributes"], solids(d["CityObjects"],obj,v)


def outlines(corridor):
    for rings in json.loads((INPUT/"outlines.json").read_text()):
        poly = sh.Polygon(rings[0], rings[1:])
        if poly.is_valid and corridor.intersects(poly):
            yield "county",poly
    for f in json.loads((INPUT/"osm.geojson").read_text())["features"]:
        if f["properties"].get("building") in ("ruins","no","demolished","construction"):
            continue
        for poly in sh.get_parts(shape(f["geometry"])):
            if poly.geom_type == "Polygon" and poly.is_valid and corridor.intersects(poly):
                yield "osm",poly


def bounds(poly, pad=6):
    w,s,e,n = poly.bounds
    return w-WEST-pad, TOP-n-pad, e-WEST+pad, TOP-s+pad


def observations(store, poly):
    p = store.select(*bounds(poly))
    x,y,z = WEST+p["x"]/100, TOP-p["y"]/100, p["z"]/100
    inside = sh.contains_xy(poly,x,y)
    floor = ~inside & (p["cls"]==2) & (np.abs(p["h"]) < 60)
    high = inside & (p["h"]>150) & (p["h"]<3500) & (p["cls"]!=2)
    roof = high & ((p["cls"] == 6) | (p["number"] == p["returns"]))
    xyz = np.column_stack([x,y,z])
    return xyz[floor],xyz[roof]


def fit(folder, candidates, *, detail=False):
    points,features = [],[]
    for i,(poly,ground,roof) in enumerate(candidates):
        features.append(dict(type="Feature",properties={"sample":str(i)},geometry=mapping(poly)))
        for cloud,cls in [(ground,2),(roof,6)]:
            points.append(np.column_stack([cloud,np.full(len(cloud),cls)]))
    features = json.dumps(dict(type="FeatureCollection",features=features))
    unique = np.unique(np.concatenate(points),axis=0)
    digest = hashlib.sha256(features.encode()+unique.tobytes()).hexdigest()[:16]
    folder = folder/digest
    folder.mkdir(exist_ok=True,parents=True)
    (folder/"input.geojson").write_text(features)
    np.savetxt(folder/"points.csv",unique,
               fmt="%.2f,%.2f,%.2f,%d",header="X,Y,Z,Classification",comments="")
    def run(*cmd):
        subprocess.run(cmd,check=True,cwd=folder,stdout=subprocess.DEVNULL)
    run("ogr2ogr","-overwrite","-a_srs","EPSG:6341","input.gpkg","input.geojson")
    filters = (["outlier","expression","--filters.outlier.method=radius",
                "--filters.outlier.radius=0.85","--filters.outlier.min_k=3",
                "--filters.expression.expression=Classification != 7"] if detail else [])
    run("pdal","translate","points.csv","points.laz",*filters,"--writers.las.a_srs=EPSG:6341")
    settings = (["--plane-detect-min-points","16","--plane-detect-epsilon","0.12",
                 "--complexity-factor","0.75","--ceil-point-density","80"] if detail else
                ["--plane-detect-min-points","30"])
    run(Path(".lidar/roofer/bin/roofer").resolve(),"-j","2","--lod22","--no-tiling",
        *settings,"--bld-class","6","--grnd-class","2",
        "points.laz","input.gpkg","models")
    result = {}
    files = list((folder/"models").glob("*.city.jsonl"))
    assert len(files) == 1
    for file in files:
        with file.open() as fp:
            meta = json.loads(next(fp))
            for row in fp:
                feature = json.loads(row)
                objects = feature["CityObjects"]
                for obj in objects.values():
                    if obj["type"] != "Building":
                        continue
                    attrs = obj["attributes"]
                    faces = solids(objects,obj,vertices(meta,feature)) if obj.get("children") else []
                    result[int(attrs["sample"])] = (attrs,faces)
    return result


def residuals(roof, faces):
    x,y,z = roof.T
    residual = np.full(len(roof),np.inf)
    projected = []
    for is_roof,rings in faces:
        if not is_roof:
            continue
        area = sh.Polygon(rings[0][:,:2],[r[:,:2] for r in rings[1:]])
        if not area.is_valid or area.area < .001:
            continue
        projected.append(area)
        origin = rings[0][0]
        xy = rings[0][:,:2]-origin[:2]
        slope,_,rank,_ = np.linalg.lstsq(xy,rings[0][:,2]-origin[2],rcond=None)
        if rank != 2:
            continue
        take = sh.contains_xy(area.buffer(.04),x,y)
        predicted = (roof[take,:2]-origin[:2])@slope + origin[2]
        residual[take] = np.minimum(residual[take],np.abs(predicted-z[take]))
    return residual, projected


def evaluate(poly, roof, attrs, faces):
    rmse = attrs.get("rf_rmse_lod22")
    if not attrs.get("rf_success") or attrs.get("rf_extrusion_mode")!="standard" or not faces:
        return "no-solid"
    if rmse is None or not 0 <= rmse <= .50:
        return "rmse"
    residual,projected = residuals(roof,faces)
    if not projected or sh.union_all(projected).intersection(poly).area < poly.area*.75:
        return "incomplete"
    ok = residual <= .5
    cells = np.floor(roof[ok,:2]).astype(int)
    density = min(len(np.unique(cells,axis=0))/poly.area,1.)
    if ok.sum() < 30 or ok.mean() < .65 or density < .55:
        return "support"
    # Compare on the full sample so a refit cannot win by dropping hard points.
    error = np.sqrt(np.mean(np.minimum(residual,1.)**2))
    return float(.45*ok.mean()+.25*density+.30*(1-error))


def build(path):
    store = Points()
    line = sh.LineString(np.asarray(route().coords)*[1,-1]+[WEST,TOP])
    corridor = line.buffer(RADIUS+40)
    models = []
    results = Counter()
    def submit(origin, poly, roof, attrs, faces):
        score = evaluate(poly,roof,attrs,faces)
        if isinstance(score,str):
            results[(origin,score)] += 1
        else:
            models.append((score,origin,poly,faces,attrs["rf_rmse_lod22"]))

    for poly,attrs,faces in city_models(path,corridor):
        if store.complete(*bounds(poly)):
            _,roof = observations(store,poly)
            submit("city",poly,roof,attrs,faces)

    batches = {}
    for origin,poly in outlines(corridor):
        if poly.area<5 or not store.complete(*bounds(poly)):
            continue
        ground,roof = observations(store,poly)
        if len(ground)<10 or len(roof)<30:
            results[(origin,"sparse")] += 1
            continue
        batches.setdefault((origin,int(poly.centroid.x//1000)),[]).append((poly,ground,roof))
    for (origin,strip),batch in sorted(batches.items()):
        folder = CACHE/"fits"/f"{origin}-{strip}"
        fitted = fit(folder,batch)
        refine = []
        for i,(poly,ground,roof) in enumerate(batch):
            attrs,faces = fitted.get(i,({},[]))
            submit(origin,poly,roof,attrs,faces)
            if not faces or attrs.get("rf_extrusion_mode")!="standard":
                continue
            # A second fit can drop tree and wall hits. Evaluate it against
            # the original observations, including those excluded from the fit.
            residual,_ = residuals(roof,faces)
            inliers = residual<=.32
            if inliers.sum()>=40 and .5<=inliers.mean()<.98:
                refine.append((poly,ground,roof[inliers],roof))
        if refine:
            improved = fit(folder/"refined",[entry[:3] for entry in refine])
            for i,(poly,_,_,original) in enumerate(refine):
                submit(origin,poly,original,*improved.get(i,({},[])))

    accepted = []
    for score,origin,poly,faces,rmse in sorted(models,key=lambda m:-(m[0]+(.035 if m[1]=="city" else 0))):
        if any(poly.intersection(other).area > .10*min(poly.area,other.area) for other,_ in accepted):
            results[(origin,"duplicate")] += 1
            continue
        results[(origin,"accepted")] += 1
        out = [[flag,[((r-[WEST,TOP,0])*[1,-1,1]).round(2).tolist() for r in rings]] for flag,rings in faces]
        accepted.append((poly,dict(source=origin,score=round(score,4),rmse=round(rmse,4),
                                   station=round(line.project(poly.centroid)),faces=out)))
    result = sorted((m for _,m in accepted),key=lambda m:m["station"])
    (CACHE/"roofs.json").write_text(json.dumps(result,separators=(",",":"),allow_nan=False))
    print(sorted(results.items()))
    print(len(result),"accepted by kilometer", sorted(Counter(m["station"]//1000 for m in result).items()))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("city",type=Path)
    build(parser.parse_args().city)

"""Restore the published trail vertices and align profile markers to the same lines."""
from collections import defaultdict
from pathlib import Path
import argparse
import json

import numpy as np
from pyproj import Transformer
import shapely as sh

DATA = Path("public/data.js")


def align(directory, check):
    project = Transformer.from_crs(4326,26912,always_xy=True)
    groups = defaultdict(list)
    for file,field in [("trail","trail_no"),("local",None),("BST","atlas_key")]:
        for f in json.loads((directory/(file+".geojson")).read_text())["features"]:
            key = f["properties"][field] if field else "Lambs"
            line = sh.transform(sh.geometry.shape(f["geometry"]),project.transform,interleaved=False)
            groups[key].extend(sh.get_parts(line))
    text = DATA.read_text()
    assert text.startswith("const D=")
    atlas,end = json.JSONDecoder().raw_decode(text,8)
    totals = [0,0]
    before,after = [],[]
    for key,r in atlas["routes"].items():
        lines = sh.line_merge(sh.MultiLineString(groups[key]))
        pieces = sorted(sh.get_parts(lines),key=lambda g:-g.length)
        for i,(g,profile) in enumerate(zip(pieces,r["profiles"],strict=True)):
            coords = (sh.get_coordinates(g)-[431000,4510000])*[1,-1]
            ends = np.asarray(profile["points"])[[0,-1],:2]
            if np.linalg.norm(ends[0]-coords[-1]) < np.linalg.norm(ends[0]-coords[0]):
                coords = coords[::-1]
            assert np.max(np.abs(ends-coords[[0,-1]]))<=.51 and abs(g.length-profile["length"])<.006
            old = sh.LineString(r["lines"][i])
            exact = sh.LineString(coords)
            # Storage precision is independent of field accuracy.
            new = sh.remove_repeated_points(sh.LineString(coords.round(2)))
            before.append(sh.hausdorff_distance(old,exact))
            after.append(sh.hausdorff_distance(new,exact))
            totals[0]+=len(old.coords)
            totals[1]+=len(new.coords)
            r["lines"][i]=sh.get_coordinates(new).tolist()
            samples = profile["points"]
            xy = sh.get_coordinates(sh.line_interpolate_point(exact,np.linspace(0,1,len(samples)),normalized=True))
            assert np.max(np.abs(xy-np.asarray(samples)[:,:2]))<=.51
            profile["points"]=[[x,y,p[2]] for (x,y),p in zip(xy.round(2).tolist(),samples)]
    assert max(after)<.008 and len(before)==65
    updated = "const D="+json.dumps(atlas,separators=(",",":"),ensure_ascii=False)+text[end:]
    if check:
        assert updated==text, "Trail geometry differs from the GIS sources"
    else:
        DATA.write_text(updated)
    print(len(before),"sections, vertices",totals,"maximum deviation (m)",max(before),max(after))


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path)
    parser.add_argument("--check",action="store_true")
    args=parser.parse_args()
    align(args.directory,args.check)

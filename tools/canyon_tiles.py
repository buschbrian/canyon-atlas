"""Pack lossless centimeter points and inferred links in overlapping processing blocks."""
import argparse
import hashlib
import json
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import shapely as sh

from canyon import BUILD, REFINED, DATA, RADIUS, SIZE, centers, route
from canyon_index import Points
from detail import structure


def blocks(stations):
    # Every one-meter road setting needs the full terrain window.
    result = set()
    for x,y in stations:
        for i in range((x-RADIUS)//SIZE,(x+RADIUS)//SIZE+1):
            for j in range((y-RADIUS)//SIZE,(y+RADIUS)//SIZE+1):
                result.add((int(i*SIZE),int(j*SIZE)))
    return sorted(result)


def footprints(models):
    for item in models:
        roofs = [sh.Polygon([p[:2] for p in face[0]]) for roof,face in item["faces"] if roof]
        top = max(p[2] for roof,face in item["faces"] if roof for ring in face for p in ring)
        planes = []
        if REFINED:
            for flag,rings in item["faces"]:
                if not flag:
                    continue
                ring = np.asarray(rings[0])
                xy = ring[:,:2]-ring[0,:2]
                slope,_,rank,_ = np.linalg.lstsq(xy,ring[:,2]-ring[0,2],rcond=None)
                shape = sh.Polygon(ring[:,:2],[np.asarray(h)[:,:2] for h in rings[1:]])
                if rank==2 and shape.is_valid:
                    planes.append((shape.buffer(.04),ring[0],slope))
        yield sh.union_all([p for p in roofs if p.is_valid]).buffer(.4),top,planes


def classify(p, shapes):
    x,y,h = p["x"],p["y"],p["h"]
    # The three city tiles carry consensus classes. Elsewhere apply the
    # same three-level, multi-return screen used by the five-stop edition.
    city = x <= 350000
    high = (h>=60)&(h<5000)
    candidates = ~city & high & np.isin(p["cls"],[1,3,4,5])
    key = (x//200-x.min()//200)*128+(y//200-y.min()//200)
    multi = np.bincount(key[candidates & (p["returns"]>1)],minlength=128**2)
    bands = np.unique(key[candidates]*64 + h[candidates]//100)
    layers = np.bincount(bands//64,minlength=128**2)
    take = (city & high & (p["cls"]==5)) | (candidates & (multi[key]>=3) & (layers[key]>=3))
    for shape,top,planes in shapes:
        a,b,c,d = shape.bounds
        idx = np.flatnonzero(take & (x>=100*a) & (x<=100*c) & (y>=100*b) & (y<=100*d) &
                             (p["z"]<=(top+.75)*100))
        reject = sh.contains_xy(shape,x[idx]/100,y[idx]/100)
        if planes and len(idx):
            # Keep early echoes clearly above a lower facet under an overhang.
            xy = np.column_stack([x[idx],y[idx]])/100
            level = np.full(len(idx),-np.inf)
            for area,origin,slope in planes:
                hit = sh.contains_xy(area,*xy.T)
                level[hit] = np.maximum(level[hit],(xy[hit]-origin[:2])@slope+origin[2])
            early = p["number"][idx] < p["returns"][idx]
            reject &= ~(early & np.isfinite(level) & (p["z"][idx]/100>level+1.))
        take[idx] &= ~reject
    return p[take]


def process(job):
    x,y,binary,shapes,digest = job
    store = Points()
    stop_x,stop_y = x+SIZE,y+SIZE
    site = BUILD/"trees"/f"{x}-{y}"
    site.mkdir(parents=True,exist_ok=True)
    target = DATA/(site.name+".bin")
    p = store.select(x-8,y-8,stop_x+8,stop_y+8)
    src = store.source[y:stop_y,x:stop_x]
    dem = store.ground[y:stop_y,x:stop_x]
    assert src.shape == dem.shape == (SIZE,SIZE)
    base = int(dem[src>0].min())//10
    # Check for holes in acquisition independently of the tree filter.
    observed = np.zeros((SIZE//10,SIZE//10),bool)
    col,row = (p["x"]-100*x)//1000,(p["y"]-100*y)//1000
    inside = (col>=0)&(row>=0)&(col<SIZE//10)&(row<SIZE//10)
    observed[row[inside],col[inside]] = True
    np.save(site/"observed.npy",observed)
    pts = classify(p,shapes) if len(p) else p
    local = np.column_stack([pts["x"]-(x+80)*100,(y+80)*100-pts["y"],pts["z"]-base*100])
    assert np.all(np.abs(local)<32768)
    keep = (local[:,0]>=-8000)&(local[:,0]<8000)&(local[:,1]<=8000)&(local[:,1]>-8000)
    trees = []
    if keep.sum()>=100 and np.max(pts["h"])>=500:
        idx = np.cumsum(keep)-1
        for edges in structure(local,pts["h"]/100,site,binary,core=keep if REFINED else None):
            part = [(idx[a],idx[b]*2+branch) for a,b,branch in edges if keep[a] and keep[b]]
            if len(part)>=3:
                trees.append(part)
    with target.with_suffix(".part").open("wb") as f:
        np.asarray([keep.sum(),base,len(trees),SIZE],dtype="<i4").tofile(f)
        dem.astype("<i2").tofile(f)
        src.tofile(f)
        local[keep].astype("<i2").tofile(f)
        if keep.sum()%2:
            f.write(b"\0\0")
        for group in trees:
            np.asarray([len(group)],dtype="<u4").tofile(f)
            np.asarray(group,dtype="<u4").tofile(f)
    target.with_suffix(".part").replace(target)
    (site/"stamp").write_text(digest)
    return (site.name,int(keep.sum()),len(trees))


def jobs(binary):
    store = Points()
    models = json.loads((BUILD/"roofs.json").read_text())
    polygons = list(footprints(models))
    DATA.mkdir(parents=True,exist_ok=True)
    version = b""
    if REFINED:
        version = b"".join(p.read_bytes() for p in (Path(__file__),Path(__file__).with_name("detail.py"),binary))
    for x,y in blocks(centers(route())):
        if not store.complete(x-8,y-8,x+SIZE+8,y+SIZE+8):
            continue
        bounds = sh.box(x-8,y-8,x+SIZE+8,y+SIZE+8)
        selected = [entry for entry in polygons if entry[0].intersects(bounds)]
        digest = hashlib.sha256(version+b"".join(sorted(s.wkb+str(top).encode()+b"".join(a.wkb+o.tobytes()+v.tobytes() for a,o,v in planes) for s,top,planes in selected))).hexdigest()
        if x+SIZE+8>=3500 and x-8<=4000:
            digest += "-full3404"
        stamp = BUILD/"trees"/f"{x}-{y}"/"stamp"
        if stamp.exists() and stamp.read_text()==digest and (DATA/f"{x}-{y}.bin").exists():
            continue
        yield x,y,binary,selected,digest


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("separate",type=Path)
    parser.add_argument("--workers",type=int,default=5)
    args=parser.parse_args()
    todo=list(jobs(args.separate))
    print(len(todo),"ready blocks",flush=True)
    with ProcessPoolExecutor(args.workers) as pool:
        for result in pool.map(process,todo):
            print("Packed",*result,flush=True)

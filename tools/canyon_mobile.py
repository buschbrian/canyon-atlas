"""Package a mobile staging build from the verified refined edition."""
from concurrent.futures import ProcessPoolExecutor
import gzip
import hashlib
import json
import os
from pathlib import Path
import shutil
import numpy as np

WIDE = os.environ.get("CANYON_WIDE")=="1"
SOURCE = Path(".lidar")/("wide-refined" if WIDE else "refined")/"atlas"
OUT = Path(".lidar")/("wide-mobile" if WIDE else "mobile")
# Each release of the road files gets a new dated folder, so an older site keeps the files it was built for.
FILES = "https://your-account.blob.core.windows.net/cogs/millcreek-canyon/20261221/"


def reduce_block(path):
    raw = path.read_bytes()
    n,base,count,size = map(int,np.frombuffer(raw,"<i4",4))
    assert size==160
    start = 16+size**2*3
    pts = np.frombuffer(raw,"<i2",n*3,start).reshape(n,3)
    edges = np.frombuffer(raw,"<u4",offset=start+n*6+2*(n%2)).copy()
    groups = np.fromfile(path.with_suffix(".idx"),dtype="<u4")
    offsets,ids = groups[:count+1],groups[count+1:]
    assert offsets[0]==0 and offsets[-1]==len(ids)
    # Retain every traced observation and a systematic sample of the others.
    keep = np.zeros(n,dtype=bool)
    keep[::5] = True
    paths = []
    pos = 0
    for _ in range(count):
        length = int(edges[pos])
        e = edges[pos+1:pos+1+2*length].reshape(length,2)
        keep[e[:,0]] = keep[e[:,1]>>1] = True
        paths.append(e)
        pos += 1+2*length
    assert pos==len(edges)
    remap = keep.cumsum(dtype=np.uint32)-1
    points = pts[keep]
    members = keep[ids]
    prefix = np.zeros(len(ids)+1,dtype="<u4")
    np.cumsum(members,out=prefix[1:])
    new_ids = remap[ids[members]]
    new_offsets = prefix[offsets]
    for i,e in enumerate(paths):
        old = e.copy()
        e[:,0] = remap[old[:,0]]
        e[:,1] = remap[old[:,1]>>1]*2+(old[:,1]&1)
        for a,b in [(old[:,0],e[:,0]),(old[:,1]>>1,e[:,1]>>1)]:
            assert np.array_equal(pts[a],points[b])
            assert np.isin(b,new_ids[new_offsets[i]:new_offsets[i+1]]).all()
    dest = OUT/"corridor"/path.name
    with dest.open("wb") as fp:
        np.asarray([len(points),base,count,size],dtype="<i4").tofile(fp)
        fp.write(raw[16:start])
        points.tofile(fp)
        if len(points)%2:
            fp.write(bytes(2))
        edges.tofile(fp)
    with dest.with_suffix(".idx").open("wb") as fp:
        new_offsets.tofile(fp)
        new_ids.tofile(fp)
    if WIDE:
        for file in (dest,dest.with_suffix(".idx")):
            file.write_bytes(gzip.compress(file.read_bytes(),compresslevel=6,mtime=0))
    return len(points)


def build():
    public = Path("public")
    (OUT/"corridor").mkdir(exist_ok=True,parents=True)
    files = sorted((SOURCE/"corridor").glob("*.bin"))
    assert len(files)==(283 if WIDE else 238)
    allowed = {f.name for f in public.iterdir()}|{"route.js"}
    for f in public.iterdir():
        assert f.is_file() and not f.is_symlink()
        shutil.copyfile(f,OUT/f.name)
    for f in files:
        assert not f.is_symlink() and not f.with_suffix(".idx").is_symlink()
        allowed.update(["corridor/"+f.name,"corridor/"+f.stem+".idx"])
    with ProcessPoolExecutor(4) as pool:
        total = sum(pool.map(reduce_block,files))
    route = (SOURCE/"corridor/route.js").read_text()
    info = json.loads(route.split("=",1)[1].rstrip(";\n"))
    assert info["groupIndex"] and len(info["stations"])==14829 and len(info["models"])>=125
    info.update(mobileSample=True,compressed=WIDE)
    if WIDE:
        info["files"] = FILES
    route = "window.canyonInfo="+json.dumps(info,separators=(",",":"),allow_nan=False)+";\n"
    (OUT/"route.js").write_text(route)
    if WIDE:
        # The site ships the route. The road files themselves are uploaded to City storage.
        (public/"route.js").write_text(route)
        road = {f.name:[f.stat().st_size,hashlib.sha256(f.read_bytes()).hexdigest()]
                for f in sorted((OUT/"corridor").iterdir())}
        Path("tools/road.json").write_text(json.dumps({"files":FILES,"road":road},indent=0)+"\n")
    entries = list(OUT.rglob("*"))
    assert not any(f.is_symlink() for f in entries)
    assert {str(f.relative_to(OUT)) for f in entries if f.is_file()}==allowed
    size = sum(f.stat().st_size for f in entries if f.is_file())
    print(total,"measured points,",len(allowed),"files,",size,"bytes")
    assert size<240000000


if __name__=="__main__":
    build()

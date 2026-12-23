"""Check the complete dense edition, including windows between the named stops."""
from pathlib import Path
from collections import Counter
import json
import os
import numpy as np

ROOT = Path(".lidar")
WIDE = os.environ.get("CANYON_WIDE")=="1"
R = 128 if WIDE else 88
SOURCE = ROOT/("wide" if WIDE else "corridor")
REFINED = os.environ.get("CANYON_REFINED")=="1"
BUILD = ROOT/("wide-refined" if WIDE else "refined") if REFINED else SOURCE
DATA = (BUILD if REFINED or WIDE else ROOT)/"atlas/corridor"


def totals(grid, stations):
    # Summed-area table for every road window at once.
    grid = np.pad(grid[3200:6500,1400:14900], ((1,0),(1,0)))
    for axis in [0,1]:
        np.cumsum(grid, axis=axis, out=grid)
    x,y = (stations-[1400,3200]).T
    return grid[y+R+1,x+R+1]-grid[y-R,x+R+1]-grid[y+R+1,x-R]+grid[y-R,x-R]


def audit():
    manifest = json.loads((DATA/"route.js").read_text().split("=",1)[1].rstrip(";\n"))
    positions = np.asarray(manifest["stations"])
    size = manifest["size"]
    assert manifest.get("radius",88)==R
    assert size==160 and len(positions)==14829
    assert positions[0].tolist()==[1739,5464] and positions[-1].tolist()==[14330,6073]
    assert np.max(abs(np.diff(positions,axis=0)))<=1
    ground = np.load(SOURCE/"ground.npy",mmap_mode="r")
    year = np.load(SOURCE/"source.npy",mmap_mode="r")
    reach = np.zeros(ground.shape,dtype=bool)
    for x,y in positions:
        reach[y-R:y+R+1,x-R:x+R+1] = True
    assert np.all(np.isin(year[reach],[20,23]))
    assert ground[reach].min()>10000 and ground[reach].max()<34000
    covered = np.zeros_like(reach)
    observed = np.zeros((650,1490),bool)
    density = np.zeros_like(ground,dtype=np.int32)
    path_visible = np.zeros(len(positions),dtype=bool)
    npts = ngroups = segments = disconnected = long_links = 0
    roots = []
    px,py=positions.T*100
    for file in sorted(DATA.glob("*.bin")):
        x,y = map(int,file.stem.split("-"))
        window = np.s_[y:y+size,x:x+size]
        assert not covered[window].any()
        covered[window] = True
        raw = file.read_bytes()
        n,base,groups,edge = map(int,np.frombuffer(raw,"<i4",4))
        assert size==edge and n>=0 and groups>=0
        cells=size**2
        assert raw[16:16+2*cells]==ground[window].astype("<i2").tobytes()
        assert raw[16+2*cells:16+3*cells]==year[window].tobytes()
        obs = np.load(BUILD/"trees"/file.stem/"observed.npy")
        observed[y//10:y//10+16,x//10:x//10+16]=obs
        p=np.frombuffer(raw,"<i2",n*3,16+3*cells).reshape(-1,3).astype(int)
        col = x+80+p[:,0]//100
        row = y+80+(-p[:,1])//100
        assert ((x<=col)&(col<x+size)&(y<=row)&(row<y+size)).all()
        height = base*100+p[:,2]-10*ground[row,col].astype(int)
        assert np.all((height>=60)&(height<5000))
        np.add.at(density,(row,col),1)
        indices = np.frombuffer(raw,"<u4",offset=16+3*cells+n*6+2*(n%2))
        offset = 0
        for _ in range(groups):
            count = int(indices[offset])
            assert 3<=count<=n
            paths=indices[offset+1:offset+1+2*count].reshape(count,2)
            a,b=paths[:,0],paths[:,1]>>1
            assert max(a.max(),b.max())<n
            linked = {int(a[0])}
            for parent,child in zip(a,b):
                if int(parent) not in linked:
                    disconnected += 1
                linked.add(int(child))
            roots.append(int(height[a[0]]))
            if REFINED:
                assert paths[0,1]%2==0 and len(linked)==count+1
                assert height[a[0]]<=250 and p[b,2].max()-p[a[0],2]>=350
            dz=p[b]-p[a]
            long_links += int((np.sum(dz**2,axis=1)>120**2).sum())
            assert (dz[:,2]>=25).all() and (np.sum(dz**2,axis=1)<=140**2).all()
            # Verify that an entire three-edge subset fits, not just isolated endpoints.
            if not path_visible.all():
                endpoints=p[np.concatenate([a[:3],b[:3]]),:2]*[1,-1]+[(x+80)*100,(y+80)*100]
                left,top=endpoints.max(axis=0)-100*R-50
                right,bottom=endpoints.min(axis=0)+100*R-50
                path_visible |= (px>=left)&(px<=right)&(py>=top)&(py<=bottom)
            offset+=1+count*2
            segments+=count
        assert len(indices)==offset
        npts+=n
        ngroups+=groups
    assert covered[reach].all()
    counts=totals(density,positions)
    assert counts.min()>0
    ten = reach.reshape(650,10,1490,10).all(axis=(1,3))
    holes = ten & ~observed
    islands = []
    while holes.any():
        row,col=np.argwhere(holes)[0]
        stack=[(row,col)]
        cells=[]
        while stack:
            i,j=stack.pop()
            if not holes[i,j]:
                continue
            holes[i,j]=False
            cells.append((i,j))
            stack.extend([(i-1,j),(i+1,j),(i,j-1),(i,j+1)])
        islands.append((len(cells),int(col)*10,int(row)*10))
    models = manifest["models"]
    for m in models:
        a,b,c,d=m["bounds"]
        x,y=positions[m["station"]]+.5
        assert a>=x-R and c<=x+R and b>=y-R and d<=y+R
        assert 0<=m["rmse"]<=.50 and any(k for k,_ in m["faces"])
        for _,rings in m["faces"]:
            for ring in rings:
                assert len(ring)>=3 and np.isfinite(ring).all()
    assert path_visible.all()
    if REFINED:
        assert disconnected==0
        ref = json.loads(((ROOT/"refined" if WIDE else SOURCE)/"check.json").read_text())
        assert len(models)>=ref["buildings"]
        if WIDE:
            old = np.zeros_like(reach)
            for x,y in positions:
                old[y-88:y+89,x-88:x+89]=True
            original = old.reshape(650,10,1490,10).all(axis=(1,3))
            assert (original & ~observed).sum()<=ref["missing_10m_cells"]
            assert (2*R)**2>=2*176**2
            assert old.sum()==ref["area_m2"] and reach[old].all()
            assert reach.sum()==4690655
        else:
            assert sum(t[0] for t in islands)<=ref["missing_10m_cells"]
        report = json.loads((BUILD/"comparison.json").read_text())
        assert report["counts"]["replaced"]>0
        for m in report["changes"]:
            if "original" in m:
                assert m["error"]+.005<m["original"] and m["check"]<m["baseline"]
    summary=dict(disconnected=disconnected,links_over_120cm=long_links,
                 median_base_cm=float(np.median(roots)),length_m=14827.59,stations=len(positions),blocks=len(list(DATA.glob("*.bin"))),
                 area_m2=int(reach.sum()),points=npts,groups=ngroups,segments=segments,
                 min_window_points=int(counts.min()),
                 without_links=int((~path_visible).sum()),missing_10m_cells=sum(i[0] for i in islands),
                 largest_holes=sorted(islands,reverse=True)[:10],buildings=len(models),
                 sources=dict(Counter(m["source"] for m in models)),
                 roofs=sum(k for m in models for k,_ in m["faces"]))
    print(json.dumps(summary,indent=2))
    (BUILD/"check.json").write_text(json.dumps(summary,indent=2))


if __name__=="__main__":
    audit()

"""Index real returns by the CFTree cluster of their 32 cm sample voxel."""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from canyon import BUILD, DATA, REFINED, SIZE, centers, route


def voxel(xyz):
    return np.floor((xyz+[88,88,0])/.32).astype(np.int64) @ [1024**2,1024,1]


def group_index(block):
    raw = block.read_bytes()
    n,base,count,size = map(int,np.frombuffer(raw,"<i4",4))
    assert size==SIZE
    offsets = np.zeros(count+1,dtype="<u4")
    indices = np.empty(0,dtype="<u4")
    if count:
        ground = np.frombuffer(raw,"<i2",size*size,16).reshape(size,size)
        start = 16+3*size**2
        points = np.frombuffer(raw,"<i2",3*n,start).reshape(n,3).astype(int)
        x,y,z = points.T
        h = base*100+z-10*ground[80+(-y)//100,80+x//100].astype(int)
        keys = voxel(np.column_stack([x,y,h])/100)
        groups = np.loadtxt(BUILD/"trees"/block.stem/"groups.xyz",ndmin=2)
        labels = groups[:,0].astype(int)
        codes = voxel(groups[:,1:])
        order = np.argsort(codes)
        assert np.all(np.diff(codes[order])>0)
        pos = order[np.searchsorted(codes[order],keys).clip(max=len(codes)-1)]
        ids = np.where(codes[pos]==keys,labels[pos],-1)
        links = np.frombuffer(raw,"<u4",offset=start+6*n+2*(n%2))
        mapped = np.full(labels.max()+2,count,dtype=int)
        k = 0
        for group in range(count):
            length = int(links[k])
            edges = links[k+1:k+1+length*2].reshape(-1,2)
            label = ids[edges[0,0]]
            assert label>=0 and mapped[label]==count
            assert np.all(ids[edges[:,0]]==label) and np.all(ids[edges[:,1]>>1]==label)
            mapped[label] = group
            k+=1+2*length
        assert k==len(links)
        membership = mapped[ids]
        sizes = np.bincount(membership,minlength=count+1)[:count]
        offsets[1:] = np.cumsum(sizes)
        indices = np.argsort(membership,kind="stable")[:offsets[-1]].astype("<u4")
        assert np.all(sizes>=4)
    target = block.with_suffix(".idx")
    with target.with_suffix(".partial").open("wb") as fp:
        offsets.tofile(fp)
        indices.tofile(fp)
    target.with_suffix(".partial").replace(target)
    return count,len(indices)


if __name__=="__main__":
    assert REFINED
    blocks = sorted(DATA.glob("*.bin"))
    from canyon_tiles import blocks as required_blocks
    assert {p.stem for p in blocks}=={f"{x}-{y}" for x,y in required_blocks(centers(route()))}
    with ProcessPoolExecutor(5) as pool:
        counts = list(pool.map(group_index,blocks))
    print("Traces and assigned returns",np.sum(counts,axis=0))

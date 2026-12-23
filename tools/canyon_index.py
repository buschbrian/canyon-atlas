"""Spatially index the private point observations for roof and tree processing."""
from pathlib import Path
import numpy as np
from canyon import CACHE, POINT, SIZE, load, required

INDEX = CACHE/"index"


def index(key):
    folder = INDEX/key
    folder.mkdir(parents=True, exist_ok=True)
    src = load(key)
    cell = src['x']//(SIZE*100)*100 + src['y']//(SIZE*100)
    order = np.argsort(cell,kind='stable')
    ids, counts = np.unique(cell,return_counts=True)
    offset = 0
    for i, count in zip(ids,counts):
        src[order[offset:offset+count]].tofile(folder/f"{i}.dat")
        offset += count
    assert offset == len(src)
    (folder/"ready").write_text(str(offset))


def regions(x0,y0,x1,y1):
    return [c*100+r for c in range(int(x0//SIZE),int(x1//SIZE)+1)
                    for r in range(int(y0//SIZE),int(y1//SIZE)+1)]


class Points:
    def __init__(self):
        self.source = np.load(CACHE/"source.npy",mmap_mode="r")
        self.ground = np.load(CACHE/"ground.npy",mmap_mode="r")
        self.parts = {}
        self.ready = set()
        for folder in sorted(INDEX.glob("*")):
            if (folder/"ready").exists():
                self.ready.add(folder.name)
                for file in sorted(folder.glob("*.dat")):
                    self.parts.setdefault(int(file.stem),[]).append(file)

    def complete(self,x0,y0,x1,y1):
        for i in range(int(x0//1000),int(x1//1000)+1):
            for j in range(int(y0//1000),int(y1//1000)+1):
                years = self.source[max(int(y0),1000*j):min(int(y1)+1,1000*(j+1)),
                                    max(int(x0),1000*i):min(int(x1)+1,1000*(i+1))]
                for year in np.unique(years):
                    if year and f"{year}-{31+i}{9-j:02d}" not in self.ready:
                        return False
        return True

    def select(self,x0,y0,x1,y1):
        chunks = []
        for key in regions(x0,y0,x1,y1):
            for file in self.parts.get(key,[]):
                p = np.memmap(file,dtype=POINT,mode="r")
                mask = ((p['x'] >= x0*100) & (p['x'] < x1*100) &
                        (p['y'] >= y0*100) & (p['y'] < y1*100))
                chunks.append(p[mask])
        return np.concatenate(chunks) if chunks else np.empty(0,dtype=POINT)


if __name__ == "__main__":
    for key in sorted(required(np.load(CACHE/"source.npy",mmap_mode="r"))):
        marker = CACHE/(key+".ok")
        ready = INDEX/key/"ready"
        if marker.exists() and (not ready.exists() or ready.stat().st_mtime < marker.stat().st_mtime):
            index(key)
            print("Indexed",key,flush=True)

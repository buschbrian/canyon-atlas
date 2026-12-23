"""Assemble a static preview without copying private inputs or changing staging."""
from pathlib import Path
import json
import shutil
import numpy as np
from shapely import Point

from canyon import BUILD, REFINED, WEB, DATA, RADIUS, SIZE, centers, route
from canyon_tiles import blocks


def manifest():
    road = route()
    stations = centers(road)
    anchors = {"wasatch":0, "booth":round(road.project(Point(2894,5411))),
               "church":round(road.project(Point(6262,4560))),
               "elbow":round(road.project(Point(10719,3564))),
               "water":len(stations)-1}
    models = []
    for model in json.loads((BUILD/"roofs.json").read_text()):
        xy = np.array([p[:2] for _,rings in model["faces"] for ring in rings for p in ring])
        lo,hi = xy.min(axis=0),xy.max(axis=0)
        indices = np.flatnonzero(((stations+.5>=hi-RADIUS)&(stations+.5<=lo+RADIUS)).all(axis=1))
        if not len(indices):
            continue
        model["station"] = int(indices[np.argmin(abs(indices-model["station"]))])
        model["bounds"] = [*lo,*hi]
        models.append(model)
    return dict(radius=RADIUS,refined=REFINED,size=SIZE, stations=stations.tolist(), stops=anchors,models=models)


def export():
    info = manifest()
    needed = {f"{x}-{y}.bin" for x,y in blocks(np.asarray(info["stations"]))}
    assert needed == {p.name for p in DATA.glob("*.bin")}, "Incomplete corridor"
    if REFINED:
        needed.update({Path(name).stem+".idx" for name in needed})
        assert all((DATA/name).is_file() for name in needed), "Run canyon_groups.py after packing"
        info["groupIndex"] = True
    assert all(not p.is_symlink() and p.name in needed|{"route.js"} for p in DATA.iterdir())
    for src in Path("public").iterdir():
        assert src.is_file() and not src.is_symlink()
        if src.name != "index.html":
            shutil.copyfile(src,WEB/src.name)
    (DATA/"route.js").write_text("window.canyonInfo="+json.dumps(info,separators=(",",":"),allow_nan=False)+";\n")
    index = Path("public/index.html").read_text()
    tag = '<script defer src="route.js"></script>'
    assert tag in index
    (WEB/"index.html").write_text(index.replace(tag,'<script defer src="corridor/route.js"></script>'))
    print(len(list(DATA.glob("*.bin"))),"blocks and",len(info["models"]),"accessible models")


if __name__ == "__main__":
    export()

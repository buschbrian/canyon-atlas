"""Compare LoD 2.2 candidates on the same footprint, with a spatial holdout."""
from collections import Counter, defaultdict
import json
import numpy as np
import shapely as sh

from canyon import BUILD, CACHE, RADIUS, REFINED, WEST, TOP, centers, route
from canyon_index import Points
from canyon_roofs import evaluate, fit, observations, outlines, residuals


def world(model):
    return [(flag,[np.asarray(r)*[1,-1,1]+[WEST,TOP,0] for r in rings])
            for flag,rings in model["faces"]]


def footprint(faces):
    return sh.union_all([sh.Polygon(r[0][:,:2],[a[:,:2] for a in r[1:]])
                         for flag,r in faces if flag])


def overlap(poly, existing):
    return any(poly.intersection(p).area > .1*min(poly.area,p.area) for p in existing)


def stats(points, faces):
    d,_ = residuals(points,faces)
    return np.sqrt(np.mean(np.minimum(d,1.)**2)), int((d<=.5).sum())


def visible(model, stations):
    xy = np.array([p[:2] for _,rings in model["faces"] for r in rings for p in r])
    return ((stations+.5>=xy.max(axis=0)-RADIUS)&(stations+.5<=xy.min(axis=0)+RADIUS)).all(axis=1).any()


def refit():
    assert REFINED, "Use CANYON_REFINED=1 to preserve the original atlas"
    store = Points()
    road = route()
    stations = centers(road)
    line = sh.LineString(np.array(road.coords)*[1,-1]+[WEST,TOP])
    models = json.loads((CACHE/"roofs.json").read_text())
    existing = [footprint(world(m)) for m in models]
    jobs = defaultdict(list)
    def queue(poly, source, index):
        if poly.geom_type!="Polygon" or not poly.is_valid or poly.area<5:
            return
        ground, roof = observations(store,poly)
        # Entire half-meter cells stay together, including repeated passes.
        a,b = np.floor(roof[:,:2]*2).astype(np.int64).T
        test = (a+3*b)%5==0
        if len(ground)>=10 and test.sum()>=12 and (~test).sum()>=40:
            jobs[(source,int(poly.centroid.x//2000))].append((poly,ground,roof,test,index))

    for i,(poly,m) in enumerate(zip(existing,models)):
        queue(poly,m["source"],i)
    for source,poly in outlines(line.buffer(RADIUS+40)):
        if not overlap(poly,existing):
            queue(poly,source,None)

    # A second fit screens likely foliage and facade hits against the
    # previous planes. Neither proposal gets the withheld cells as input.
    changes = []
    counts = Counter()
    for (source,strip),batch in sorted(jobs.items()):
        folder = BUILD/"fits"/f"{source}-{strip}"
        fitted = fit(folder,[(p,g,r[~t]) for p,g,r,t,_ in batch],detail=True)
        clean, keys = [], []
        for i,(poly,ground,roof,test,index) in enumerate(batch):
            if index is None:
                continue
            d,_ = residuals(roof,world(models[index]))
            keep = ~test & (d<=.45)
            if keep.sum()>=40 and keep.sum()<(~test).sum():
                clean.append((poly,ground,roof[keep]))
                keys.append(i)
        second = {}
        if clean:
            fits = fit(folder/"screened",clean,detail=True)
            second = {k:fits.get(j) for j,k in enumerate(keys)}
        print(source,strip,len(batch),"candidates",flush=True)
        for i,(poly,ground,roof,test,index) in enumerate(batch):
            counts["tried"] += 1
            proposals = [fitted.get(i),second.get(i)]
            for proposal in proposals:
                if not proposal:
                    continue
                attrs,faces = proposal
                if not faces:
                    continue
                local = [[k,[((r-[WEST,TOP,0])*[1,-1,1]).round(2).tolist() for r in rings]]
                         for k,rings in faces]
                faces = world(dict(faces=local))
                score = evaluate(poly,roof,attrs,faces)
                if isinstance(score,str):
                    continue
                if any((residuals(roof,[face])[0]<=.30).sum()<8 for face in faces if face[0]):
                    continue
                rmse = attrs["rf_rmse_lod22"]
                model = dict(source=source,station=round(line.project(poly.centroid)),
                             rmse=round(rmse,4),score=round(score,4),faces=local)
                if not visible(model,stations):
                    continue
                error,support = stats(roof,faces)
                check,good = stats(roof[test],faces)
                record = dict(station=model["station"],error=error,check=check,n=len(roof),held=int(test.sum()))
                if index is None:
                    if overlap(poly,existing) or good/test.sum()<.75 or score<.80 or rmse>.30:
                        continue
                    models.append(model)
                    existing.append(poly)
                    counts["added"] += 1
                else:
                    old = models[index]
                    if not visible(old,stations):
                        continue
                    before = world(old)
                    original,hits = stats(roof,before)
                    baseline,passed = stats(roof[test],before)
                    if (error+.005>=original or check>=baseline or support<hits or good<passed
                            or rmse>old["rmse"]+.025 or score+.0001<old["score"]):
                        continue
                    record.update(original=original,baseline=baseline)
                    models[index] = model
                    counts["replaced"] += 1
                changes.append(record)
                break
    (BUILD/"roofs.json").write_text(json.dumps(sorted(models,key=lambda m:m["station"]),allow_nan=False))
    report = dict(counts=counts,changes=changes)
    (BUILD/"comparison.json").write_text(json.dumps(report,indent=2,allow_nan=False))
    print(counts)


if __name__=="__main__":
    refit()

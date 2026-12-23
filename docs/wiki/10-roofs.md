# 10. Roofs

**Optional.** Roof models for buildings beside the road. They are part of the [LiDAR road ride](09-lidar-road-ride.md) and appear only there.

## What you need

1. **Building outlines.** Millcreek combined City models, County footprints and OpenStreetMap buildings.
2. **LiDAR points on the roofs.** Buildings hidden by trees often get no model.
3. **roofer**, set up on page 9.

The models are "LoD 2.2", which means the main roof planes with straight walls. They show no windows, chimneys or colors.

## Protect people's privacy

Building layers often carry owner names, addresses or parcel numbers. **Ask the service for shapes only.** Millcreek requests the object ID and geometry, keeps the geometry and throws the rest away.

This pattern gets outlines from an ArcGIS service, first the IDs and then the shapes 150 at a time. Replace the link and the box:

```python
import json, urllib.parse, urllib.request

URL = "https://example.gov/arcgis/rest/services/Buildings/MapServer/0/query"
BOX = "432550,4503700,445550,4506800"   # west,south,east,north in EPSG 6341

def ask(**p):
    data = urllib.parse.urlencode({"f": "json", **p}).encode()
    answer = json.load(urllib.request.urlopen(URL, data, timeout=60))
    assert "error" not in answer, answer
    return answer

ids = ask(geometry=BOX, geometryType="esriGeometryEnvelope", inSR=6341,
          spatialRel="esriSpatialRelIntersects", returnIdsOnly="true", where="1=1")["objectIds"] or []
rings = []
for i in range(0, len(ids), 150):
    page = ask(objectIds=",".join(map(str, ids[i:i+150])), outFields="OBJECTID",
               outSR=6341, geometryPrecision=3)
    rings += [f["geometry"]["rings"] for f in page["features"] if f.get("geometry")]
with open(".lidar/corridor/outlines.json", "w") as fp:
    json.dump(rings, fp)
print(len(ids), "buildings found,", len(rings), "outlines saved")
```

**Not verified:** this follows the steps in the [LiDAR build notes](../lidar-build-notes.md). We did not run this version against a service.

Many cabins stand on land that is leased or private. Ask the land manager whether detailed models of them are acceptable before you publish.

## How a roof is accepted

Several outlines can describe one building. The tool fits each and keeps the best one that passes every test:

| Test | Limit |
|---|---|
| roofer reports success with a normal shape | Required |
| Average height error | 0.50 m or less |
| Roof covers the outline | At least 75 percent |
| Points that support the roof | At least 30 |
| Points within 0.5 m of the roof | At least 65 percent |
| Share of square meters with a supporting point | At least 55 percent |

A building that fails gets **no model**. A gap is better than a wrong roof. The refined step then tries again with finer settings, and keeps the new roof only if it fits better on points it did not use.

The published edition has 175 models: 104 from City models, 35 from County footprints and 36 from OpenStreetMap. The refined step tried 260 buildings and replaced 16.

## If you have no city roof models

`tools/canyon_roofs.py` asks for a CityJSON file of existing models. Most places don't have one. Change `build()` so it skips `city_models()` and uses only outlines. **Not verified:** we did not test that change.

## Check the result

- Turn off tree points in the viewer and look at every model.
- Compare ten or more with aerial photos.
- Look for roofs that float, sink or belong to a removed building.
- Credit the outline source and the survey year. OpenStreetMap outlines bring [ODbL terms](19-licenses.md).

Next: [Live feeds](11-live-feeds.md)

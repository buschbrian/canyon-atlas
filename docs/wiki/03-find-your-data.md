# 3. Find your data

**Required.** Confirm that the data exists before you download anything large. Elevation decides whether the project can go ahead.

Set your bounding box once. The commands below use it. It is west, south, east, north in degrees, from the end of [page 2](02-choose-your-area.md). This one is the Colorado Springs test area.

```sh
BBOX=-105.0576,38.7586,-104.8271,38.8488
```

## What you need

| Data | Used for | Needed? | Where Millcreek got it |
|---|---|---|---|
| One-meter elevation | Terrain, profiles, slope | Required | USGS 3D Elevation Program |
| Trail lines with an ID and a name | Trails and profiles | Required | Forest Service, plus one state and one shoreline trail source |
| The main road, as one line | Map, route planner, LiDAR ride | Required | Utah roads |
| Parking and trailhead points | Places | Required | County, Forest Service and hand-checked points |
| Lakes and streams | Map | Advised if you have a lake | A regional planning map |
| OpenStreetMap paths | Checking trail lines | Strongly advised | Geofabrik extract |
| LANDFIRE vegetation | Trees | Optional | LANDFIRE 2024 |
| LiDAR point clouds | Measured trees, LiDAR ride | Optional | USGS, 2020 and 2023 surveys |
| Building outlines | Roofs | Optional | County, City and OpenStreetMap |

## Elevation (required)

List the one-meter tiles in your window:

```sh
curl -sG 'https://tnmaccess.nationalmap.gov/api/v1/products' \
  --data-urlencode 'datasets=Digital Elevation Model (DEM) 1 meter' \
  -d "bbox=$BBOX" -d max=100 -o tiles.json
python3 -c 'import json
for i in json.load(open("tiles.json"))["items"]: print(i["publicationDate"], i["downloadURL"])'
```

If the second command fails with `KeyError`, the service returned an error. Wait a minute and run both again. That happened once in our tests.

Look at the file names. `USGS_1M_12_x43y451_UT_StatewideNCentral_2020_A20.tif` means UTM zone 12, the 10 km square whose **northwest** corner is 430000 E, 4510000 N, from the project `UT_StatewideNCentral_2020_A20`.

You need tiles for each 10 km square your window touches: `x` = easting ÷ 10,000 rounded down, and `y` = `TOP` ÷ 10,000. Write down the project names. When several projects cover the same square, note which one flew most recently.

**A listed tile can be mostly empty.** Near Huntsville, Utah, the newest survey had tiles for the whole window and data for half of it. [Page 5](05-terrain.md) checks this. If ground is missing there, search again with `datasets=Original Product Resolution (OPR) Digital Elevation Model (DEM)`. Those tiles are the same bare-earth surface as each survey delivered it, in smaller squares. Run `gdalinfo` on one tile first and check that its heights are in meters. Some older surveys may use feet, and `gdalwarp` will not warn you.

**No one-meter tiles?** Try the OPR search first. If it finds nothing, stop here, or ask your state GIS office. This guide does not cover coarser elevation.

## Trails (required)

Ask the agency that manages the trails first. Its data shows which trails are official. Good places to look:

- The Forest Service trail layer, for national forests
- Your state GIS clearinghouse
- The Bureau of Land Management or National Park Service
- Your county or city parks department

This downloads Forest Service trails for your window:

```sh
mkdir -p work
curl -sG 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublish_01/MapServer/0/query' \
  -d "geometry=$BBOX" -d geometryType=esriGeometryEnvelope -d inSR=4326 \
  -d spatialRel=esriSpatialRelIntersects -d outFields=trail_no,trail_name \
  -d outSR=4326 -d f=geojson -o work/trails.geojson
```

For another source, export GeoJSON in longitude and latitude (EPSG 4326) as `work/trails.geojson`. To combine sources, use **Merge Vector Layers** in QGIS. Then check three things:

- **Every feature has an ID and a name.** Lines without an ID are joined into one trail called "None".
- **IDs have no spaces.** Lines with the same ID become one trail.
- **IDs do not start with `SNO` or `1900G`.** The Millcreek page treats those as ski routes and the Great Western Trail.

## Road (required)

You need the main canyon road as one continuous line. This gets it from OpenStreetMap. The `ogr2ogr` command comes with GDAL. Change the road name:

```sh
IFS=, read W S E N <<< "$BBOX"
curl -sSf -A atlas-builder https://overpass-api.de/api/interpreter -o work/road.osm --data-urlencode \
  "data=[out:xml][timeout:30];way[highway][name=\"North Cheyenne Canyon Road\"]($S,$W,$N,$E);(._;>;);out body;"
ogr2ogr -f GeoJSON work/roads.geojson work/road.osm lines
```

This is a shared public service and it is often busy. If you see `returned error: 429` or `504`, or `ogr2ogr` cannot open the file, wait a minute and run the block again. Leave a minute between this download and the next one.

Open `roads.geojson` in QGIS. **Delete entrance loops, roundabouts, side spurs and the second half of any divided section** until one line runs from bottom to top. A road agency's centerline is often cleaner.

## Lakes and streams (advised)

Without this step a reservoir looks like flat, dry land. This gets named water from the USGS National Hydrography Dataset:

```sh
NHD=https://hydro.nationalmap.gov/arcgis/rest/services/nhd/MapServer
for LAYER in 12:lakes 6:streams; do
  curl -sG "$NHD/${LAYER%:*}/query" -d "geometry=$BBOX" -d geometryType=esriGeometryEnvelope \
    -d inSR=4326 --data-urlencode 'where=gnis_name IS NOT NULL' -d outFields=gnis_name \
    -d outSR=4326 -d f=geojson -o work/${LAYER#*:}.geojson
done
```

The outlines show a full lake. Water levels change.

## OpenStreetMap paths (strongly advised)

The atlas compares each trail with OpenStreetMap and warns visitors when they disagree. Without this file every trail shows "Alignment uncertain".

```sh
curl -sSf -A atlas-builder https://overpass-api.de/api/interpreter -o work/paths.osm --data-urlencode \
  "data=[out:xml][timeout:60];way[highway~\"^(path|track|footway|bridleway|cycleway)\$\"]($S,$W,$N,$E);(._;>;);out body;"
ogr2ogr -f GeoJSON work/osm.geojson work/paths.osm lines
```

If it fails, wait a minute and try again, as with the road. This block uses `$W`, `$S`, `$E` and `$N` from the road step, so stay in the same terminal window.

**Millcreek only:** our comparison also removed private paths and sidewalks. The commands here do not.

## Parking and trailheads (required)

Make `work/places.csv` by hand or export it from QGIS. Longitude comes before latitude:

```csv
name,kind,lon,lat,zone,note,trails
Lower lot,PARKING,-104.8655,38.7912,lower,Paved lot on the north side.,667
Upper trailhead,TRAILHEAD,-104.9030,38.7910,,,
```

| Column | What to enter |
|---|---|
| `kind` | `PARKING`, `TRAILHEAD` or `PICNIC SITE` |
| `zone` | `lower`, `gate` or `upper` for parking. Blank for the rest |
| `note` | One plain sentence for parking. Use quotes if it contains a comma |
| `trails` | IDs of trails that start at this parking area, separated by spaces |

Visit each point or check it on recent imagery. Do not mark private driveways or informal pullouts. **Include one place near the top of the road**, since the route planner needs it.

## LiDAR and LANDFIRE (optional)

[Forest](07-forest.md) has the LANDFIRE download. To see whether point clouds exist, repeat the elevation search with `datasets=Lidar Point Cloud (LPC)`. You need LiDAR only for measured trees and the road ride.

## Keep a source record

Start a table now with the layer name, publisher, link, download date, survey date, license and known limits. It becomes your public Sources page and saves a hard search later.

Next: [Setup](04-setup.md)

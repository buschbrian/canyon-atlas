# 3. Find your data

**Required.** Confirm that the data exists before you download anything large. Elevation decides whether the project can go ahead.

## Get it all at once (advised)

After you draw your area on [page 2](02-choose-your-area.md), run:

```sh
python starter/gather.py
```

It downloads what the map needs for the whole area, in about a minute. If a service is busy, run it again. It keeps what it already has.

| File in `work/` | What it holds | From |
|---|---|---|
| `dem5.tif` | Elevation. The seamless 10 m map of the country, with one-meter surveys on top where the map is detailed enough to use them | USGS |
| `trails.geojson` | Forest Service trails, if there are any | Forest Service |
| `lakes.geojson`, `streams.geojson` | Named water | USGS |
| `osm.json` | Roads, paths, parking, springs, peaks, towns and military areas | OpenStreetMap |
| `lands.geojson`, `counties.geojson` | Who manages the land, and the counties | USGS PAD-US, Census Bureau |
| **`area.md`** | **A plain summary of what is inside your area** | The files above |

**Read `work/area.md` next.** It lists the land managers, main roads, trails, lakes, springs, trailheads and nearby towns, with sizes and lengths, and it warns about military areas. Use it to choose a title, a main road and places. If an AI agent helps you, have it read this file first, so it knows the whole place and doesn't guess.

Then go to [Road, paths and places](#road-paths-and-places-from-openstreetmap-required). The rest of this page shows how to get each layer by hand, or from a better local source.

## By hand

Set your bounding box once. The commands below use it. It comes from the settings you made on [page 2](02-choose-your-area.md).

```sh
BBOX=$(python starter/area.py)
mkdir -p work
```

## What you need

| Data | Used for | Needed? | Where Millcreek got it |
|---|---|---|---|
| One-meter elevation | Terrain, profiles, slope | Required | USGS 3D Elevation Program |
| Trail lines with an ID and a name | Trails and profiles | Required | Forest Service, plus one state and one shoreline trail source. OpenStreetMap works where no agency publishes them |
| The main road, as one line | Map, route planner, LiDAR ride | Required | Utah roads |
| Parking and trailhead points | Places | Required | County, Forest Service and hand-checked points |
| Lakes and streams | Map | Advised if you have a lake | A regional planning map |
| OpenStreetMap paths | Checking or replacing trail lines | Strongly advised | Geofabrik extract |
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

Look at the file names. `USGS_1M_12_x43y451_UT_StatewideNCentral_2020_A20.tif` means UTM zone 12, the 10 km square whose **northwest** corner is 430000 E, 4510000 N, from the project `UT_StatewideNCentral_2020_A20`. Older tiles are named like `USGS_one_meter_x30y487_NH_CT_RiverNorthL6_2015.tif`, with no zone number. Near a zone edge the same ground can appear in two zones. `gdalwarp` handles both.

You need tiles for each 10 km square your window touches: `x` = easting ÷ 10,000 rounded down, and `y` = `TOP` ÷ 10,000. Write down the project names. When several projects cover the same square, note which one flew most recently.

**A listed tile can be mostly empty.** Near Huntsville, Utah, the newest survey had tiles for the whole window and data for half of it. [Page 5](05-terrain.md) checks this. If ground is missing there, search again with `datasets=Original Product Resolution (OPR) Digital Elevation Model (DEM)`. Those tiles are the same bare-earth surface as each survey delivered it, in smaller squares. Run `gdalinfo` on one tile first and check that its heights are in meters. Some older surveys may use feet, and `gdalwarp` will not warn you.

**No one-meter tiles?** Try the OPR search first. If it finds nothing, ask your state GIS office. **Alaska has few one-meter tiles.** Its statewide 5 m elevation is on the same service under `datasets=Alaska IFSAR 5 meter DEM`. We have not built a map from it.

## Trails (required)

Ask the agency that manages the trails first. Its data shows which trails are official. Good places to look:

- The Forest Service trail layer, for national forests
- Your state GIS clearinghouse
- The Bureau of Land Management or National Park Service
- Your county or city parks department
- For a state park, the state parks or natural resources department

This downloads Forest Service trails for your window:

```sh
curl -sG 'https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_TrailNFSPublish_01/MapServer/0/query' \
  -d "geometry=$BBOX" -d geometryType=esriGeometryEnvelope -d inSR=4326 \
  -d spatialRel=esriSpatialRelIntersects -d outFields=trail_no,trail_name \
  -d outSR=4326 -d f=geojson -o work/trails.geojson
```

For another source, export GeoJSON in longitude and latitude (EPSG 4326) as `work/trails.geojson`. For a GPX file, this does it and makes an ID from each track's name. Every track needs a name first:

```sh
ogr2ogr -t_srs EPSG:4326 -dialect SQLite -sql "SELECT geometry, replace(name, ' ', '-') AS trail_no, name AS trail_name FROM tracks" work/trails.geojson your-file.gpx
```

To combine sources, use **Merge Vector Layers** in QGIS. Then check three things:

- **Every feature has an ID and a name.** Lines without an ID are joined into one trail called "None".
- **IDs have no spaces.** Lines with the same ID become one trail.
- **IDs do not start with `SNO` or `1900G`.** The Millcreek page treats those as ski routes and the Great Western Trail.

**No trail data for your area?** Many state and national park trails are missing from the Forest Service layer. We checked 16 places in 16 states, and 7 had no Forest Service trails. If the download is empty, the next step makes the trails from OpenStreetMap instead.

## Road, paths and places from OpenStreetMap (required)

Set `ROAD` in `starter/area.py` to your main road's name, such as `Kancamagus Highway`, or its number, such as `NH 112`. If OpenStreetMap calls it something visitors would not, put that in `ROAD_ON_MAP`. Crystal Lake Road in Montana is `NF 275` there. Then run:

```sh
python starter/osm.py get
```

It downloads the window once and writes:

| File | What it is |
|---|---|
| `work/roads.geojson` | The main road as one line, without side loops or the second half of a divided section |
| `work/osm.geojson` | Every mapped path, to check your trail lines against |
| `work/places_osm.csv` | Parking, trailheads and peaks to choose from |
| `work/others.geojson` | Other main roads, drawn thinner so people can see where they are |
| `work/names.csv` | Names to print on the map: up to 12 peaks, 8 lakes, 8 springs and 8 towns. [Page 8](08-route-planner.md#names-on-the-map-optional) says how to edit it |
| `work/trails.geojson` | Trails made from the named paths. **Only if you did not have this file already, or it was empty** |

If the road name is wrong, it lists the names it found. If the road leaves your window and comes back, it keeps the longest piece and tells you what it left out.

**A path on OpenStreetMap may be closed, private or gone.** If your trails came from there, compare every one with the land manager's own map and delete what doesn't belong. Paths marked private are already left out.

The public query servers are often busy. The script tries two of them, then OpenStreetMap's own service. If all three fail, wait a few minutes. `work/osm.json` keeps the download, so later runs don't ask again.

## Put agency trails on better lines (advised)

Agency trail lines can sit far from the real trail. In Montana's Big Snowy Mountains, one Forest Service line was more than 80 m from the visible tread for long stretches. OpenStreetMap was closer on the trails we could judge there. If you have agency trails, this keeps their names and numbers and uses OpenStreetMap's lines where it can:

```sh
python starter/osm.py lines
```

It switches a trail by itself only when the name matches and the lengths agree within about a third. Everything else waits in `work/osm_matches.csv`:

A row marked `ok` needs nothing. The agency's line already runs along mapped paths, so it stays.

1. Look at each row with an empty `use` column. Open its ways at `https://www.openstreetmap.org/way/NUMBER`.
2. If they are the same trail, write `yes` in the `use` column. You can add or remove way numbers.
3. Run the command again. It lists any trails that used to meet and no longer do.

The original lines stay in `work/trails_agency.geojson`. In the New Hampshire test, 24 of 64 trails switched by name alone.

**This changes your license duties.** Trail lines from OpenStreetMap stay under its ODbL license and need its credit. See [Licenses](19-licenses.md).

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

## Parking and trailheads (required)

Make `work/places.csv` by hand. `work/places_osm.csv` has the same columns, so you can copy rows from it and fix the names. Longitude comes before latitude:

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

Visit each point or check it on recent imagery. Do not mark private driveways or informal pullouts. **Include one place near the far end of the road**, since the route planner needs it.

## LiDAR and LANDFIRE (optional)

[Forest](07-forest.md) has the LANDFIRE download. To see whether point clouds exist, repeat the elevation search with `datasets=Lidar Point Cloud (LPC)`. You need LiDAR only for measured trees and the road ride.

## Keep a source record

Start a table now with the layer name, publisher, link, download date, survey date, license and known limits. It becomes your public Sources page and saves a hard search later.

Next: [Setup](04-setup.md)

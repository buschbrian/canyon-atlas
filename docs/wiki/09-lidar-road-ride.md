# 9. LiDAR road ride

**Optional and advanced.** Visitors ride along the canyon road through a 3D view of the LiDAR points, with traced tree stems and modeled roofs.

This is the hardest part of the atlas. The tools were written for one road, and they check for Millcreek's exact lengths, tile names and counts. **You will have to change Python code.** Finish and publish the planning map first.

**Not verified:** nobody has run these tools for a second place.

## Is your road a good candidate?

You want yes to all of these:

- The LiDAR is recent and dense. Millcreek's surveys kept about 30 to 38 returns per square meter near the road.
- The road is one line, about 10 miles or less, and inside your window.
- You have about 100 GB of free disk space.
- Someone can read and edit Python and NumPy code.
- You can store the finished files outside the website. Millcreek's come to 169 MB.

If only a few spots matter, consider still images or a short video from QGIS or CloudCompare instead.

## The extra tools

| Tool | Job | Source and version |
|---|---|---|
| PDAL | Reads point clouds | 2.10.2 |
| CFTree, the `separate` program | Splits points into single trees | Revision `13be34b412a2f83f3ec1c89487665120348bb9d9` |
| roofer | Builds roof models | Release 1.0.0 from [3DBAG](https://github.com/3DBAG/roofer/releases/tag/v1.0.0) |

CFTree comes as source code that you compile. From its folder:

```sh
cd src/segmentation/TreeSeparation
mkdir -p build && cd build
cmake ..
make
```

You need a C++17 compiler and CMake 3.10 or newer. The Millcreek program is called `separate`. **Not verified:** we did not compile it again, so your build may give the program another name.

For roofer, download the archive for your system, check its SHA-256 and unpack it in `.lidar/roofer/`, so the program is at `.lidar/roofer/bin/roofer`:

| System | SHA-256 of the 1.0.0 archive |
|---|---|
| macOS, Apple silicon | `a157661dcc410584940a77fc03f39edee083f5cd2e7b4ac5814a32099f6abc18` |
| Linux, x86_64 | `85834b289467b0e583e2b9c59a725c97ef39dc03c0c0a12417a8a0666e1aa0a1` |
| Windows, x86_64 | `143413f13f347138dae731b345b8bcdc70f66e3f8bf77da260068f577b40ae7f` |

Then test it on a made-up roof:

```sh
python -B tools/check_roofer.py
```

## Gather the inputs

The tools look for these files by exact name. Put them in place before you run anything:

| File | What it is | How to get it |
|---|---|---|
| `.lidar/corridor/<key>.laz` | The LiDAR tiles along the road. A key is the survey year and tile number, such as `20-3805` | Download each link in `tools/canyon_laz.json` and save it under its key. Millcreek has 19, about 3.6 GB. Tiles `20-4204` and `20-4206` are only for the wide edition |
| `.lidar/12TVL3705.laz`, `.lidar/12TVL4106.laz`, `.lidar/12TVL4503.laz` | Three more 2020 tiles, about 0.6 GB | USGS links in `public/Sources.html` in the original repository. The starter script replaces that page in your copy |
| One-meter elevation tiles | Whole GeoTIFF files in one folder. The 5 m grid from page 5 is not enough | The search on [page 3](03-find-your-data.md) |
| `.lidar/corridor/outlines.json` | Building outlines from a public agency | The script on [page 10](10-roofs.md). **Run it before `canyon_roofs.py`** |
| `.lidar/corridor/osm.geojson` | OpenStreetMap buildings in EPSG 6341, with only the building type | Below |

These names belong to Millcreek. For your road, make your own tile list, then change `tools/canyon_laz.json` and `sources()` in `tools/canyon.py` to match.

This makes the OpenStreetMap file. The box is south, west, north, east in degrees:

```sh
mkdir -p .lidar/corridor
curl -sSf -A atlas-builder https://overpass-api.de/api/interpreter -o .lidar/corridor/buildings.osm --data-urlencode \
  "data=[out:xml][timeout:60];(way[building](40.6809,-111.799,40.7113,-111.644);relation[building](40.6809,-111.799,40.7113,-111.644););(._;>;);out body;"
ogr2ogr -f GeoJSON -t_srs EPSG:6341 -select building .lidar/corridor/osm.geojson .lidar/corridor/buildings.osm multipolygons
```

It uses the same busy public service as page 3, so wait a minute and repeat if it fails.

## The order of the build

Millcreek builds three editions. Each needs the one before it:

| Edition | Settings | What it adds |
|---|---|---|
| 1. Dense | None | Points, first roofs and trees in a 176 m wide view |
| 2. Refined | `CANYON_REFINED=1` | Better roofs, and trees that visitors can inspect one at a time |
| 3. Wide | `CANYON_WIDE=1`, then both | A 256 m wide view. **This is the published edition** |

The third check compares the wide edition with the second, so you can't skip the first two.

### Edition 1. Dense

```sh
python -B tools/canyon.py --dem "$DEM_DIR" --recent "$LAZ_DIR" --original "$FULL_3404"
python -B tools/canyon_index.py
python -B tools/canyon_roofs.py "$CITYJSON"
python -B tools/canyon_tiles.py "$CFTREE_DIR/separate"
python -B tools/canyon_export.py
python -B tests/check_canyon.py
node tests/corridor.mjs
```

| Name | What it is |
|---|---|
| `$DEM_DIR` | Folder of one-meter elevation tiles |
| `$LAZ_DIR` | **Millcreek only.** Three tiles the City had reclassified |
| `$FULL_3404` | **Millcreek only.** One full USGS tile, because a City tile was cut in half |
| `$CITYJSON` | Roof models the City had already made with roofer |
| `$CFTREE_DIR` | Folder that holds the `separate` program |

### Edition 2. Refined

```sh
(
  set -e
  export CANYON_REFINED=1
  python -B tools/canyon_refit.py
  python -B tools/canyon_tiles.py "$CFTREE_DIR/separate"
  python -B tools/canyon_groups.py
  python -B tools/canyon_export.py
  python -B tests/check_canyon.py
  node tests/corridor.mjs
)
```

### Edition 3. Wide

```sh
(
  set -e
  export CANYON_WIDE=1
  python -B tools/canyon.py --dem "$DEM_DIR" --recent "$LAZ_DIR" --original "$FULL_3404"
  python -B tools/canyon_index.py
  python -B tools/canyon_roofs.py "$CITYJSON"
  export CANYON_REFINED=1
  python -B tools/canyon_refit.py
  python -B tools/canyon_tiles.py "$CFTREE_DIR/separate"
  python -B tools/canyon_groups.py
  python -B tools/canyon_export.py
  python -B tests/check_canyon.py
  node tests/corridor.mjs
  python -B tools/canyon_mobile.py
  node tests/corridor.mjs --mobile
)
```

`canyon_mobile.py` makes the smaller package that phones can load. It keeps every fifth point and every traced tree point. It also writes `public/route.js` and `tools/road.json`, which list the finished files.

## What to change for your road

Work down this list. The scripts stop at the first check that fails, so expect to go around several times.

| File | What is fixed to Millcreek |
|---|---|
| `tools/canyon.py` | `WEST`, `TOP`, survey names. Start and end points in `route()`. The array sizes and the offsets 1400 and 3200 in `domain()`. Elevation tiles and the 1,000 to 3,400 m limits. Tile numbers in `required()` and `cloud()`. EPSG 6341. Everything about tile 3404. The file list in `sources()` |
| `tools/canyon_laz.json` | Name, exact byte count and link of each LAZ file. Make a new list |
| `tools/canyon_index.py` | The tile number formula in `complete()` |
| `tools/canyon_roofs.py` | EPSG 6341, the easting 432450 that separates City roofs, and the three outline sources |
| `tools/canyon_export.py` | Positions of the five named stops |
| `tools/canyon_mobile.py` | The storage address, 14,829 stations, 283 and 238 blocks, 125 roofs |
| `tests/check_canyon.py`, `tests/corridor.mjs` | Road length, end points, station count, coverage area and the storage address |
| `public/detail.js`, `public/index.html` | Names of the stops and the words "From Wasatch Blvd" |

**Entrance at the east end?** Change `>` to `<` in the line `if road.coords[0][0] > road.coords[-1][0]:` in `tools/canyon.py`, the same as in the route planner.

**EPSG 6341** is UTM zone 12 on the 2011 version of NAD83. For another zone, add the zone number to 6329. Zone 13 is 6342.

**The simplest place to start:** use one original USGS survey for the whole road. Remove the City tiles, the 3404 special case and the second year. That takes out most of the special handling.

## Put the ride on your site

1. Choose storage with its own web address. See [Hosting](17-hosting-and-releases.md).
2. Set that address in `FILES` in `tools/canyon_mobile.py`, with a new dated folder for every release.
3. Allow your website to read from it. In Azure this is the storage account's CORS rule.
4. Add the storage address to `connect-src` in `public/staticwebapp.config.json`.
5. Change the storage names in `tools/upload_road.sh`. It shows a plan first and copies files only with `--go`.
6. The starter script removed the button that opens the ride. Copy the `data-detail="wasatch"` button from the original `plan()` in `public/app.js` and change its words.

To preview the ride on your computer, serve `.lidar/wide-mobile`. **Never serve `.lidar/` itself.** It holds your private inputs.

## What the published ride contains

| Item | Count |
|---|---|
| Road length | 14,827.59 m, or 9.21 miles |
| Positions along the road | 14,829, one each meter |
| Blocks | 283, each 160 m square |
| Points in the full edition | 122,647,007 |
| Traced tree parts | 26,487 |
| Roof models | 175 |

Tree lines are guesses from the points. Say so on the page, and do not publish them as a tree inventory.

Next: [Roofs](10-roofs.md)

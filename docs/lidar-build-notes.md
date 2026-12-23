# LiDAR build notes

How Millcreek builds its forest, route and road LiDAR files. These notes assume the Millcreek inputs, which are not in this copy. Start with the [wiki](wiki/README.md) and use this page for detail.

## Forest, slope and route data

These steps rebuild `trees.bin`, `grove.bin`, `canopy.webp`, `slope.png` and `outdoors.js`. They need PDAL, NumPy, rasterio, Shapely 2 and Pillow. All inputs stay under `.lidar/`.

- `.lidar/landfire/` holds the LANDFIRE 2024 existing vegetation type, canopy cover and canopy height as `EVT.tif`, `CC.tif` and `CH.tif`, exported in EPSG 26912 at 25 m with the northwest corner at 430900, 4510100.
- `.lidar/shed/<key>.laz` holds the original USGS clouds for the ground around the corridor. `--laz` adds another folder of originals. The script prefers the 2023 survey and falls back to 2020.
- `$DEM_DIR` holds the one-meter USGS elevation tiles of both surveys.

```sh
python3 -B tools/forest.py scan --dem "$DEM_DIR" --laz "$LAZ_2023" --jobs 5
python3 -B tools/forest.py pack
python3 -B tools/outdoors.py "$DEM_DIR"
node tests/check.mjs
```

The scan keeps a one-meter surface for each tile, so it can be stopped and resumed. Remove `.lidar/forest/<year>-<key>.tif` to read a cloud again. It then finds tree tops in every tile, using the edges of its neighbors so that a tree on a tile line counts once. It takes the highest return in each meter, removes wires, outlined buildings and smooth roofs, and keeps local tops at least 3 m above the ground. Ground without a scan is filled from LANDFIRE. The page loads `trees.bin` with an even sample of the forest and asks for `grove.bin` when someone zooms in or flies. Update the tree counts in `public/Sources.html` after a pack.

`outdoors.py` reads the trails already in `public/data.js`. It breaks them at junctions, records climb from the one-meter elevation and lists every join it had to make across a gap, with the gap length. Review new joins before release.

## Continuous canyon edition

Open **Plan → LiDAR close-ups** on the [dense local preview](http://127.0.0.1:8795/). The profile slider follows 14.83 km of mapped road from Wasatch Boulevard to Upper Big Water. The end buttons step 80 m and the arrow keys on the slider step one meter. **Next roof** skips ahead to another group of models. Turn off tree points to see buildings under dense vegetation. **Show on map** returns to the same location and adds a clickable marker.

The local export is a separate static directory. Restart it from this repository with

```sh
python3 -B -m http.server 8795 --bind 127.0.0.1 --directory .lidar/atlas
```

Only serve `.lidar/atlas`. The rest of `.lidar` contains private inputs, intermediates and processing tools. The `public/` preview needs a local package for the road view. The five named scenes stay in `public/` for a build without a route. The dense edition adds the route manifest and 238 binary blocks locally. A fresh clone needs the data build. No cloud upload runs during assembly.

### Refined local edition

[Inspect the upper cabins](http://127.0.0.1:8797/#lidar=11857) or [Church Fork](http://127.0.0.1:8797/#lidar=4952). The fragment is distance in whole meters from Wasatch Boulevard. The original local edition remains on 8795.

Build the continuous edition first. Use the same GIS environment and CFTree binary. In a subshell, select the separate output directory and run the following from the repository root.

```sh
(
  set -e
  export CANYON_REFINED=1
  python3 -B tools/canyon_refit.py
  python3 -B tools/canyon_tiles.py "$CFTREE_DIR/separate"
  python3 -B tools/canyon_groups.py
  python3 -B tools/canyon_export.py
  python3 -B tests/check_canyon.py
  node tests/corridor.mjs
)
python3 -B -m http.server 8797 --bind 127.0.0.1 --directory .lidar/refined/atlas
```

Only serve the atlas subdirectory. The comparison in `.lidar/refined/comparison.json` uses vertical residuals capped at one meter before computing RMS, counting unsupported points at that cap. Each refit uses the baseline roof projection and a deterministic spatial split. For existing roofs the full-sample error must fall by over 5 mm, held-cell error must fall, and both inlier counts must hold or increase. Every candidate facet needs at least eight supporting returns within 30 cm. The held cells are used for model selection and the original fits could use them. This is a comparison on the same scan. The local report `.lidar/refined/check.json` counts partial traces and their links. It does not count biological individuals. See [source notes](../public/Sources.html).

The [ARPA-I INSIGHTS June 2025 catalog](https://registry.opendata.aws/arpa-i-insights/) was checked on 2026-12-20 using the [v1 tile index](https://arpa-i-insights.s3.us-west-2.amazonaws.com/lidar/v1/stac/index/items.parquet). Of 3,245 nearby footprints in the longitude/latitude envelope (-111.85, 40.64, -111.60, 40.75), none intersected the processing polygon. The nearest footprint was about 1.08 km away in EPSG 6341. No INSIGHTS points are in the map.

Use **Inspect tree**, **Next tree** and **All trees** in the refined preview. Group indexes are fetched on demand. After a change to packed blocks rerun canyon_groups.py before export. For a quick viewer check run `CANYON_REFINED=1 node tests/corridor.mjs --quick`.

To check the trail vertices run `python3 -B tools/trails.py "$GIS_DIR" --check` against the atlas GIS exports trail.geojson, local.geojson and BST.geojson. Omit --check to repack matching linework. Changes to endpoints or lengths need a new profile review. No gaps are joined.

### Expanded road edition

Set `CANYON_WIDE=1` for every build and test step to request 256 m views. Keep the existing 176 m caches intact. Use the two additional 2020 tiles 4204 and 4206 from the LAZ inventory along with the usual sources. Store these in `.lidar/corridor/`. Run the first three commands under **Rebuilding the corridor** to prepare the scans, index and initial roofs, then use the refined workflow with `CANYON_REFINED=1`. The new caches are `.lidar/wide/` and `.lidar/wide-refined/`. Only serve `.lidar/wide-refined/atlas/` or the verified `.lidar/wide-mobile/` package.

The expanded mobile edition uses gzip inside the block and tree index files. Serve these as binary files without setting an additional content encoding. The viewer uses the browser's DecompressionStream API. **Next roof** steps through models in road order, including buildings at the same distance.

### Mobile staging package

Build from a verified refined edition with its tree indexes in place. The packer retains every fifth measured point plus every traced endpoint. Trail geometry, terrain, branch connections and roof models carry over unchanged. Road views and tree inspections load data on demand and need connectivity.

```sh
node tests/check.mjs
python3 -B tools/canyon_mobile.py
CANYON_REFINED=1 node tests/corridor.mjs --mobile
```

With `CANYON_WIDE=1` the packer also writes `public/route.js` and `tools/road.json`, which the released site uses. Serve `.lidar/wide-mobile/` to preview the road view, because a page on this computer reads its own `corridor/` folder. The parent directory contains private inputs. When a file leaves `public/`, remove the old copy from the atlas and package folders too. The packer stops if it finds an extra file.

### Checking for newer LiDAR

After building the dense edition, run `python3 -B tools/canyon_survey.py` in the GIS environment. It writes the processing footprint (including edge context) as WGS 84 GeoJSON and the current density baseline to the ignored `.lidar/survey/` directory. These are retained returns and retained first returns per square meter, after the atlas filters and before tree classification. Counts include overlapping flight lines. They cannot establish contractual pulse density. Each stop uses a half-open 176 m square centered on the viewer position.

For an offline comparison, save a complete [National Map products response](https://tnmaccess.nationalmap.gov/api/v1/products?datasets=Lidar%20Point%20Cloud%20%28LPC%29&bbox=-111.799,40.6809,-111.644,40.7113&max=1000) and the [USGS tracker geometry](https://3dntmtracker-api.nationalmap.gov/api/projectGeometry) under `.lidar/`. Pass both snapshots from the same review with `--catalogs .lidar/tnm.json .lidar/projectGeometry.json`. Check the query envelope if the route changes. The screen counts intersecting tile bounding boxes and names intersecting tracker projects. Catalogs can omit partner surveys.

Use flight dates, actual points and vertical control to assess candidate clouds. The [Forest Service R4 metadata](https://rockyweb.usgs.gov/vdelivery/Datasets/Staged/Elevation/metadata/NV_USFSR4_D23/NV_USFSR4_2_D23/reports/vendor_provided_xml/NV_USFSR4_2_D23_ClassifiedPointCloud_Metadata.xml) dates that flight to August–September 2023, earlier than the existing October observations in the overlap. Compare matched windows for lower-stem returns, gaps and roof-plane support before replacing a survey. Keep acquisitions separate to avoid duplicating returns or combining changed buildings.

### Rebuilding the corridor

Use the dependencies below, GDAL ogr2ogr, Node 22+ and roofer 1.0.0. The build retains a sizable local cache. Start from a fresh cache when changing inputs or algorithms. The incremental checks support resuming an interrupted build with the same inputs.

- Use the five-stop DEMs, city CityJSON and three 2020 clouds below. For the continuous edition use `--recent` with city consensus tiles 3204, 3304 and 3404. Supply the original full 2023 USGS 3404 LAZ with `--original` to cover the eastern half of the clipped city tile.
- `tools/canyon_laz.json` lists the additional public source files, expected byte counts and USGS URLs. Save them under `.lidar/corridor/<key>.laz`. The 2020 overlap file 3604 is retained for review. The 2023 survey covers that part of the road.
- `.lidar/corridor/outlines.json` contains only the Salt Lake County footprint ring arrays in EPSG 6341. Query the county service in the [source notes](../public/Sources.html) by envelope 432550,4503700,445550,4506800 in 6341, first for IDs, then in batches of 150 IDs with geometry precision 3. Explicitly request only OBJECTID and discard all attributes. `.lidar/corridor/osm.geojson` contains OSM building multipolygons projected into 6341 with only the building type. Retain source attribution and ODbL terms.
- Binary blocks store 160 × 160 decimeter elevations, project years, centimeter XY offsets from block centers, centimeter Z offsets from local bases and indexed tree links. A block uses eight meters of additional context during processing. Points have a single owning block. Inference is partial at block edges.

```sh
python3 -B tools/canyon.py --dem "$DEM_DIR" --recent "$LAZ_DIR" --original "$FULL_3404"
python3 -B tools/canyon_index.py
python3 -B tools/canyon_roofs.py "$CITYJSON"
python3 -B tools/canyon_tiles.py "$CFTREE_DIR/separate"
node tests/check.mjs
python3 -B tools/canyon_export.py
python3 -B tests/check_canyon.py
node tests/corridor.mjs
```

The Python coverage test checks every route setting. Review the results and no-return cells in `.lidar/corridor/check.json`. The client test assembles moving windows and checks that every exported building can be viewed. For interface changes only, run the export and checks again against the prepared blocks. Use an HTTP preview for desktop and phone tests.

## Five-stop LiDAR close-ups

Open **Plan → LiDAR close-ups** on the HTTP preview. The atlas requests one scene at a time. Check the five stops, measured points, stem and branch estimates, Inspect tree, line toggles, roof controls at Wasatch only, orbit, top view, zoom, pan, reset, return to the map and offline behavior. The 2D fallback draws the same positions from above. These samples use the same project vintages as the USGS terrain at those locations.

To rebuild, use Python with NumPy, rasterio and Shapely 2, PDAL 2.10.2 and the existing CFTree `separate` binary (revision `13be34b412a2f83f3ec1c89487665120348bb9d9`). Keep source data outside public/. Use the LAZ links in Sources.html. For 2023 use the two city-classified files `12TVL3204-consensus.laz` and `12TVL3304-consensus.laz` in the recent directory. Each must have MajorityClassification. Save the three 2020 clouds as `.lidar/12TVL3705.laz`, `.lidar/12TVL4106.laz` and `.lidar/12TVL4503.laz`. Use the corresponding one-meter USGS TIFFs in the elevation table (x43y451 for both projects and x44y451 for 2020) and the existing November 10 city roofer CityJSON in EPSG 6341.

```sh
python3 -B tools/detail.py --dem "$DEM_DIR" --recent "$LAZ_DIR" --roofs "$CITYJSON" --cftree "$CFTREE_DIR"
node tests/check.mjs
```

Append one or more of `wasatch booth church elbow water` for a partial rebuild. The script checks source size, projection, point bounds, elevation coverage and point geometry. Read the close-up methods in Sources.html. Inspect estimated stem continuity and false positives before release. No source LAZ files, private attributes, processing logs or binaries belong in public/.

### Optional local roof check

The Apple Silicon [roofer 1.0.0 archive](https://github.com/3DBAG/roofer/releases/download/v1.0.0/roofer-macOS-arm64-v1.0.0.tar.gz) used here has SHA-256 `a157661dcc410584940a77fc03f39edee083f5cd2e7b4ac5814a32099f6abc18`. Extract the verified release under `.lidar/roofer/` and ensure the owner can execute `bin/roofer`. Run `python3 -B tools/check_roofer.py` with PDAL and ogr2ogr available. This rebuilds a synthetic gable under `.lidar/gable/` and checks the output geometry and fit. It does not replace the atlas buildings. New roof reconstruction needs reviewed outlines and classified returns.


# 7. Forest

**Optional.** Draw trees on the terrain. The [route planner](08-route-planner.md) needs this step.

There are two ways to place trees:

| Way | What it uses | Effort |
|---|---|---|
| **A. LANDFIRE** | National 30 m maps of vegetation type, cover and height | A few minutes. Start here |
| **B. LiDAR** | Tree tops found in USGS point clouds | Hours, gigabytes of data and code changes |

Way A gives a believable forest, not a measured one. Millcreek uses B near the canyon and A everywhere else.

## Way A. LANDFIRE trees

### Step 1. Download three layers

The export covers your window plus 100 m on each side. Set your corner and EPSG code:

```sh
WEST=495000; TOP=4300000; EPSG=26913
mkdir -p .lidar/landfire
for LAYER in EVT CC CH; do
  curl -sG "https://lfps.usgs.gov/arcgis/rest/services/Landfire_LF2024/LF2024_${LAYER}_CONUS/ImageServer/exportImage" \
    -d "bbox=$((WEST-100)),$((TOP-10100)),$((WEST+20100)),$((TOP+100))" \
    -d bboxSR=$EPSG -d imageSR=$EPSG -d size=808,408 -d format=tiff -d pixelType=S16 \
    -d interpolation=RSP_NearestNeighbor -d f=image -o .lidar/landfire/$LAYER.tif
done
curl -s https://landfire.gov/sites/default/files/CSV/2024/LF2024_EVT.csv -o .lidar/landfire/LF2024_EVT.csv
```

`EVT` is vegetation type, `CC` is canopy cover and `CH` is canopy height. On the Millcreek area these commands return exactly the files Millcreek used. They cover the lower 48 states only.

### Step 2. Add your tree types

The atlas knows 21 vegetation codes that occur near Millcreek. **Codes it does not know get no trees.** List yours:

```sh
python -B starter/evt_codes.py
```

For each wooded type marked `NOT GROUPED`, add its number to `TYPES` in `tools/forest.py`. Choose the closest group:

| Group | Looks like |
|---|---|
| `CONIFER` | Tall evergreens: pine, Douglas-fir, white fir |
| `SUBALPINE` | Narrow, darker evergreens: spruce, subalpine fir |
| `WOODLAND` | Small round evergreens: pinyon, juniper, mountain mahogany |
| `ASPEN` | Leaves turn yellow in fall |
| `MAPLE` | Leaves turn red |
| `OAK` | Leaves turn rust brown |
| `MIXED` | Split between aspen and conifer |
| `OTHER` | No trees: grass, roads, developed land |

In Colorado Springs, ponderosa pine is code 7054. It covers 12.8 percent of the window and was missing, so we added it. We also added 7050, lodgepole pine, and 7059, pinyon and juniper:

```python
TYPES = {7054:CONIFER, 7050:CONIFER, 7059:WOODLAND, 7051:CONIFER, 7052:CONIFER, ...
```

Keep the rest of the line. For forest types that don't fit, such as eastern hardwoods or palms, you would have to add a shape and colors in `public/forest.js`. We have not done that.

### Step 3. Place the trees

```sh
python -B tools/forest.py pack
```

This writes `public/trees.bin`, `public/grove.bin` and `public/canopy.webp`. The result is the same each time you run it.

### Step 4. Fix the wording

With LANDFIRE alone, no tree is measured. In `public/app.js`, search for `trees measured by LiDAR` and change

```js
Forest.measured.toLocaleString('en-US')+' trees measured by LiDAR, others estimated'
```

to

```js
'Trees are estimated from LANDFIRE 2024 maps'
```

Say the same on your Sources page.

Reload the map and compare it with an aerial photo. To see how the trees are drawn, read [page 25](25-trees-and-seasons.md).

## Seasons (optional)

The starter script turns seasonal colors off, because leaf and snow dates in `public/forest.js` describe the Wasatch Range. To use them:

1. Ask someone local when leaves turn and where the snow line usually sits each month.
2. Edit `leafYear`, `dryYear` and `snowYear`. The numbers are day of the year, and snow heights are in meters.
3. In `public/app.js`, change `season:false` to `season:true`.

Keep the text that says this is typical and not a snow report. [Page 25](25-trees-and-seasons.md) explains how the colors and snow work.

## Way B. LiDAR trees

**Optional and advanced.** This finds the high points in each point cloud tile, removes roofs and wires, and keeps tops between 3 m and 45 m above the ground. Ground without a scan still comes from LANDFIRE, so finish way A first.

```sh
python -B tools/forest.py scan --dem "$DEM_DIR" --laz "$LAZ_DIR" --jobs 5
python -B tools/forest.py pack
```

`$DEM_DIR` is a folder of downloaded one-meter tiles, and `$LAZ_DIR` holds original USGS point clouds. The commands work for Millcreek. **For another area, change these parts of `tools/forest.py` first:**

| Look for | Why |
|---|---|
| `EARLY`, `RECENT` | Millcreek's two survey names |
| `tiles()` | It expects tile names with `12TVL` and a four-digit number, inside a Millcreek range, and picks the survey year from the number |
| `corner()` | It turns that number into a position |
| `26912` in `window()` | Your EPSG code |
| `z > 1000` and `z < 3700` in `window()` | **Ground outside 1,000 to 3,700 m is thrown away.** Set limits that fit your area |
| `strip` near the end of the file | It picks one of two elevation tiles |
| `LOW`, `HIGH` | The tree height limits, 3 and 45 m. Coast redwoods are taller |

It also needs these files:

- `.lidar/tnm.json`, a saved USGS product search for point clouds, used to check file sizes
- `.lidar/corridor/outlines.json`, building outlines used to remove roofs. `[]` is accepted when you have none
- Point clouds in `.lidar/shed/`, or in the folder given with `--laz`

You can stop the scan and start it again. It skips finished tiles. Millcreek scanned 97 tiles, covering 97 km², and placed 1,541,519 trees, of which 1,224,434 came from LiDAR.

**This is not a tree count.** Close crowns merge and a wide crown can split. Never publish the number as an inventory.

**Not verified:** we did not run the LiDAR scan for a second area.

Next: [Route planner](08-route-planner.md)

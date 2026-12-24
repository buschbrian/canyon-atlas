# 7. Forest

**Optional.** Draw trees on the terrain. The [route planner](08-route-planner.md) needs this step.

There are two ways to place trees:

| Way | What it uses | Effort |
|---|---|---|
| **A. LANDFIRE** | National 30 m maps of vegetation type, cover and height | A few minutes. Start here |
| **B. LiDAR** | Tree tops found in USGS point clouds | Hours, gigabytes of data and code changes |

Way A gives a believable forest, not a measured one. Millcreek uses B near the canyon and A everywhere else.

## Way A. LANDFIRE trees

### Step 1. See what grows there

```sh
python -B starter/trees.py
```

It downloads four LANDFIRE maps for your window: vegetation type, canopy cover, canopy height and plant cover. Then it lists every kind of forest it found and how it plans to draw each one. LANDFIRE covers all 50 states and Puerto Rico. Here is part of the New Hampshire test:

```text
 39.2%  7302  Laurentian-Acadian Northern Hardwoods Forest     aspen 20, maple 50, leafy 30
 32.8%  7374  Acadian-Appalachian Montane Spruce-Fir Forest    spruce 75, aspen 15, maple 10
```

The first number is the share of the window. The last part is the mix: of every 100 trees in a northern hardwood forest, 20 are drawn as aspen and birch, 50 as maple and 30 as other leafy trees.

### Step 2. Correct the mix

The plan is a set of rules that read LANDFIRE's names, not a survey. **Someone who knows your woods should look at it.** Open `work/tree_groups.csv` in a spreadsheet and change the shares. Each row must add up to 100.

| Column | Looks like |
|---|---|
| `conifer` | Tall evergreens: pine, hemlock, Douglas-fir |
| `spruce` | Narrow, darker evergreens: spruce, fir |
| `aspen` | White trunks. Yellow in fall: aspen, birch |
| `maple` | Red or orange in fall |
| `oak` | Rust brown in fall: oak, hickory |
| `small` | Small round evergreens: juniper, pinyon |
| `leafy` | Gold in fall: beech, cottonwood, tulip tree and the rest |

Two kinds of tree borrow a column where they cover more ground than its usual trees. Larch and bald cypress, which turn gold and drop their needles, use `small`. Live oak and tropical trees, which are leafy and stay green, use `oak` or `leafy`, whichever your area has less of. The last lines the script prints say how each column is drawn. Where they cover less, they are drawn as conifers, and a note says so. A share you type in by hand gets the look that column already has.

**Pines in the South** are drawn with a narrow, rounded crown on a bare trunk instead of a cone. The script does this east of the Great Plains and south of 34° north, and up to 37° north from Mississippi west.

**Shrubs.** Brush that drops its leaves gets rows too, marked `shrub` in the `plant` column. It shows as color on the ground and turns with the leaves. It is never drawn as trees. If the color looks wrong, change the group, or delete the row to leave the ground plain. Most brush uses `maple`, and Gambel oak uses `oak`. The script adds no shrub rows in Hawaii, Puerto Rico or south of 34° north, where most brush keeps its leaves.

Then run `trees.py` again. It keeps your edits and updates the names and colors in `public/forest.js`.

### Step 3. Place the trees

```sh
python -B tools/forest.py pack
```

This writes `public/trees.bin`, `public/grove.bin` and `public/canopy.webp`. The result is the same each time you run it. Run it again whenever you change the mix.

Reload the map and compare it with an aerial photo. The page says that trees are estimated from LANDFIRE. Say the same on your Sources page. To see how the trees are drawn, read [page 25](25-trees-and-seasons.md).

## Seasons (optional)

The map starts with seasons off, because the original leaf and snow dates describe the mountains near Salt Lake City. This finds dates for your area and turns seasons on:

```sh
python -B starter/seasons.py
```

It takes about a minute or two and needs no account. It reads:

| For | It uses |
|---|---|
| Leaves | NASA's yearly record of when leaves come out, fade and fall, for 500 m squares over about eight years |
| Snow | Five to six years of Sentinel-2 satellite pictures. It finds the height where snow usually starts, on shaded and on sunny slopes, twice a month |
| Dry grass | How green the open ground looks in the same pictures |

It prints what it found. **Ask someone local whether the dates look right.** To change them, edit `leafYear`, `snowYear` and `dryYear` in `public/forest.js`. In that file, days are counted from January 1 and heights are in meters.

We compared the best color day with travel and foliage guides in three places, and it fell inside their range each time. [Page 27](27-other-states.md#how-close-are-the-dates) has the numbers.

**Far south, set the fall date yourself.** South of 32° north, NASA's record can put leaf fall far too early. In central Florida it had half the leaves gone by September 1. The script then stops and asks you. Put the day in `COLOR` in `starter/area.py`, such as `"11-25"`, and run it again. Fall dates move to that day, and spring still comes from the satellites. December 15 is the latest day it takes. `COLOR` works anywhere someone local knows better.

What the script can't see:

- **Snow under evergreens.** Trees hide it, and shaded forest keeps snow longer than open ground. In Montana the satellite season came out about two weeks shorter than the snow station's. In the West, `starter/snow.py` can show the [live snow depth](11-live-feeds.md#turn-on-snow-stations) beside it.
- **Leaves where few trees drop them.** It says so and leaves the dates alone.
- **This year.** These are typical dates. Keep the text on the map that says it is not a snow report.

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

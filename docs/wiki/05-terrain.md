# 5. Terrain

**Required.** Make one clean elevation grid, then point the atlas at your area.

Read [Pitfalls](20-pitfalls.md) first. At the end of this page you will have `work/dem5.tif` and a copy of the code that knows where your map is.

## Step 1. Build the elevation grid (required)

**Did you run `starter/gather.py` on [page 3](03-find-your-data.md)?** Then `work/dem5.tif` is ready. Look at it in QGIS with a hillshade and go to step 3. The rest of this step is for people who want to choose the surveys themselves.

This reads only the part you need from the USGS, averages it to 5 m and saves one file. Change the EPSG code, the four `-te` numbers and the tile links:

```sh
USGS=/vsicurl/https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects
A=UT_StatewideNCentral_2020_A20
gdalwarp -t_srs EPSG:26912 -te 431000 4500000 451000 4510000 -tr 5 5 -r average \
  -ot Float32 -dstnodata -9999 -co COMPRESS=DEFLATE -multi \
  $USGS/$A/TIFF/USGS_1M_12_x43y451_$A.tif \
  $USGS/$A/TIFF/USGS_1M_12_x44y451_$A.tif \
  $USGS/$A/TIFF/USGS_1M_12_x45y451_$A.tif \
  work/dem5.tif
```

- `-te` is `WEST`, `TOP - 10000`, `WEST + 20000`, `TOP`. If you drew your area, run `python starter/area.py` and use its corner, size and cell. `-tr` takes the cell twice.
- Take the links from the search on [page 3](03-find-your-data.md) and put `/vsicurl/` in front of each one.
- This example uses one survey and leaves about 31 percent of the window empty, because that survey does not cover all of it. List every survey you need, as many lines as it takes.
- **When surveys overlap, list the one you trust most last.** The last file wins.

**Millcreek only:** we put the 2020 statewide survey first in priority and used 2023 surveys to fill its gaps, so most of the map has one date. Many places will prefer the newest survey on top.

## Step 2. Look for holes (required)

```sh
gdalinfo -stats work/dem5.tif | grep -E 'Size|Origin|MINIMUM|MAXIMUM|VALID_PERCENT'
```

You want a size of `4000, 2000`, or the pixels that `starter/area.py` prints, an origin equal to your corner, a minimum and maximum that make sense, and 100 percent valid.

If ground is missing, add another survey to the list in step 1, **above** the ones you trust more. If the one-meter tiles are used up, use the OPR tiles from [page 3](03-find-your-data.md). They take the same command. The Huntsville test began 51 percent valid and reached 100 percent with three older surveys. Where surveys overlap, compare heights before you join them. Ours agreed within about 0.2 m at the median. For small holes that remain, such as water, fill them:

```sh
gdal_fillnodata -md 200 work/dem5.tif work/filled.tif
mv work/filled.tif work/dem5.tif
rm -f work/dem5.tif.aux.xml
```

Some installs name this command `gdal_fillnodata.py`. The Colorado test area started 99.83 percent valid and needed this step.

Do not fill large holes this way. The result looks like real ground and is not. Then open `work/dem5.tif` in QGIS with a hillshade and look for steps where two surveys meet.

## Step 3. Point the atlas at your area (required)

Open `starter/area.py`. You set the first two rows on page 2. Fill in the rest:

| Setting | Meaning |
|---|---|
| `WEST`, `TOP`, `EPSG` | Leave them if you drew your area. Otherwise, your corner from [page 2](02-choose-your-area.md) |
| `ENTRANCE` | The end of the road where visitors arrive |
| `TIMEZONE` | An [IANA name](https://en.wikipedia.org/wiki/List_of_tz_database_time_zones), such as `America/Los_Angeles` |
| `CLOCK` | The label after a time on the page, such as `PT` |
| `TITLE`, `PUBLISHER`, `ROAD` | Names shown on the page |
| `GATE` | The exact name of a place in `places.csv` near the far end of the road |
| `WINTER_GATE` | `True` only if cars are stopped at `GATE` for the winter. It draws a gate symbol there |
| `RULES`, `CONTACT` | The land manager's rules page and an email address for problem reports |
| `COLOR` | The best fall color day, if someone local knows it. Leave it as `None` to use satellites. [Page 7](07-forest.md#seasons-optional) |
| `STRETCH` | How many times to stretch heights. Leave it as `None` and the script picks |

Use a shared mailbox for `CONTACT`, not a person's own address. Then run it once:

```sh
python starter/new_area.py
```

It ends with a line such as `14 files changed` and a list of lines that still hold Millcreek wording. If it stops with an error, it has changed nothing. Read the message, fix the cause and run it again.

### What this script does

- Moves every map coordinate, the time zone and the sun to your area
- Sets which end of the road is the entrance
- Replaces "canyon" with plain words where the page describes the place
- Turns off all live feeds and removes their addresses from the site's security settings
- Removes Millcreek's closure, fee, dog and bicycle rules. The page then tells visitors to check with the land manager
- Removes Millcreek's trail lists, picnic lists, historic maps, LiDAR scenes, trees and slope layer
- Replaces the page title, header, footer and Sources page with your names
- Stretches heights more where the ground is nearly flat, so small rises show
- Takes out the slope layer choice and the avalanche text if almost nothing is as steep as 25 degrees
- Takes out the slope layer on large maps with cells over 10 m, which can't measure steep slopes, and says so in the route planner

**It deletes Millcreek data files from your copy.** Run it only in your own copy. The originals stay in Git history.

The leftover wording it lists is in parts of the page that are now hidden, such as the BST trails and LiDAR scenes. Rewrite or remove those lines before you turn those parts back on.

## How the terrain works

You don't need this section to continue.

| Part | Value |
|---|---|
| Mesh | One height for every five pixels, 801 × 401 on a 20 × 10 km map, stored as text inside `public/data.js`. Millcreek's are whole meters. New maps use tenths of a meter, so flat ground has no steps |
| Vertical stretch | 1.45 times, so hills look steeper than they are. Where the highest and lowest points are less than about 275 m apart, the script uses more, up to 8 times, or about 13 on the largest maps |
| Picture on the surface | `public/relief.jpg`, 4,000 × 2,000 pixels on a 20 × 10 km map and never more than 9 million |
| Middle height | 2,050 m in Millcreek. The script uses the middle of your range |

**Say so on your Sources page if heights are stretched a lot.** The Florida test map stretches 54 m of relief 7.4 times. Without that, its old sand dunes would not show at all. Flyovers use nearly true heights on every map.

Millcreek's original terrain script is not in the repository. We worked out its method from the published data, and `starter/make_base.py` follows it. On the Millcreek area the mesh matches in 99.8 percent of cells and is never more than 1 m off. The colors in the relief picture are similar, not identical.

Next: [Trails and profiles](06-trail-profiles.md)

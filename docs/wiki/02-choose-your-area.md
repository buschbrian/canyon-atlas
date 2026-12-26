# 2. Choose your area

**Required.** Draw the area your atlas will cover. Every later step depends on it, so settle it first.

**Before you begin, do [page 4](04-setup.md).** This page and the next use Python, GDAL and your own copy of the code.

**Outside Utah?** [Page 27](27-other-states.md) says what changes in the East, the Northwest, the Southwest, Alaska and Hawaii.

## Draw it

```sh
python starter/draw.py
```

Open <http://127.0.0.1:8770/>. The page runs on your computer only. If it says the address is in use, give another number: `python starter/draw.py 8771`.

![The drawing page with the outer boundary of Ocala National Forest chosen](images/draw-your-area.jpg)

1. **Find the place.** Type a name, or a latitude and longitude.
2. **Mark the area.** Use whichever is easiest:
   - Draw a shape, corner by corner.
   - Drag a box.
   - Click a park or forest and use its boundary, from the USGS list of public land.
   - Open a GeoJSON file in longitude and latitude. For a shapefile, run `ogr2ogr -t_srs EPSG:4326 area.geojson your-file.shp` first.
3. **Check the size** in the white box. The dashed line is the ground the map will show.
4. **Save.** This writes `work/area.geojson`. Press Control-C in the terminal to stop the page.

You can add several shapes. Drag a corner to move it, drag a small dot to add one, and double-click a corner to remove it. A park boundary has many corners, so zoom in until they show.

**The outline decides everything else.** The scripts work out the map zone, the corner, the size and the detail from it. Trees grow only inside it. Trails that touch it stay whole, main roads and towns show around it, and the ground outside it is paler.

## Size and detail

Any size works, from a small park to about 83 × 83 km (51 miles square). The pictures stay about the same size, so **a larger area shows less detail**:

| Your area fits in about | One pixel covers | What to expect |
|---|---|---|
| 5 × 5 km, or 7 × 3 km | 2 m | Single bends in a trail, small cliffs, slope angle |
| 13 × 13 km, or 18 × 9 km | 5 m | The same detail as Mill Creek Canyon |
| 27 × 27 km, or 37 × 18 km | 10 m | Trails, forest and slope angle. Small cliffs blur |
| 41 × 41 km, or 56 × 28 km | 15 m | A whole forest at a glance. No slope angle. Each drawn tree stands for many |
| 55 × 55 km, or 76 × 38 km | 20 m | The same, coarser |
| 69 × 69 km, or 95 × 47 km | 25 m | The same, coarser |
| 83 × 83 km, or 114 × 57 km | 30 m | The limit |

If people will plan steep or winter trips with it, keep the area under about 27 × 27 km, or there is no slope angle. For a large forest, consider one map of the whole forest and a detailed one for the busiest part.

Check the outline:

- The main road and every trail you care about are inside.
- The trailheads people use most are not at the very edge.
- No ground is more than 100 m below sea level. The scripts stop if it is.

## Which end is the entrance?

Look at your main road. Note which end of it visitors arrive at: `west`, `east`, `north` or `south`. Mill Creek Canyon's entrance is at the west end. The route planner measures distances along the road from that end.

## Write your choices down once

Open `starter/area.py` in your copy and set `ENTRANCE` now. The other settings are for [page 5](05-terrain.md). Every starter script reads this one file.

## Or set a corner by hand

Without a drawn outline, the map covers 20 km east to west and 10 km north to south, like Mill Creek Canyon. You only choose where it sits. Set these two in `starter/area.py`:

- **`EPSG`** is 26900 plus the UTM zone number, so zone 13 is 26913. Zones 1 to 23 work, which covers every state and Puerto Rico.
- **`WEST` and `TOP`** are the easting and northing of the northwest corner, in meters. Use a multiple of 1,000 for `WEST`. Use a multiple of 10,000 for `TOP`, because USGS one-meter tiles are 10 km squares on that grid.

## How map coordinates work

The atlas stores positions as meters from the northwest corner. `x` goes east and `y` goes **south**:

```text
x = easting - WEST
y = TOP - northing
```

A point 5 km east and 2 km south of the corner is `x = 5000, y = 2000`.

## Get the window in longitude and latitude

Most data searches want a bounding box in degrees. This prints west, south, east, north for your area. Its size and detail go to the screen on a second line:

```sh
python starter/area.py
```

The Colorado Springs test area gives `-105.0576,38.7586,-104.8271,38.8488`.

Next: [Find your data](03-find-your-data.md)

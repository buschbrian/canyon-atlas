# 2. Choose your area

**Required.** Pick the rectangle your atlas will cover. Every later step depends on it, so settle it first.

**Before you begin, do [page 4](04-setup.md).** This page and the next use QGIS, Python, GDAL and your own copy of the code.

**Outside Utah?** [Page 27](27-other-states.md) says what changes in the East, the Northwest, the Southwest, Alaska and Hawaii.

## Keep the window size

The window is **20 km east to west and 10 km north to south**. Keep that size. It is written into the terrain mesh, the tree files, the camera and the tests. You only choose where the window sits.

| | Value | Change it? |
|---|---|---|
| Width × height | 20,000 × 10,000 m | No |
| Working elevation grid | 4,000 × 2,000 cells of 5 m | No |
| Terrain mesh in the browser | 801 × 401 heights, 25 m apart | No |
| Northwest corner | 431000 E, 4510000 N in Millcreek | **Yes** |
| Coordinate system | EPSG 26912 (NAD83 / UTM zone 12N) in Millcreek | **Yes** |

If your place is larger, choose the most useful part. A canyon that runs north to south works if the part you need is under 10 km long. A longer one is a poor fit without code changes.

## Pick the northwest corner

You need two numbers in meters: `WEST` (easting) and `TOP` (northing) of the northwest corner.

1. Find your UTM zone. The NAD83 code is 26900 plus the zone number, so zone 13 is EPSG 26913. The starter scripts accept zones 1 to 23, which covers every state and Puerto Rico.
2. In QGIS, set the project to that EPSG code and draw a 20 × 10 km rectangle over your area.
3. **Set `TOP` to a multiple of 10,000.** USGS one-meter tiles are 10 km squares on that grid, so one row of tiles then covers your window.
4. Set `WEST` to a multiple of 1,000. A multiple of 10,000 is better, because you then need only two tiles for each survey.

Check the choice:

- The whole canyon road and every trail you care about are inside.
- The window sits in one UTM zone.
- The trailheads people use most are not at the very edge. Trails are cut at the window.
- No ground is more than 100 m below sea level. The scripts stop if it is.

## Which end is the entrance?

Look at your main road. Note which end of it visitors arrive at: `west`, `east`, `north` or `south`. Mill Creek Canyon's entrance is at the west end. The route planner measures distances along the road from that end.

## Write your choices down once

Open `starter/area.py` in your copy. Set `WEST`, `TOP`, `EPSG` and `ENTRANCE` now. The other settings are for [page 5](05-terrain.md). Every starter script reads this one file.

## How map coordinates work

The atlas stores positions as meters from the northwest corner. `x` goes east and `y` goes **south**:

```text
x = easting - WEST
y = TOP - northing
```

A point 5 km east and 2 km south of the corner is `x = 5000, y = 2000`.

## Get the window in longitude and latitude

Most data searches want a bounding box in degrees. This prints west, south, east, north for your settings:

```sh
python starter/area.py
```

The Colorado Springs test area gives `-105.0576,38.7586,-104.8271,38.8488`.

Next: [Find your data](03-find-your-data.md)

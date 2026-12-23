# 6. Trails and profiles

**Required.** Put trails, a road and places on the terrain. At the end you can open your first map.

## Step 1. Check your files (required)

The `work/` folder should now hold:

| File | From |
|---|---|
| `dem5.tif` | [Page 5](05-terrain.md) |
| `trails.geojson` | [Page 3](03-find-your-data.md) |
| `roads.geojson` | Page 3, cleaned to one line |
| `places.csv` | Page 3 |
| `osm.geojson` | Page 3, strongly advised |
| `lakes.geojson`, `streams.geojson` | Page 3, if you have water to show |

## Step 2. Build the map (required)

Open `starter/make_base.py`. Set `WEST`, `TOP` and `EPSG` to the same values as before. If your trail fields are not called `trail_no` and `trail_name`, change `TRAIL_ID` and `TRAIL_NAME`. Then run:

```sh
python starter/make_base.py
node starter/check_first_map.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

The first command prints the number of trails, profiles and places. The second should say `First map passed`. Open <http://127.0.0.1:8765/> and look at your canyon.

You can run `make_base.py` again whenever the trails, road or places change. It replaces `public/data.js` and `public/relief.jpg`. **If you built the route planner, run [page 8](08-route-planner.md) again afterward.**

If it warns that the road is in several pieces, fix `roads.geojson` in QGIS before the route planner.

## Step 3. Review every trail (required)

Open each trail in the atlas and check:

1. **The line is in the right place.** Compare it with recent imagery and someone who knows the trail.
2. **The parts make sense.** A trail with a gap has several parts, each with its own profile. The atlas does not join them. A gap may be real, or a mistake in the source.
3. **The gain looks right.** Compare a known climb with a guidebook or GPS track.
4. **The trail is open to the public.** An inventory can list closed, planned or private routes. Remove those.
5. **The name is what visitors call it.** The script turns names into title case, which can spoil names such as "McDonald".

"Alignment uncertain" means fewer than 75 percent of the points are within 25 m of an OpenStreetMap path. Either source could be wrong. Agreement does not prove that a trail is open.

## How profiles are made

| Step | Rule |
|---|---|
| Spacing | A point at most every 10 m along the line |
| Height | Read from the 5 m grid, blended between the four nearest cells |
| Smoothing | A five-point average with weights 1, 2, 3, 2, 1 |
| Units | Distance in meters, height in whole feet |
| Length | Flat map length, not slope length |

Smoothing keeps small bumps from adding false climb. Gain and loss are still estimates. On the Millcreek trails, the starter script gave a total climb within 16 feet of the published one for all 54 trail records.

## Millcreek only

- The published map has 54 trail records with 65 profiles from three sources. Your counts will differ, and `tests/check.mjs` expects ours. [Testing](16-testing.md) explains what to change.
- `tools/trails.py` lines up Millcreek's trail points with three Millcreek files. You don't need it.
- Ski routes, the Bonneville Shoreline Trail, wilderness, watershed and city limits come from Millcreek sources. The starter script leaves them empty. [The swap list](22-swap-list.md) shows the fields if you want to add your own.
- The historic maps in the Archive tab were fitted by hand in GIS. The repository has the finished images only.

You now have a first map. To publish it, go to [Accessibility](14-accessibility.md), then pages 16 and 17. To add more, continue.

Next: [Forest](07-forest.md)

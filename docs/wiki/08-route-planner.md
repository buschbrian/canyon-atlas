# 8. Route planner

**Optional.** Visitors tap two or more points and get a route with distance, climb, time, tree cover, slope and sunlight. This step also makes the slope angle layer.

## Before you start

- [Forest](07-forest.md) is done. The planner reads `.lidar/forest/cover.npy` and `scanned.npy` from it.
- The road is one line. The script stops if it is in pieces.
- `GATE` in `starter/area.py` matches a place in `places.csv` exactly.

## Step 1. Build it

```sh
python -B tools/outdoors.py work
node starter/check_first_map.mjs
```

`work` is the folder that holds `dem5.tif`. The starter script changed this tool to read that file. The script writes `public/outdoors.js` and `public/slope.png`.

## Step 2. Check the entrance end

Distances along the road are measured from the entrance. You set that end as `ENTRANCE` in `starter/area.py` on [page 2](02-choose-your-area.md), and `new_area.py` passed it on. If `gateMile` in the next step is 0 or close to it, the end is probably wrong. To fix it after `new_area.py` has run, change `ENTRANCE`, then change this line in `tools/outdoors.py` to match and repeat page 6 step 2 and step 1 above:

| Entrance | The line |
|---|---|
| `west` | `if road.coords[0][0] > road.coords[-1][0]:` |
| `east` | `if road.coords[0][0] < road.coords[-1][0]:` |
| `north` | `if road.coords[0][1] > road.coords[-1][1]:` |
| `south` | `if road.coords[0][1] < road.coords[-1][1]:` |

## Step 3. Read the report

It prints one line with these parts, then a list of peak names, which is empty at first:

| Name | Meaning | What to do |
|---|---|---|
| `joins` | Places where trails were connected | Check that the number is sensible |
| `over15m` | Joins across a gap of 15 to 30 m | Check each on imagery or on foot |
| `notConnected` | Trail parts with no way to reach the road | Decide whether each is right |
| `gateMile` | Distance from the entrance to your `GATE` place | Compare with a real map. 0 usually means the road runs the wrong way |

Lines that meet within 15 m are joined. A line that ends within 30 m of another is joined and listed as a gap. Wider gaps are never joined.

In the Colorado test no trail part reached the road, so visitors could plan trail to trail but not from the road. In the Huntsville test most trail parts were cut off from the road in the same way. **The usual cause is a missing connector path, not a fault in the tool.** Add the missing piece to `trails.geojson` only when you know it exists and is open to the public. Then run page 6 step 2 and this page again.

## Step 4. Try it

Restart the preview and open **Plan → Build a route**. Tap a start and a destination. Check that:

- The route follows trails you would really use.
- The distance and climb are close to a known hike.
- Sunrise and sunset match a published table within a few minutes.
- A shared link opens the same route in a new tab.
- The GPX file opens in the right place in another map.

## Names on the map (optional)

`osm.py` puts the highest peaks, the largest lakes and named springs in `work/names.csv`. Edit that file to add or remove labels, then run `outdoors.py` again. Positions are in meters from the northwest corner:

```text
name,kind,x,y
Example Peak,peak,4827,3488
Example Pass,pass,10024,5488
```

Kinds are `peak`, `pass`, `lake`, `basin`, `spring` and `city`. The [USGS names service](https://www.usgs.gov/us-board-on-geographic-names) has official names. After the starter change, peak heights come from the map's cells and can read a little low, more so on a large map.

## How times are worked out

| Style | Rule |
|---|---|
| On foot | 30 minutes a mile plus 30 minutes for each 1,000 feet of climb |
| Ski tour | Munter method, 4 up and 10 down |
| Groomed ski | 6 up and 12 down. This is a Millcreek estimate |

Visitors can choose a relaxed, steady or quick pace. The starter script keeps walking only. A route can hold 30 stops, and trails that disagree with OpenStreetMap are used only when nothing better connects.

**Suggested trips.** The starter script leaves the list empty. To add some, fill `ideas` in `public/outings.js` with pairs of names that are on your map, and test each one. `tests/check.mjs` shows how Millcreek checks its list.

## Slope angle and avalanche terrain

The slope layer has classes of 25, 30, 35, 40 and 45 degrees and over, measured on the map's own cells, which are 5 m for Mill Creek. Averaging hides small cliffs. When cells are wider than 10 m, steep slopes would read too low, so `new_area.py` leaves the layer out and the planner says why.

**This layer is not a safety rating.** It does not show slopes above you that can slide onto a trail. Millcreek does not name ski lines or model where avalanches run, and hides trail suggestions from November through March. Keep it that way unless a qualified avalanche professional reviews your map. If almost nothing in your window is as steep as 25 degrees, `new_area.py` takes this layer, the slope row in the route chart and the avalanche text out. If your area is steep and has no snow, remove the text from `tripAvalanche` in `public/outings.js`.

Next: [LiDAR road ride](09-lidar-road-ride.md), or skip to [Live feeds](11-live-feeds.md)

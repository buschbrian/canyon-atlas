# 24. Starter scripts

These short scripts in the `starter/` folder point a copy of the atlas at your area. Millcreek does not use them for its own site.

**Edit one file:** `starter/area.py` holds the settings for your area. Every script reads it.

Run each script from the root of the repository, in this order:

| Order | Command | What it does | Page |
|---|---|---|---|
| 1 | `python starter/draw.py` | Opens a page where you draw your area, at any size | [2](02-choose-your-area.md) |
| 1a | `python starter/gather.py` | Downloads elevation, trails, water, OpenStreetMap and land managers for the whole area, then writes `work/area.md` | [3](03-find-your-data.md) |
| 2 | `python starter/osm.py get` | Gets the road, paths, parking, map names and, if you have none, trails from OpenStreetMap | [3](03-find-your-data.md) |
| 3 | `python starter/osm.py lines` | Puts agency trails on OpenStreetMap's lines where the names match. Advised | 3 |
| 4 | `python starter/new_area.py` | Points a fresh copy at your area and clears Millcreek's rules and data. **Run it once** | [5](05-terrain.md) |
| 5 | `python starter/make_base.py` | Builds the terrain, trails, profiles and places. Run it again after data changes | [6](06-trail-profiles.md) |
| 6 | `node starter/check_first_map.mjs` | Checks that your data fits the page. Run it after every change | 6 |
| 7 | `python -B starter/trees.py` | Decides how each kind of forest looks. Run it again after you edit its table | [7](07-forest.md) |
| 8 | `python -B starter/seasons.py` | Finds leaf, snow and dry grass dates from satellites, and turns seasons on | 7 |
| 9 | `python starter/weather.py "Place"` | Turns on National Weather Service forecasts | [11](11-live-feeds.md) |
| 10 | `python starter/snow.py` | Shows live snow depth. Western states and Alaska only | 11 |

Two more help along the way. `python starter/area.py` prints your window in longitude and latitude, for data searches by hand. `python starter/brief.py` writes `work/area.md` again. Run it after step 7 to add the forest.

Between 7 and 8, run `python -B tools/forest.py pack`. After 5 and 7, `python -B tools/outdoors.py work` builds the route planner on [page 8](08-route-planner.md).

`new_area.py` stops without changing anything if a line it expects is different. If that happens, start again from a fresh copy.

We tried them in Colorado, Utah and Montana, then in other parts of the country. [Page 27](27-other-states.md) lists what was tested where.

Back to the [start page](README.md)

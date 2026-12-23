# 24. Starter scripts

Four short scripts in the `starter/` folder point a copy of the atlas at your area. Millcreek does not use them for its own site. They were tested on December 23, 2026 on a canyon near Colorado Springs and on Ogden Canyon and Huntsville, Utah.

Run every script from the root of the repository:

| Order | Command | What it does | Page |
|---|---|---|---|
| 1 | `python starter/new_area.py` | Points a fresh copy at your area and clears Millcreek's rules and data. Run it once | [5](05-terrain.md) |
| 2 | `python starter/make_base.py` | Builds the terrain, trails, profiles and places. Run it again after data changes | [6](06-trail-profiles.md) |
| 3 | `node starter/check_first_map.mjs` | Checks that your data fits the page. Run it after every change | [6](06-trail-profiles.md) |
| 4 | `python -B starter/evt_codes.py` | Lists the vegetation types in your window | [7](07-forest.md) |

Edit only the block marked "Change these for your area". Both `new_area.py` and `make_base.py` have one, and `WEST`, `TOP` and `EPSG` must match.

`new_area.py` stops without changing anything if a line it expects is different. If that happens, start again from a fresh copy.

Back to the [start page](README.md)

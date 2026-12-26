# For AI agents working in this repository

A 3D recreation map made of static files, plus a guide to building one somewhere else. People follow the same guide you do: `docs/wiki/README.md`. This file tells you where to start, what to run and what never to do.

`public/` is the Mill Creek Canyon map. `examples/` holds test maps of other places, made with the guide. The website has no framework, packages, server program or build step. Building data needs Python packages, listed on page 4. Python writes data files, and the browser draws them.

## Pick your task

| The person wants | Read | Then change |
|---|---|---|
| A map of their own area | `docs/wiki/20-pitfalls.md`, then pages 2 to 6 in order. Have them draw the area first | A copy of this repository, not this one |
| A map outside Utah | `docs/wiki/27-other-states.md` first | `starter/area.py` in a copy |
| Trees on that map | `docs/wiki/07-forest.md` | `work/tree_groups.csv` |
| Fall colors, snow, tree shapes | `docs/wiki/25-trees-and-seasons.md` | `public/forest.js` |
| To use the trees or terrain in another program | `docs/wiki/26-file-formats.md` | Nothing here |
| Route planning or slope angle | `docs/wiki/08-route-planner.md` | `tools/outdoors.py` |
| Weather or other live data | `docs/wiki/11-live-feeds.md` | `public/app.js`, `public/conditions.js` |
| Closures, fees or dog rules | `docs/wiki/12-access-rules.md` | `public/access.js` for closures and fees. `dayRules` and `routeAdvice` in `public/app.js` for dogs and bikes |
| A quick picture of the whole project | `docs/wiki/00-visual-guide.md` | Nothing |
| To play with a test map | The `README.md` in `examples/huntsville/`, `examples/snowies/` or `examples/ocala/` | That folder |
| To add a test map to this repository | The notes at the top of `tools/add_example.py` | `examples/` |
| To find a fixed Millcreek value | `docs/wiki/22-swap-list.md` | As listed there |

Read `docs/wiki/23-not-verified.md` before you promise that a step works.

## Build a map of a new area

Work in a fresh copy. Setup is on page 4. Run everything from the repository root. Stop at the first check that fails.

| Step | Command | It worked if |
|---|---|---|
| 1 | `node tests/check.mjs` on the untouched copy | It ends with `Planning tools passed` |
| 2 | `python starter/draw.py` in the background. **Ask the person to open the page, draw their area and save it** | `work/area.geojson` exists. `python starter/area.py` prints four numbers, then the size, the detail and `Your area is` |
| 2a | If the person has their own trail file, save it as `work/trails.geojson` in longitude and latitude (page 3 converts GPX) and set `TRAIL_ID` and `TRAIL_NAME` in `starter/area.py` first. Then `python starter/gather.py` | It ends with `Wrote work/area.md`. If it names something to finish, wait a few minutes and run it again |
| 2b | **Read all of `work/area.md`.** Then fill in the rest of `starter/area.py` with the person (page 5) | You can say what is in the area, who manages it and which road people arrive on |
| 3 | `python starter/osm.py get` | It prints the road's length "as one line". If the road name is wrong, it lists the names to choose from |
| 3a | If you had agency trails, `python starter/osm.py lines` | It prints how many trails switched. Rows with an empty `use` column in `work/osm_matches.csv` are for the person |
| 3b | Write `work/places.csv` from `work/places_osm.csv` | The name in `GATE` is in it |
| 4 | Look at `work/dem5.tif` from step 2a. To choose other surveys, see page 5 | `gdalinfo -stats` shows the pixels and corner that `starter/area.py` prints, and 100 percent valid |
| 5 | `python starter/new_area.py` **once** | It prints `14 files changed`, or close to it |
| 6 | `python starter/make_base.py` | It prints counts of trails, profiles and places |
| 7 | `node starter/check_first_map.mjs` | `First map passed` |
| 8 | `python -B starter/trees.py`, then `python -B tools/forest.py pack` | It lists each kind of forest and its mix. The printed `trees` count is above zero |
| 8a | `python -B starter/seasons.py` | It ends with `Seasons are on`. Show the person the dates it printed. If it stops and asks for a fall date, ask the person, then set `COLOR` in `starter/area.py` |
| 8b | `python starter/brief.py` | `work/area.md` now lists what grows there |
| 9 | `python -B tools/outdoors.py work` | It prints one line with a `joins` count |
| 10 | Put `canopy.webp`, `slope.png`, `trees.bin` and `grove.bin` back in `offlineFiles` (page 15), then step 7 again | `First map passed`, with trail joins. It fails if you forgot one |
| 10a | `python starter/weather.py "Place name"`, if they want weather | `The Weather tab is on` |
| 10b | `python starter/snow.py`, in the West and Alaska | `Live snow depth is on the Weather tab` |
| 11 | `python3 -m http.server 8765 --bind 127.0.0.1 --directory public` | The map draws at <http://127.0.0.1:8765/> with no console errors. Opening the file directly does not work |

**Work from the whole area.** `work/area.md` describes everything inside the outline: land managers, roads, trails, water, places, military areas and forest. Take names, lengths and counts from it, not from memory. If it conflicts with what the person says, ask.

**Can't show the person a page?** Ask them for a GeoJSON or shapefile of their area, or the name of the park or forest whose boundary they want. Confirm the size in square miles before you go on. Don't make up an outline.

`new_area.py` edits exact text. If it stops, it changed nothing. Start from a fresh copy rather than loosening its checks.

If you rerun step 6, rerun step 9 too. Joins refer to trail points by position in a list.

`tests/check.mjs` expects Millcreek's data, so it fails on any other map. That is not a bug. Page 16 says how to adapt it.

## Facts that are easy to get wrong

- Positions are meters from the northwest corner. `x` goes east and `y` goes **south**: `x = easting - WEST`, `y = TOP - northing`.
- In `forest.js` and `app.js`, Three.js positions are `x - WIDE/2`, `HIGH/2 - y` and `(height - middle) * 1.45`. The middle is 2050 for Mill Creek, 2117 for Huntsville and 2126 for the Big Snowies. Flat areas use a larger number than 1.45, which `new_area.py` prints. Ocala uses 7.4 and a middle of 27.
- The map's size is the first line of `public/data.js`: `Area`, with a width, a height and a cell in meters. `forest.js` works out `WIDE`, `HIGH`, `CELL`, `STEP`, `COLS`, `ROWS`, `PX` and `PY` from it. Use those names instead of numbers. Mill Creek is 20 x 10 km with 5 m cells.
- A larger area has larger cells. Over 10 m there is no slope layer, and each drawn tree stands for many. Tell the person before they rely on it.
- After the outline changes, the downloads in `work/` are for the wrong area. `gather.py` stops and lists them. Start in a fresh copy, or ask the person before you move them.
- Terrain heights are whole meters on the Mill Creek, Huntsville and Big Snowies maps. Ocala and newer maps store tenths of a meter above −100 m. Read them with `elev(x, y)`. Trail profile heights are whole **feet**.
- Scripts load in the order listed in `index.html` and share global names. They are not modules, except `three-global.js`.
- Changing colors or dates in `forest.js` needs only a reload. Changing `work/tree_groups.csv` needs `trees.py`, then `forest.py pack`. Without that file, `forest.py` uses `TYPES`, which covers only the area near Salt Lake City.
- `forest.py pack` gives the same files every time from the same inputs. If its output changes, an input or the code changed.
- A file added to `public/` also has to be added to the allowed list in `tests/check.mjs`. If visitors need it offline, add it to `offlineFiles` in `public/flight.js`.

## Never

- Never invent or guess a closure, fee, permit, dog, bicycle or season rule. Each one needs an official source and the date it was checked. With no source, leave it out and link to the land manager.
- Never choose or change the outline of the area yourself.
- Never show or suggest trails in a military area from `work/area.md` until the person has checked with the land manager.
- Never call an estimated tree measured, or publish tree counts as an inventory.
- Never present the snow look as a snow report, or the slope layer as avalanche advice.
- Never turn on the avalanche.org feed without that organization's permission.
- Never publish the Mill Creek Canyon map from a copy. Its rules go out of date.
- Never add a trail connection because a route needs one. Add it only when the person confirms it exists and is open to the public.
- Never commit `.lidar/`, `work/`, passwords, tokens or personal information.
- Never use Millcreek's name or logo on another map.
- Never publish, push or deploy without the person's approval. In this repository, a change to `examples/` that reaches `main` goes live.

## Ask the person

These need local knowledge. Don't fill them in yourself:

- What area the map should cover, drawn with `starter/draw.py`
- Which trails are open to the public, and what visitors call them
- Where the entrance is, and whether cars are stopped for winter
- Whether the leaf and snow dates from `seasons.py` look right
- Whether the mix of trees in `work/tree_groups.csv` fits the local woods
- Who will keep the rules current
- Whether each data source allows reuse (`NOTICE.md` and page 19)

## Before you say it is done

```sh
node tests/check.mjs                      # for changes to this repository's own map
node starter/check_first_map.mjs          # for a new map in public/
python -B tests/check_drawn_area.py       # for changes to the scripts in starter/
```

For a test map, name its folder: `node starter/check_first_map.mjs examples/snowies`.

If you changed `leafYear`, `evergreen` or `snowYear` in `public/forest.js`, run `node docs/wiki/figures.mjs` to redraw the diagrams.

Neither check looks at the picture. Open the page at a wide and a phone width, try all four seasons and one route, and read the browser console. Report what you ran, what you saw and what you did not check.

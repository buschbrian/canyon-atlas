# For AI agents working in this repository

A 3D recreation map made of static files, plus a guide to building one somewhere else. People follow the same guide you do: `docs/wiki/README.md`. This file tells you where to start, what to run and what never to do.

`public/` is the Mill Creek Canyon map. `examples/huntsville/` is a second map made with the guide. The website has no framework, packages, server program or build step. Building data needs Python packages, listed on page 4. Python writes data files, and the browser draws them.

## Pick your task

| The person wants | Read | Then change |
|---|---|---|
| A map of their own area | `docs/wiki/20-pitfalls.md`, then pages 2 to 6 in order | A copy of this repository, not this one |
| Trees on that map | `docs/wiki/07-forest.md` | `TYPES` in `tools/forest.py` |
| Fall colors, snow, tree shapes | `docs/wiki/25-trees-and-seasons.md` | `public/forest.js` |
| To use the trees or terrain in another program | `docs/wiki/26-file-formats.md` | Nothing here |
| Route planning or slope angle | `docs/wiki/08-route-planner.md` | `tools/outdoors.py` |
| Weather or other live data | `docs/wiki/11-live-feeds.md` | `public/app.js`, `public/conditions.js` |
| Closures, fees or dog rules | `docs/wiki/12-access-rules.md` | `public/access.js` for closures and fees. `dayRules` and `routeAdvice` in `public/app.js` for dogs and bikes |
| A quick picture of the whole project | `docs/wiki/00-visual-guide.md` | Nothing |
| To play with the sandbox | `examples/huntsville/README.md` | `examples/huntsville/` |
| To find a fixed Millcreek value | `docs/wiki/22-swap-list.md` | As listed there |

Read `docs/wiki/23-not-verified.md` before you promise that a step works.

## Build a map of a new area

Work in a fresh copy. Setup is on page 4. Run everything from the repository root. Stop at the first check that fails.

| Step | Command | It worked if |
|---|---|---|
| 1 | `node tests/check.mjs` on the untouched copy | It ends with `Planning tools passed` |
| 2 | Choose `WEST`, `TOP` and `EPSG` (page 2) | The window is 20 x 10 km in one UTM zone, and `TOP` is a multiple of 10,000 |
| 3 | Collect the source files into `work/` (page 3) | Trails, one road line and `places.csv` are there |
| 4 | `gdalwarp ...` to `work/dem5.tif` (page 5) | `gdalinfo -stats` shows 4000 x 2000 cells, your corner and 100 percent valid |
| 5 | Edit the settings block, then `python starter/new_area.py` **once** | It prints `14 files changed`, or close to it |
| 6 | Set the same values, then `python starter/make_base.py` | It prints counts of trails, profiles and places |
| 7 | `node starter/check_first_map.mjs` | `First map passed` |
| 8 | Page 7 downloads, `python -B starter/evt_codes.py`, edit `TYPES`, then `python -B tools/forest.py pack` | The printed `trees` count is above zero. Then fix the "measured by LiDAR" wording (page 7, step 4) |
| 9 | `python -B tools/outdoors.py work` | It prints one line with a `joins` count |
| 10 | Put `canopy.webp`, `slope.png`, `trees.bin` and `grove.bin` back in `offlineFiles` (page 15), then step 7 again | `First map passed`, with trail joins. The check can't tell you if you forgot this |
| 11 | `python3 -m http.server 8765 --bind 127.0.0.1 --directory public` | The map draws at <http://127.0.0.1:8765/> with no console errors. Opening the file directly does not work |

`new_area.py` edits exact text. If it stops, it changed nothing. Start from a fresh copy rather than loosening its checks.

If you rerun step 6, rerun step 9 too. Joins refer to trail points by position in a list.

`tests/check.mjs` expects Millcreek's data, so it fails on any other map. That is not a bug. Page 16 says how to adapt it.

## Facts that are easy to get wrong

- Positions are meters from the northwest corner. `x` goes east and `y` goes **south**: `x = easting - WEST`, `y = TOP - northing`.
- In `forest.js` and `app.js`, Three.js positions are `x - 10000`, `5000 - y` and `(height - middle) * 1.45`. The middle is 2050 for Mill Creek and 2117 for Huntsville.
- The window size is fixed at 20 x 10 km. It is built into the mesh, the tree files, the camera and the tests.
- Terrain heights are whole meters. Trail profile heights are whole **feet**.
- Scripts load in the order listed in `index.html` and share global names. They are not modules, except `three-global.js`.
- Changing colors or dates in `forest.js` needs only a reload. Changing `TYPES` needs `forest.py pack`.
- `forest.py pack` gives the same files every time from the same inputs. If its output changes, an input or the code changed.
- A file added to `public/` also has to be added to the allowed list in `tests/check.mjs`. If visitors need it offline, add it to `offlineFiles` in `public/flight.js`.

## Never

- Never invent or guess a closure, fee, permit, dog, bicycle or season rule. Each one needs an official source and the date it was checked. With no source, leave it out and link to the land manager.
- Never call an estimated tree measured, or publish tree counts as an inventory.
- Never present the snow look as a snow report, or the slope layer as avalanche advice.
- Never turn on the avalanche.org feed without that organization's permission.
- Never publish the Mill Creek Canyon map from a copy. Its rules go out of date.
- Never add a trail connection because a route needs one. Add it only when the person confirms it exists and is open to the public.
- Never commit `.lidar/`, `work/`, passwords, tokens or personal information.
- Never use Millcreek's name or logo on another map.
- Never publish, push or deploy without the person's approval. In this repository, a change to `examples/huntsville/` that reaches `main` goes live.

## Ask the person

These need local knowledge. Don't fill them in yourself:

- Which trails are open to the public, and what visitors call them
- Where the entrance is, and whether cars are stopped for winter
- When leaves turn and where snow usually sits
- Who will keep the rules current
- Whether each data source allows reuse (`NOTICE.md` and page 19)

## Before you say it is done

```sh
node tests/check.mjs                      # for changes to this repository's own map
node starter/check_first_map.mjs          # for a new map in public/
```

For the sandbox, `check_first_map.mjs` reads a folder named `public`. Run it from a temporary folder that holds a copy of `examples/huntsville/` under that name.

If you changed `leafYear`, `evergreen` or `snowYear` in `public/forest.js`, run `node docs/wiki/figures.mjs` to redraw the diagrams.

Neither check looks at the picture. Open the page at a wide and a phone width, try all four seasons and one route, and read the browser console. Report what you ran, what you saw and what you did not check.

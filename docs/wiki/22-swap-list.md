# 22. Swap list

Every Millcreek-specific value we found, and how to change it. Search for the text shown, since line numbers move.

**Done by the starter script** means `starter/new_area.py` changes it for you, using your settings in `starter/area.py`.

## Position, time and terrain

| Value | Where | How to swap |
|---|---|---|
| Northwest corner `431000`, `4510000` | `public/conditions.js`, `tools/forest.py`, `tools/outdoors.py` | Done by the starter script |
| Size `20000`, `10000` and cell `5` | `Area` in `public/data.js`, `WIDTH, HEIGHT, CELL` in `tools/forest.py` and `tools/outdoors.py` | Done by the starter scripts, from the area you drew |
| The same corner | `tools/canyon.py`, `tools/trails.py` | By hand, for the LiDAR ride only |
| EPSG `26912` | `public/conditions.js`, `tools/forest.py` in `landfire()` | Done by the starter script |
| EPSG `26912` | `tools/forest.py` in `window()`, `tools/canyon.py`, `tools/detail.py` | By hand, for LiDAR only |
| Central meridian `-111` and `+111` | `public/conditions.js` | Done by the starter script |
| Middle height `2050` | `public/app.js`, `flight.js`, `forest.js`, `outings.js` | Done by the starter script |
| Time zone `America/Denver`, label `MT` | `public/app.js`, `public/conditions.js` | Done by the starter script |
| Sun position `40.692, -111.70` | `public/conditions.js` | Done by the starter script |
| Slope bands at 8,000 and 9,500 ft | `bands` in `public/conditions.js` | By hand, if you show the backcountry panel |

## Data

| Value | Where | How to swap |
|---|---|---|
| Terrain, trails, road, places | `public/data.js`, `public/relief.jpg` | `starter/make_base.py` |
| Trees and canopy | `trees.bin`, `grove.bin`, `canopy.webp` | [Page 7](07-forest.md) |
| Kinds of tree | `work/tree_groups.csv`, which replaces `TYPES` in `tools/forest.py` | `starter/trees.py`, then check it by hand |
| Slope, joins, peak names | `slope.png`, `outdoors.js`, `work/names.csv` | [Page 8](08-route-planner.md) |
| `Winter Gate` | `tools/outdoors.py`, `public/app.js`, `public/outings.js` | Done by the starter script with `GATE` |
| Leaf, grass and snow dates | `leafYear`, `dryYear`, `snowYear` in `public/forest.js` | `starter/seasons.py`, or by hand. Off until then |
| Date of the Fall button | `seasonDays` in `public/app.js` | `starter/seasons.py` |
| Tree names and evergreen colors | `forestKinds`, `evergreen` in `public/forest.js` | `starter/trees.py` |
| Which end of the road is the entrance | One line in `tools/outdoors.py` | Done by the starter script with `ENTRANCE` |
| Road LiDAR list | `public/route.js`, `tools/road.json`, `tools/canyon_laz.json` | [Page 9](09-lidar-road-ride.md). Emptied in `public/` |
| Five close-up scenes | `wasatch.json`, `booth.json`, `church.json`, `elbow.json`, `water.json`, `SITES` in `tools/detail.py` | Removed by the starter script |
| Historic maps | `early.jpg`, `late.jpg`, `print.jpg`, `eras` in `public/app.js` | Removed by the starter script |

## Optional layers in `data.js`

The starter script leaves these empty, except `lakes` and `streams` when you have them. All positions are atlas meters.

| Field | Shape |
|---|---|
| `cities`, `forest`, `wilderness`, `watershed`, `lakes` | A list of polygons. Each polygon is a list of rings, and each ring is a list of `[x, y]` |
| `streams`, `osmLines`, `wasatch` | A list of lines. Each line is a list of `[x, y]` |
| `upper` | One line: the road above the gate |
| `history`, `bstCodes`, `accessCodes` | Millcreek's old trail index and the Bonneville Shoreline Trail |
| `wilderness` and `watershed` on a trail | `""`, `"near"` or `"cross"` |

To fill one, add it to the `D` dictionary in `starter/make_base.py`, add its line back to `layers` in `public/app.js`, and turn it on in `visible`.

## Rules, words and links

| Value | Where | How to swap |
|---|---|---|
| Closures, fees, booth hours | `public/access.js` | Emptied by the starter script. [Page 12](12-access-rules.md) |
| Dog, bicycle and season rules | `dayRules`, `routeAdvice` in `public/app.js`, `tripRules` in `outings.js` | Replaced with "check with the land manager" |
| Entrance directions | `entrancePanel` in `public/app.js` | Emptied by the starter script |
| Picnic areas and group sites | `picnic`, `picnicText` in `public/app.js` | Emptied by the starter script |
| Trail lists for each activity | `localHikes`, `bikeRoutes`, `skiRoutes` in `public/app.js` | Hikes list every trail. The rest are empty |
| Suggested trips | `ideas` in `public/outings.js` | Emptied by the starter script |
| Links to agencies | `links` in `public/app.js` | All point to your `RULES` page until you add `links` in `access.js` |
| Title, header, footer, contact | `public/index.html`, `404.html` | Done by the starter script |
| Sources | `public/Sources.html` | Replaced with an outline. **You write it** |
| Icon | `public/icon.svg` | By hand |

## Feeds

| Value | Where | How to swap |
|---|---|---|
| Forecast office `SLC` and three points | `loadWeather`, `pointsWX` in `public/app.js` | `starter/weather.py`, [page 11](11-live-feeds.md) |
| Snow stations `1321:UT:SNTL`, `628:UT:SNTL` | `snowStations` in `public/conditions.js` | `starter/snow.py`, page 11 |
| Avalanche center `UAC`, zone `Salt Lake` | `dangerRating`, `loadWinter` in `public/conditions.js` | Page 11, with permission |
| Forest Service `MILLCREEK CANYON` | `loadWinter` in `public/conditions.js` | Page 11 |

## Tests, hosting and records

| Value | Where | How to swap |
|---|---|---|
| Counts, dates and known routes | `tests/check.mjs` | [Page 16](16-testing.md) |
| Feeds, county pages, web address | `tests/live.mjs`, `tests/county-pages.json` | Page 16 |
| Road length and stations | `tests/check_canyon.py`, `tests/corridor.mjs` | Page 9 |
| Site addresses | Repository variables `STAGING_URL` and `PRODUCTION_URL`, `tests/live.mjs` | [Page 17](17-hosting-and-releases.md) |
| Storage account `your-account` | `tools/canyon_mobile.py`, `tools/upload_road.sh`, `tests/corridor.mjs`, `tests/check.mjs`, `public/staticwebapp.config.json` | Pages 9 and 17 |
| Project description | `README.md` | Rewrite it for your city |

## Find what is left

```sh
grep -rnE "Mill ?creek|Mill Creek|Wasatch|Winter Gate|Salt Lake|Utah|Bonneville" public --include='*.js' --include='*.html'
```

Some matches are in hidden parts of the page. Clear every match that a visitor can reach before you publish.

Next: [Not verified](23-not-verified.md)

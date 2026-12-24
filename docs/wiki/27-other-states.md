# 27. Other states

**Read this if your place is outside Utah.** The atlas was made for one canyon near Salt Lake City. This page says what changes in other parts of the country, what the starter scripts handle and what they don't.

![Test maps in New Hampshire, Arkansas, Washington, California, Alaska and Hawaii, each on its own best color date](images/six-states.jpg)

*Six test maps made with the starter scripts and free national data. Every tree is estimated. Nobody has checked these trails, and these six maps are not published. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

## What changes, and what handles it

| What changes | Handled by |
|---|---|
| **Kinds of tree.** Maple, oak, larch, birch and tropical forest instead of aspen and fir | `starter/trees.py`, [page 7](07-forest.md) |
| **When leaves turn and snow falls** | `starter/seasons.py`, page 7 |
| **Who publishes trails.** 7 of the 16 places we checked have no Forest Service trails | `starter/osm.py`, [page 3](03-find-your-data.md) |
| **Which end of the road is the entrance** | `ENTRANCE` in `starter/area.py`, [page 2](02-choose-your-area.md) |
| **Map zone and position** | The outline from `starter/draw.py`, page 2 |
| **Time zone and sun** | `TIMEZONE` in `starter/area.py` |
| **Forecast office** | `starter/weather.py`, [page 11](11-live-feeds.md) |
| **Flat ground.** Small rises don't show, and slope angle means little | `starter/new_area.py` stretches heights and takes the slope layer out, [page 5](05-terrain.md) |
| **Elevation** | `starter/gather.py`. One-meter surveys where they exist, over the 10 m map of the whole country, [page 3](03-find-your-data.md) |
| **The word "canyon"** | `new_area.py` takes it out of the page |

## By region

**Northeast and Great Lakes.** Forests are blends of maple, birch, beech, spruce and hemlock. Many trails belong to state parks, so expect to start from OpenStreetMap and then compare with the park's own map.

**Southeast and Ozarks.** Mostly oak and hickory, which turn late and brown. Snow is rare or absent, and the script leaves it out by itself. If your area is steep, take the avalanche text out yourself ([page 8](08-route-planner.md)).

**Florida and the Gulf Coast.** [Try the Ocala map](https://buschbrian.github.io/canyon-atlas/ocala/) in Florida. The ground is nearly flat, so heights are stretched up to 8 times. Lakes and springs matter more than peaks, and they get labels. Most trees are pine and live oak, which stay green. NASA's leaf record doesn't work here, so you have to give the script a fall date ([page 7](07-forest.md#seasons-optional)). Palms are drawn as other trees.

**Northern Rockies and Northwest.** [Try the Big Snowies map](https://buschbrian.github.io/canyon-atlas/snowies/) in Montana. Larch turns gold among the evergreens in October. LANDFIRE doesn't say how much larch a stand holds, so the script assumes 15 percent in mixed conifer forest in the eastern Cascades and northern Rockies. Ask a forester, and correct it in `work/tree_groups.csv`.

**California and the Southwest.** Live oak stays green. Climbers' paths are often mapped with names. The script leaves out paths called "approach", "descent" or "scramble", which can be dangerous to follow, but look for others.

**Alaska.** Few one-meter tiles, so use the statewide 5 m elevation. Fall comes in mid-September. Forest cover is thin and shrubs cover much of the ground. They show as color, not as plants.

**Hawaii.** Trees stay green and there is no snow. Many "trails" on OpenStreetMap are dirt roads, and the script leaves those out. Names keep their Hawaiian marks. In `ROAD` you can type them or leave them out.

## How close are the dates?

The best color day comes from NASA's leaf record and the most common leafy trees in the window. We compared it with what travel and foliage guides say:

| Place | From the script | Guides say |
|---|---|---|
| Kancamagus Highway, New Hampshire | October 7 | October 1 to 15 |
| Buffalo River, Arkansas | October 28 | Late October to the first week of November |
| Eagle River, Alaska | September 18 | About September 10 to 20 |

These are typical dates from past years. Guides are rough too. **Ask someone who lives there.**

## What we tested

We checked elevation, forest types and Forest Service trails in 16 places: New Hampshire, Vermont, the Smoky Mountains, West Virginia, Arkansas, Minnesota, Michigan, Washington, Oregon, California, Arizona, New Mexico, Idaho, Wyoming, Alaska and Hawaii.

- **Trees.** The original list knew none of the forest types in 11 of the 16. Now every forest type in all 16 has a mix.
- **Whole maps.** We built seven, start to finish, with the trees, seasons, route planner and weather turned on:

| Test map | Zone | Entrance | Trails | Trees drawn |
|---|---|---|---|---|
| Kancamagus Highway, New Hampshire | 19 | East | 58, Forest Service | 1,456,892 |
| Buffalo River, Arkansas | 15 | North | 47, OpenStreetMap | 1,206,866 |
| Icicle Creek, Washington | 10 | East | 10, Forest Service | 538,389 |
| Yosemite Valley, California | 11 | West | 36, OpenStreetMap | 477,488 |
| Eagle River, Alaska | 6 | West | 32, OpenStreetMap | 209,405 |
| Waimea Canyon, Hawaii | 4 | South | 25, OpenStreetMap | 918,595 |
| Ocala National Forest, Florida | 17 | West | 11, Forest Service | 770,445 |

For the last six we took elevation from the USGS 3D Elevation Program's combined service instead of the tiles on [page 5](05-terrain.md), to save time. Its detail varies from place to place.

## What still needs you

- **Which trails are open.** No script can tell you.
- **Whether the forest looks right.** The mixes come from the names of forest types.
- **Places on the line between two map zones.** The script picks the zone at the middle of your area. We have not tried an area that crosses a line.
- **Desert plants, palms and mangroves.** They have no shape of their own.
- **Lowland snow.** The snow edge is a height. Where snow depends more on lakes or storms than on height, it can only be rough.

Back to the [start page](README.md)

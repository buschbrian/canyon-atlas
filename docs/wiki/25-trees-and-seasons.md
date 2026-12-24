# 25. How the trees and seasons are drawn

[Page 7](07-forest.md) puts trees on your map. This page explains how they get their shapes, colors and snow, so you can change the look or reuse it somewhere else.

![The same slopes in Mill Creek Canyon on January 20, May 15, July 15 and October 3](images/trees-four-seasons.jpg)

Nothing here is a photo or a video. The browser draws every tree from four numbers, and picks its color from the date on the page.

## The whole path

```mermaid
flowchart LR
  A[USGS LiDAR points] -->|find tree tops| D[tools/forest.py]
  B[LANDFIRE cover and height] -->|fill the rest| D
  C[LANDFIRE vegetation type] -->|name each tree's group| D
  D --> E[trees.bin and grove.bin<br>where each tree stands]
  D --> F[canopy.webp<br>gray crowns for the ground]
  E --> G[public/forest.js]
  F --> G
  H[Date on the page] -->|leaf color, grass and snow| G
  G --> I[The map]
```

Python does the slow work once, on your computer. The browser only draws.

## 1. Find or invent each tree

`tools/forest.py` makes one list from two sources.

**From LiDAR.** For each square meter it keeps the highest return, leaving out noise, bridges and buildings already labeled in the data. It subtracts the ground height, then removes smooth roofs and thin wires. A tree top is a spot taller than everything around it. A taller tree has to win over a wider circle, from 1.5 m for small trees to 4.2 m for trees of 25 m and more. That stops one big crown from counting as several trees. Crown width is measured outward in eight directions, until the height falls below 45 percent of the top.

**From LANDFIRE.** Where nothing was scanned, it lays out a 5 m grid, moves each point at random inside its square and keeps more of them where LANDFIRE maps denser cover. Heights vary around the mapped height.

**Every tree gets a group.** LiDAR gives shape but not species. The group comes from the LANDFIRE vegetation map under the tree. The lookup is shifted at random by several meters, so the edges of a stand don't show up as squares.

## 2. Pack a million trees into a small file

Each tree is one 32-bit number:

| Part | Bits | Detail |
|---|---|---|
| East and north | 10 + 10 | Half-meter steps inside a 512 m square |
| Height | 5 | Whole meters. Drawn from 2 to 33 m |
| Crown radius | 3 | Half-meter steps, 1 to 4.5 m |
| Group | 3 | Aspen, maple, conifer and so on |

Millcreek's 1,541,519 trees come to 5.3 MB. Two choices keep the page quick:

- **The order matters.** Within each square, trees are shuffled so that taller ones tend to come first. The browser can stop anywhere in the list and still have a fair-looking forest.
- **Most trees wait.** `trees.bin` holds the first 22 percent of every square and loads with the map. `grove.bin` holds the rest and loads when someone zooms in.

## 3. Paint the ground

![Four steps: relief picture, grass and canopy color, 3D trees, then snow](images/trees-layers.jpg)

The terrain is a mesh with one picture stretched over it. When the date changes, `paint()` in `public/app.js` and `paintForest()` in `public/forest.js` paint that picture again in this order:

1. **Relief.** `relief.jpg`, the shaded terrain from [page 5](05-terrain.md).
2. **Dry grass.** A tan tint from `dryYear`. It is strongest from late fall to early spring, nearly gone in May, and builds again through summer.
3. **Snow**, if the date has any.
4. **Canopy.** `canopy.webp` is a gray picture of the tree crowns. The browser multiplies it by the color of each tree group on that date. This is why a forest still looks full from far away, where only some of the trees are drawn.
5. **A light dusting** over the canopy, if there is snow.

The 3D trees then stand on top. The last panel shows a later date, so you can see the snow.

## 4. Draw the trees

![Close view of yellow aspen, red maple and green conifers](images/trees-close-up.jpg)

There are only two tree models, built in code in `treeShape()`:

| Shape | Used for | Triangles |
|---|---|---|
| Two stacked cones | Conifers, spruce and fir, pinyon and juniper | 14 |
| A rounded crown on a trunk | Aspen, maple, oak and other trees. Also pines in the South, made narrower | 33 |

The graphics card copies each shape many thousands of times in one go. This is called instancing. Each copy gets a position and one packed number, and a small program on the card, the shader, does the rest:

- turns the tree and changes its width a little, so no two look stamped
- sets its height, stretched 1.45 times. In flat country the terrain is stretched more than the trees
- looks up its group's color for the date, slightly lighter or darker for each tree
- narrows the crown when leaves are off
- lights it from the northwest, or from the real sun when **Sun and shade** is on
- whitens the top if there is snow

There are no image textures, and trees cast no shadows. That keeps the work light for small screens.

**It draws only what helps.** Zoomed out, it draws fewer and larger trees. Zoomed in, it draws all of them, up to about 150,000 in view, or 45,000 on a small screen. During a flyover, trees near the camera are all drawn and far ones thin out to 5 percent. A small screen draws 40 percent as many in a flyover.

**Trails stay readable.** Trail lines are drawn last. They show through trees but not through ridges.

## 5. Change color with the date

`leafYear` in `public/forest.js` is a short calendar for each group. This is aspen:

```js
2:[[1,'#a89f8e',.35],[128,'#a89f8e',.35],[148,'#96b862',.9],[185,'#7ba354',1],[250,'#8aa84d',1],[266,'#dcb035',1],[282,'#e3a526',.95],[300,'#bf9a4b',.5],[312,'#a89f8e',.35],[366,'#a89f8e',.35]],
```

![Bands of color for seven kinds of tree, January to December](images/season-colors.svg)

Each entry is a day of the year, a color and how full the leaves are, from 0 to 1. Day 266 is September 23, when these aspen turn gold. Day 312 is November 8, when they are bare. The browser blends between the two nearest entries, so any date works. Evergreens keep one color all year.

## 6. Add snow

`snowYear` holds two heights for each time of year: where snow usually starts on shaded slopes, and where it starts on sunny ones. In between, the browser uses the direction each slope faces. The edge fades over 160 m of height, and steep ground holds less white.

![Height of the snow edge on shaded and sunny slopes, January to December](images/snow-line.svg)

**This is a typical look, not a snow report.** Keep that sentence on your map.

## Make it your own

| To change | Edit in `public/forest.js` | Then |
|---|---|---|
| Fall colors or dates | `leafYear` | Reload |
| Evergreen colors | `evergreen` | Reload |
| When grass dries | `dryYear` | Reload |
| Snow line | `snowYear`, in meters | Reload |
| Tree shapes | `treeShape()` | Reload |
| Number of trees drawn | `budget` in `growMeshes()` | Test on an older phone |
| Which kinds of forest belong to a group | `work/tree_groups.csv` | Run `python -B starter/trees.py`, then `python -B tools/forest.py pack` |

### Outside the Utah mountains

`starter/trees.py` does this for you, for every forest type LANDFIRE maps in the United States. [Page 7](07-forest.md) has the steps. It works within the seven groups that the files have room for:

- **Each forest type gets a mix, not one group.** Real eastern forests are blends. To keep them from looking like confetti, trees are mixed in patches about 100 m across, and two trees in five differ from their patch.
- **Larch and bald cypress borrow the `small` group.** It is cone-shaped, and they need a cone that turns gold.
- **Live oak and tropical trees borrow `oak` or `leafy`,** with one green all year.
- **East of the Great Plains, maples turn a brighter red.**

Leaf dates keep the same shape as Millcreek's and move to your area's dates. NASA records six points in each year: first leaves, half out, full, first fading, half gone and bare. `starter/seasons.py` lines up each date in `leafYear` with the same point in your area's year.

Palms, saguaros and mangroves have no shape of their own yet. They would need one in `treeShape()`.

**Try it:** open the [Huntsville sandbox](https://buschbrian.github.io/canyon-atlas/), press the layers button and choose a season. All of its trees are estimated from LANDFIRE, so you can see how far the free national data goes.

## Where the other drawing steps are explained

| Part | Page |
|---|---|
| Terrain mesh and shaded relief | [5](05-terrain.md) |
| Trail profiles and the flyover path | [6](06-trail-profiles.md) |
| Slope angle colors | [8](08-route-planner.md) |
| The road ride, with real LiDAR points | [9](09-lidar-road-ride.md) |
| Roof models | [10](10-roofs.md) |
| The exact contents of every data file | [26](26-file-formats.md) |

## Limits

- A drawn tree is not a surveyed tree. Close crowns merge, and species is a guess from a 30 m map.
- Colors and dates are typical. They don't follow this year's weather.
- **Not verified:** nobody has checked the Wasatch dates against conditions near Huntsville. That sandbox was made before `seasons.py`. The [Big Snowies map](https://buschbrian.github.io/canyon-atlas/snowies/) has its own dates.

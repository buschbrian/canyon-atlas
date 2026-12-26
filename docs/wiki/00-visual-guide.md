# Visual guide

The whole project in pictures. Each section links to the page with the details.

![A year in Mill Creek Canyon. Snow melts, leaves come out, aspens turn gold and maples red, then snow returns](images/year-of-trees.gif)

*One year in Mill Creek Canyon, drawn by the map. Prefer a still picture? See the [four seasons](images/trees-four-seasons.jpg).*

## Find your way around the map

Open the [Huntsville sandbox](https://buschbrian.github.io/canyon-atlas/) and follow along. On a phone, the panel sits below the map.

![The sandbox with ten numbered parts](images/map-tour.jpg)

| | What it does |
|---|---|
| **1** | Switch between planning, trails, places, weather and land |
| **2** | Pick a date. Leaves, grass and snow change with it |
| **3** | Tap a start and an end to build a route |
| **4** | Save the map for places without signal |
| **5** | What this map is, and how to report a problem |
| **6** | Look straight down, or from the side |
| **7** | Open the map look box |
| **8** | Jump to a season |
| **9** | Show where you are |
| **10** | Zoom and turn the map |

**Try this first:** press **7**, then **Fall** and **Winter**.

## How a laser scan becomes a forest

![Measure with a laser, find the tree tops, look up the kind of tree, then draw it](images/points-to-trees.svg)

*A drawing to explain the idea, not real data.*

No scan of your area? The free national maps are enough. Every tree in the Huntsville sandbox is estimated that way. [Add trees to your map](07-forest.md)

## How the picture is built

![Relief picture, then grass and canopy color, then 3D trees, then snow on a later date](images/trees-layers.jpg)

1. **Shape of the ground**, shaded as if the sun were in the northwest.
2. **Color painted on the ground**, so forests look full from far away.
3. **Trees on top**, thousands of copies of two simple shapes.
4. **Snow**, when the date calls for it.

[How the trees and seasons are drawn](25-trees-and-seasons.md)

## How the date picks the color

![Bands of color for seven kinds of tree, January to December](images/season-colors.svg)

Aspens turn gold in late September. Maples go red a little earlier. Evergreens stay the same all year. You can change the colors and dates in a few small tables. [Change the colors](25-trees-and-seasons.md#5-change-color-with-the-date)

![Height of the snow edge on shaded and sunny slopes, January to December](images/snow-line.svg)

Snow lasts longer on slopes that face away from the sun. These are typical dates for the mountains near Salt Lake City, **not a snow report**.

## It works in other places too

![Test maps in New Hampshire, Arkansas, Washington, California, Alaska and Hawaii](images/six-states.jpg)

*Test maps made from free national data. Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

The scripts look up which trees grow in your area, when their leaves turn and where snow usually lies. [What changes in other states](27-other-states.md)

## Build one for your place

![A first map with terrain and trails, a planning map with trees, and a LiDAR edition with houses and trees along the road](images/three-editions.jpg)

| | First map | Planning map | LiDAR edition |
|---|---|---|---|
| **You get** | 3D ground, trails, parking and a flyover | Trees, seasons, routes, weather and rules | A ride along the road through scanned trees and roofs |
| **You need** | Elevation, trails, a road and a list of places | Free national tree maps, and someone to check the rules | Dense laser scans, about 100 GB of space and someone who can edit Python |
| **How hard** | Start here | A few more steps | Much harder |
| **Follow** | [Pages 1 to 6](README.md#the-pages-in-order), then [14](14-accessibility.md), [16](16-testing.md), [17](17-hosting-and-releases.md) and [19](19-licenses.md) | Add [7](07-forest.md), [8](08-route-planner.md), [11](11-live-feeds.md), [12](12-access-rules.md), [15](15-offline-use.md) and [18](18-upkeep.md) | Add [9](09-lidar-road-ride.md) and [10](10-roofs.md) |

The computer does its part of a first map in under a minute. **Checking the trails and rules takes people much longer.** [Cost and effort](01-cost-and-effort.md)

1. [Install the tools](04-setup.md).
2. [Draw your area](02-choose-your-area.md), at any size up to about 83 x 83 km.
3. [Find and download](03-find-your-data.md) elevation and trails.
4. [Copy the code](04-setup.md) and [run the starter scripts](24-starter-scripts.md).
5. Check every trail with someone local.
6. [Add trees](07-forest.md) and [seasons](25-trees-and-seasons.md).
7. [Test](16-testing.md) and [publish](17-hosting-and-releases.md).

Ready? [Start with page 1](01-cost-and-effort.md), or [see all the pages](README.md).

---

The diagrams on this page come from the map's own color and snow tables. If you change those in `public/forest.js`, redraw them with `node docs/wiki/figures.mjs`.

# Ocala National Forest test map

A test map of part of a national forest in central Florida, built on December 23, 2026 with the [starter scripts](../../docs/wiki/24-starter-scripts.md). It is here to play with, and to show what the guide does where the ground is nearly flat.

**Open it: <https://buschbrian.github.io/canyon-atlas/ocala/>**

![The map on November 25, with Lake George, labeled springs and orange and red trees along the creeks](../../docs/wiki/images/ocala-fall.jpg)

*Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

It is not an official map. Nobody has checked the trails, parking or rules on the ground. Do not plan a trip with it.

## What to look at

- **Stretched heights.** The highest ground is only about 177 feet above the lowest. Heights are stretched 7.4 times, so the old sand dunes show
- **A flyover.** Open a trail and press **Fly this trail**. Flyovers use nearly true heights, so you see how flat it really is
- **Springs and lakes.** They have labels, because there are no peaks
- **Late fall.** The color comes around November 25, mostly along the creeks and Lake George. Pines and live oaks stay green
- **The route planner.** Open a trail and choose "Plan with this"

It has no snow, slope layer, local rules or road LiDAR.

## What we fixed by hand

- **The fall date.** NASA's leaf record had half the leaves gone by September 1, which is far too early. Travel and news guides put the color from mid-November to early December, so we set November 25. Nobody there has checked it
- **Trail names.** We wrote out the Forest Service's short names
- **Labels.** We took out one small spring whose label covered Silver Glen Springs

Three short trails run well away from any path on OpenStreetMap. The map draws them in brown as "Check alignment".

## Change it

From the root of this repository:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory examples/ocala
```

Open <http://127.0.0.1:8766/>. When a change to this folder reaches `main`, GitHub publishes it at the address above.

Data credits are on the [sources page](https://buschbrian.github.io/canyon-atlas/ocala/Sources.html) and in the [notice](../../NOTICE.md).

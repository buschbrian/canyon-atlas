# Ogden Canyon and Huntsville sandbox

A second map, built on December 23, 2026 by following the [wiki](../../docs/wiki/README.md) in a new place. It is here to play with.

**Open it: <https://buschbrian.github.io/canyon-atlas/>**

It is not an official map. Nobody has checked the trails, parking or rules on the ground, and some trails may be private. Do not plan a trip with it.

## What works

- The 3D terrain, trails, trailheads, trees and slope layer
- Leaf, grass and snow colors that follow the date. The dates come from Mill Creek Canyon and have not been checked here. [How it works](../../docs/wiki/25-trees-and-seasons.md)
- National Weather Service forecasts and alerts
- The route planner, from trail to trail. Most trails here do not connect to the road in the source data, so most routes from the road do not work
- Saving the map for offline use

It has no road LiDAR, local rules, snow readings or avalanche rating.

## Change it

From the root of this repository:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory examples/huntsville
```

Open <http://127.0.0.1:8766/>. When a change to this folder reaches `main`, GitHub publishes it at the address above. The other [test maps](../../README.md#test-maps) sit in folders below that address, so `sw.js` here leaves them alone.

Data credits are on the [sources page](https://buschbrian.github.io/canyon-atlas/Sources.html) and in the [notice](../../NOTICE.md).

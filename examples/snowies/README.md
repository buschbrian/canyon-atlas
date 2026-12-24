# Big Snowy Mountains test map

A test map of a small range in central Montana, built on December 23, 2026 with the [starter scripts](../../docs/wiki/24-starter-scripts.md). It is here to play with.

**Open it: <https://buschbrian.github.io/canyon-atlas/snowies/>**

![The map on September 22, with red brush on the slopes and evergreens below the bare crest](../../docs/wiki/images/snowies-fall.jpg)

*Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).*

It is not an official map. Nobody has checked the trails, parking or rules on the ground. Do not plan a trip with it.

## What to look at

- **Two sources for one trail.** Ten of the 26 trails follow OpenStreetMap for all or part of the way. The rest use Forest Service lines, which can sit well away from the real trail. Each trail's page says which
- **Local seasons.** Leaf, snow and dry grass dates come from satellite records of this range. Drag the date through May or September
- **Brush in fall.** Leafy shrubs show as color on the ground. They are not drawn as plants
- **Live snow depth.** The Weather tab reads the snow station at Crystal Lake
- **The route planner.** Open a trail and choose "Plan with this"

It has no local rules, road LiDAR or avalanche rating.

## What we fixed by hand

The scripts matched trails to OpenStreetMap by name or number. We then checked each match and joined lines from both sources where OpenStreetMap covers only part of a trail.

The snow edge comes from open ground. The Crystal Lake station usually keeps snow about two weeks longer than the map shows.

## Change it

From the root of this repository:

```sh
python3 -m http.server 8766 --bind 127.0.0.1 --directory examples/snowies
```

Open <http://127.0.0.1:8766/>. When a change to this folder reaches `main`, GitHub publishes it at the address above.

Data credits are on the [sources page](https://buschbrian.github.io/canyon-atlas/snowies/Sources.html) and in the [notice](../../NOTICE.md).

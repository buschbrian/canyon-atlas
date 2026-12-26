# Canyon recreation atlas

A 3D recreation map of Mill Creek Canyon near Millcreek, Utah, with a guide to building one for your own canyon, park or trail system.

**This is a sandbox.** Try things, copy it, break it. [Open the Huntsville test map](https://buschbrian.github.io/canyon-atlas/) to see what the guide makes. It is not for trip planning.

![The same slopes in Mill Creek Canyon on January 20, May 15, July 15 and October 3](docs/wiki/images/trees-four-seasons.jpg)

The trees change with the date, and the scripts look up which trees grow in your area. [Test maps from New Hampshire to Hawaii](docs/wiki/27-other-states.md).

**Draw your own area, at any size.** Run `python starter/draw.py`, draw a shape or click a park or forest, and the scripts work out the rest. [How it works](docs/wiki/02-choose-your-area.md).

**[See it all in the visual guide](docs/wiki/00-visual-guide.md)**, or read [how the trees are drawn](docs/wiki/25-trees-and-seasons.md).

**Start with the [wiki](docs/wiki/README.md).** It is written for a GIS analyst. You do not need to know web development.

**Using an AI agent?** [AGENTS.md](AGENTS.md) gives it the steps, checks and limits. `starter/gather.py` writes it a summary of everything inside your area, so it knows the place before it starts. [File formats](docs/wiki/26-file-formats.md) describes every data file.

## What is here

| Folder | What it holds |
|---|---|
| `docs/wiki/` | A visual guide and 27 numbered pages |
| `starter/` | Scripts that point a copy at your area, in any state |
| `public/` | The Mill Creek Canyon map, as a working example |
| `examples/` | [Test maps](#test-maps) of other places, made with the guide |
| `tools/`, `tests/` | The scripts that build and check the map data |
| `docs/lidar-build-notes.md` | Detailed notes on Millcreek's LiDAR builds |

## Test maps

Open one and play with it. They are not official, and nobody has checked their trails. Do not plan a trip with them.

| Map | What it shows |
|---|---|
| [Ogden Canyon and Huntsville, Utah](https://buschbrian.github.io/canyon-atlas/) | The first copy. It uses the Mill Creek leaf and snow dates. [Notes](examples/huntsville/README.md) |
| [Big Snowy Mountains, Montana](https://buschbrian.github.io/canyon-atlas/snowies/) | Local leaf and snow dates, fall brush and live snow depth. [Notes](examples/snowies/README.md) |
| [Ocala National Forest, Florida](https://buschbrian.github.io/canyon-atlas/ocala/) | Nearly flat ground, springs, and fall color in late November. [Notes](examples/ocala/README.md) |

## See the example

You need Node.js 22 or newer and Python 3.

```sh
node tests/check.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

Open <http://127.0.0.1:8765/>.

**Do not publish the Mill Creek Canyon map as it is.** Its closures, fees and dog and bicycle rules were checked on the date shown in the map and go out of date. Visitors to the canyon should use the City's own site.

## What differs from Millcreek's site

- The avalanche danger rating is off. avalanche.org asks for permission before its data feed is used.
- The road LiDAR files are not included, so the full ride along the road does not load. Five sample scenes are included.
- Release and storage addresses are examples. Millcreek's deploy steps stay off until you set your own. Only the test maps are published from here.
- The example page still links to the City's public map and privacy page. The starter script removes both.

## License

The code, the wiki and the starter scripts are under the [MIT License](LICENSE). Data, Three.js and the City's name and logo are not covered. See [NOTICE](NOTICE.md).

## Support

Shared as is. The City of Millcreek can't promise help, updates or fixes.

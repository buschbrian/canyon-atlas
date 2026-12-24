# Build a canyon recreation atlas

This wiki shows how to build a 3D recreation map like the Mill Creek Canyon atlas for a canyon, park or trail system near you. It is written for a GIS analyst. You need to be comfortable with coordinate systems, rasters and running a command in a terminal. You don't need to know web development.

The atlas is a folder of plain files that any web host can serve. It has no database, no server program and no build step. Python scripts turn public GIS data into those files, and the browser draws the map.

![The same slopes in Mill Creek Canyon on January 20, May 15, July 15 and October 3](images/trees-four-seasons.jpg)

**New here? Start with the [visual guide](00-visual-guide.md).** It shows the whole project in pictures.

Here for the trees? Go to [how the trees and seasons are drawn](25-trees-and-seasons.md).

Outside Utah? [Other states](27-other-states.md) shows test maps from New Hampshire to Hawaii.

> **Before you start.** The code, this wiki and the starter scripts are free to reuse under the MIT License. The map data keeps its own terms. See [Licenses](19-licenses.md).

## What you can build

| Edition | What visitors get | Pages to follow |
|---|---|---|
| **First map** | 3D terrain, trails with elevation profiles, parking, a trail flyover and GPX download | 1 to 6, then 14, 16, 17 and 19 |
| **Planning map** | The first map plus trees, slope angle, a route planner, weather, dated access rules and an offline copy | Add 7, 8, 11, 12, 15 and 18 |
| **LiDAR edition** | The planning map plus a 3D ride along the canyon road through measured trees and modeled roofs | Add 9 and 10 |

Build them in that order. Each one is useful by itself, and each depends on the one before it.

## The pages, in order

| Page | Step | Needed? |
|---|---|---|
| [1. Cost and effort](01-cost-and-effort.md) | Decide which edition you can support | Required |
| [2. Choose your area](02-choose-your-area.md) | Pick a 20 × 10 km window | Required |
| [3. Find your data](03-find-your-data.md) | Check that elevation, trails and a road exist | Required |
| [4. Setup](04-setup.md) | Install the tools (do this part before page 2), then copy the code | Required |
| [5. Terrain](05-terrain.md) | Make the elevation grid and point the atlas at your area | Required |
| [6. Trails and profiles](06-trail-profiles.md) | Add trails, a road and places, then see your first map | Required |
| [7. Forest](07-forest.md) | Draw trees | Optional. The route planner needs it |
| [8. Route planner](08-route-planner.md) | Join trails into routes and add slope angle | Optional |
| [9. LiDAR road ride](09-lidar-road-ride.md) | Build the 3D ride along the road | Optional, and the hardest step |
| [10. Roofs](10-roofs.md) | Model buildings beside the road | Optional. Part of step 9 |
| [11. Live feeds](11-live-feeds.md) | Weather, snow, avalanche and site status | Optional |
| [12. Access rules](12-access-rules.md) | Closures, fees and rules with dates and sources | Required if you state any rule |
| [13. Design](13-design.md) | Name, colors and layout | Required for the name, optional beyond it |
| [14. Accessibility](14-accessibility.md) | Keyboard, screen reader and contrast checks | Required |
| [15. Offline use](15-offline-use.md) | A saved copy for places without signal | Optional |
| [16. Testing](16-testing.md) | Checks before every release | Required |
| [17. Hosting and releases](17-hosting-and-releases.md) | Publish, promote and roll back | Required |
| [18. Upkeep](18-upkeep.md) | Who checks what, and when | Required |
| [19. Licenses](19-licenses.md) | Credit and permissions | Required |
| [20. Pitfalls](20-pitfalls.md) | Problems we met, and how to spot them | Read before step 5 |
| [21. Glossary](21-glossary.md) | Terms used here | Reference |
| [22. Swap list](22-swap-list.md) | Every Millcreek-specific value and where it lives | Reference |
| [23. Not verified](23-not-verified.md) | What we did not test | Read before you rely on a step |
| [24. Starter scripts](24-starter-scripts.md) | What each file in `starter/` does, in order | Used in steps 2 to 11 |
| [25. Trees and seasons](25-trees-and-seasons.md) | How the trees, fall colors and snow are drawn | Read after step 7 to change the look |
| [26. File formats](26-file-formats.md) | The exact contents of every data file, with code to read the trees | Reference |
| [27. Other states](27-other-states.md) | What changes outside Utah, and where we tested | Read it before step 2 |

## Working with an AI agent

Point it at [`AGENTS.md`](../../AGENTS.md) in the top folder. It lists the steps, the check that proves each one worked, and what the agent must ask you instead of guessing. Trails, access rules and local dates still need a person who knows the place.

## How to read these pages

- **Required** and **Optional** mark each step.
- **Millcreek only** marks a value or rule that is true in our canyon and probably wrong in yours. It says how to swap it.
- **Not verified** marks something we did not test. All of these are collected on [page 23](23-not-verified.md).
- Commands are for macOS or Linux and run from the root of the repository copy unless a step says otherwise. On Windows, use WSL.
- Numbers come from the code and its reports in December 2026. If the code differs, trust the code. Commit `3f442d2` on some pages is in Millcreek's own repository, not this one.

## How we checked the steps

We tested the starter path (steps 2 to 8, using LANDFIRE trees) by building maps near Colorado Springs and of Ogden Canyon and Huntsville, Utah. Weather, one sample access rule, the flyover and the offline copy also worked there. We then rewrote the scripts for other parts of the country and built six more test maps with them, from New Hampshire to Hawaii. [Page 27](27-other-states.md) lists them.

We did not rebuild the LiDAR ride for a second place. Steps 9 and 10 describe what the Millcreek tools do and what you would have to change.

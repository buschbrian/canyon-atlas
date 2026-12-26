# 23. Not verified

What we did not test, or could not confirm. If you try one of these, add what you learned.

## Not tested

| Topic | What is uncertain | Page |
|---|---|---|
| A second LiDAR ride | Nobody has adapted the `canyon` tools to another road. More fixed values may turn up | [9](09-lidar-road-ride.md) |
| LiDAR trees elsewhere | The scan was not run for a second area | [7](07-forest.md) |
| Areas across a map zone line | The scripts use the zone at the middle of the area. We did not build a map that crosses a line | [2](02-choose-your-area.md) |
| Large maps on a phone | We used a laptop at phone size, not a phone. A large map is a bigger download | 2 |
| Drawing with a keyboard | The buttons, search, files and Save work with a keyboard. Placing corners needs a mouse or a finger. Open a GeoJSON file instead | 2 |
| Drawing in Alaska, Hawaii and Puerto Rico | The drawing page accepts them. We did not download data for one | 2 |
| Ground well below sea level | The scripts accept ground down to 100 m below. We tried 0.2 m below in Florida, and a made-up surface down to 20 m below | [5](05-terrain.md) |
| Fall color in Florida | The date on the test map comes from travel and news guides, not from anyone there | [7](07-forest.md) |
| Tree mixes outside Utah | They come from the names of forest types. No forester has looked at them | [27](27-other-states.md) |
| Alaska's 5 m elevation tiles | We found them in the search. The test map used the combined USGS service instead | [3](03-find-your-data.md) |
| An entrance at the east end, for the LiDAR ride | The same change worked in the route planner. We did not run it in `canyon.py` | 9 |
| Leaf, grass and snow dates near Huntsville | The sandbox uses the Mill Creek dates | [25](25-trees-and-seasons.md) |
| Snow dates from satellites | Compared with one hand-made table and one snow station. Good for open ground, short for forest | [7](07-forest.md) |
| Routes from a road to a trail | They worked in Millcreek and New Hampshire. Near Colorado Springs no trail met the road line, and near Huntsville most did not | [8](08-route-planner.md) |
| The `conda` command | Millcreek uses another Python setup | [4](04-setup.md) |
| Windows | Everything ran on a Mac. WSL should work | 4 |
| Building CFTree | We did not compile it again | 9 |
| Outline download script | Written from the build notes and not run | [10](10-roofs.md) |
| Roofs without city models | The change is described and not tested | 10 |
| Avalanche and Forest Service feeds elsewhere | We did not turn these on in a test area | [11](11-live-feeds.md) |
| Live snow depth outside Montana | `snow.py` found stations in Washington and Alaska too. We looked at the finished page only in Montana | 11 |
| Shrub colors | They come from LANDFIRE's names. Only the Big Snowies map has been drawn with them | [7](07-forest.md) |
| Hosts other than Azure | The test maps run on GitHub Pages. We tried no others | [17](17-hosting-and-releases.md) |
| Offline copy on a phone | On a laptop, the test atlas opened from its saved copy with the server stopped. We did not use a phone | [15](15-offline-use.md) |
| Accessibility by a person | Only one automated check was run | [14](14-accessibility.md) |

## Not confirmed

| Topic | What we know |
|---|---|
| **Permission for the avalanche.org API** | Its site asks for it. The feed is off in this copy |
| How the first terrain and profiles were made | The original scripts are not in the repository. We matched the results closely. See [page 5](05-terrain.md) |
| How the historic maps were fitted | Described on the Sources page, with no script |
| Staff time | No record. The Git dates cover five days and leave out earlier work |
| LiDAR build times | Taken from file timestamps on one computer |
| Prices and plan limits | Read on December 23, 2026. They change |
| Road files | The finished files for the Millcreek ride are not in this copy. Page 9 says how to build your own |
| Data license terms | Only OpenStreetMap and avalanche.org were read for this wiki |

Next: [Starter scripts](24-starter-scripts.md)

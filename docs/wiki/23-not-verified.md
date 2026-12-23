# 23. Not verified

What we did not test, or could not confirm. If you try one of these, add what you learned.

## Not tested

| Topic | What is uncertain | Page |
|---|---|---|
| A second LiDAR ride | Nobody has adapted the `canyon` tools to another road. More fixed values may turn up | [9](09-lidar-road-ride.md) |
| LiDAR trees elsewhere | The scan was not run for a second area | [7](07-forest.md) |
| A low or coastal area | The test area is between 1,799 and 4,304 m. The starter path has no lower limit above sea level, but we did not try one | [5](05-terrain.md) |
| Zones other than 12 and 13 | The formula covers UTM zones 4 to 19. We checked positions against pyproj in 12 and 13 | [2](02-choose-your-area.md) |
| An entrance at the east end, for the LiDAR ride | The same change worked in the route planner. We did not run it in `canyon.py` | 9 |
| Leaf, grass and snow dates near Huntsville | The sandbox uses the Mill Creek dates | [25](25-trees-and-seasons.md) |
| Routes from a road to a trail in the test areas | No trail near Colorado Springs met the road line, and most near Huntsville did not. Trail to trail routes worked. Road routes work in Millcreek | [8](08-route-planner.md) |
| The `conda` command | Millcreek uses another Python setup | [4](04-setup.md) |
| Windows | Everything ran on a Mac. WSL should work | 4 |
| Building CFTree | We did not compile it again | 9 |
| Outline download script | Written from the build notes and not run | [10](10-roofs.md) |
| Roofs without city models | The change is described and not tested | 10 |
| Snow, avalanche and Forest Service feeds elsewhere | We checked that the station list answers. We did not turn these on in the test area | [11](11-live-feeds.md) |
| Hosts other than Azure | We did not publish the test atlas anywhere | [17](17-hosting-and-releases.md) |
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

# 20. Pitfalls

Read this before step 5. Each one cost us time or could mislead a visitor.

## Data and coordinates

| Trap | How to notice | What to do |
|---|---|---|
| `y` goes **south** in atlas coordinates | Places are mirrored north to south | Use `y = TOP - northing` |
| Longitude and latitude swapped | Everything is "outside the window" | GeoJSON and `places.csv` put longitude first. The weather service puts latitude first |
| The LiDAR tools drop ground below 1,000 m, and above 3,700 m in `forest.py` or 3,400 m in `canyon.py` | Your valley is empty | Change the limits in both files. The starter path does not have this limit |
| Holes in the elevation | `make_base.py` stops, or a pit appears | Add another survey, then fill only small holes |
| Two surveys meet with a step | A straight line across the hillshade | Change the order, or accept it and say so |
| Two versions of NAD83, 26912 and 6341 | Rarely visible. The LiDAR tools use both | Do not mix them without a check |
| Trails without IDs | One huge trail called "None" | Give every line an ID |
| A place name differs from `GATE` | `outdoors.py` stops with `StopIteration` | Match the spelling exactly |
| Heights are feet in profiles and meters in the mesh | Climb is off by a factor of three | Keep the units on [page 6](06-trail-profiles.md) |

## Trails and routes

- **A line in an inventory is not permission to walk there.**
- **The road must be one line.** A loop or divided section breaks it into pieces.
- **The wrong `ENTRANCE`** makes the gate and distances run backward. See [page 8](08-route-planner.md).
- **A road that leaves the window and comes back** breaks into pieces. `osm.py` keeps the longest one. Move the window if you need the rest.
- **Trails that look joined may not be.** Zoom in. The tool lists gaps up to 30 m and never joins wider ones.
- **A match with OpenStreetMap proves little.** Both may have copied the same old map, or the nearby path may be a different one.
- **Run the planner again after every trail change.** It stores its own copy of the trail points. If you forget, routes go wrong with no error.

## Forest

- **The table of tree groups comes from names, not from a survey.** `trees.py` makes a first guess for every forest type. Have someone local look at it.
- **Skip `trees.py` and most forests stay bare.** `forest.py` by itself knows only the types near Salt Lake City. In 11 of 16 places we checked, that was no trees at all.
- The snow line from satellites is for open ground. Shaded forest keeps snow longer.

## Feeds and rules

- **A feed can be up and still be wrong.** Check the time in the data, not only that it answered.
- Snow stations report in Pacific standard time all year.
- Avalanche times come without a time zone. They are UTC.
- The Forest Service site list can lag behind a new order.
- The Forest Service website turns away automated visits. A person has to read its alerts page.
- Do not call avalanche.org without [permission](11-live-feeds.md).

## Page and hosting

- **Everything in `public/` is public,** even a file nothing links to.
- Double-clicking `index.html` does not work. Use the preview server.
- A new outside address must be added to `connect-src`. If you forget, it works in the preview and fails on the real site.
- One missing name in the offline list makes **Save map** fail.
- Location works only on `https://`.
- If you see an old page, check whether you saved it for offline use. Choose **Remove** and reload.
- Release road LiDAR files before the page that needs them. Ours answered "not found" until we uploaded them.
- Copying `public/` into a LiDAR package makes a second copy that goes out of date. Export again after page changes.

## Working habits

- Change `work/` files and rebuild. Do not edit `data.js` by hand.
- Keep the elevation tile names, dates and links. A year later you won't remember them.
- Do not turn off a failing check to finish. Decide whether the check or the map is wrong.
- If AI tools help you, check their numbers and sources the way you would check a new colleague's. Never let a tool write an access rule that nobody has read.

Next: [Glossary](21-glossary.md)

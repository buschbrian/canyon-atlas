# 16. Testing

**Required.** Check the data, the page and the published site before every release.

## The four checks

| Check | What it looks at | When |
|---|---|---|
| `node starter/check_first_map.mjs` | Your data fits the page and the offline list is complete | After every data change, until you have your own `check.mjs` |
| `node tests/check.mjs` | The full Millcreek check: files, dates, rules, routes, sun, feeds, trees, offline copy | After you adapt it |
| `node tests/live.mjs` | Feeds, county pages and the review date, over the internet | Weekly, after you adapt it |
| A person with a browser | Everything a script can't judge | Every release |

If you change `starter/draw.py`, `gather.py` or another script that reads the drawn area, run `python -B tests/check_drawn_area.py`. It builds a small made-up map in a temporary folder and downloads nothing.

The LiDAR ride has two more, `tests/check_canyon.py` and `tests/corridor.mjs`. See [page 9](09-lidar-road-ride.md).

## Your first test run

`tests/check.mjs` **will fail on your map**, because it expects Millcreek's files and counts. That is normal. Use the starter check while you build a first map.

The starter check is small. It does not test rules, feeds or routes. Before you publish a planning map, adapt the full check.

## Adapt the full check

Open `tests/check.mjs`, run it, fix the first failure and repeat. For each one, ask: is this a Millcreek fact or a rule that protects my visitors?

**Change to your values:**

| Look for | What it holds |
|---|---|
| `const names =` | The list of files allowed in `public/`. **Keep this check.** It stops accidental publishing |
| `assert.deepEqual(connect,` | The outside addresses the page may contact |
| `D.history.length`, `D.roads.length`, `D.osmWays` and nearby lines | Millcreek counts |
| `z>4000 && z<11000` | The range of trail heights in feet |
| `day('2026-12-14')` and nearby lines | Millcreek's dated rules. Write your own |
| `const route =` in the first `{ }` block, and `const scenes =` | Road LiDAR and the five scenes. Delete them if you have none |
| `Coordinates from pyproj` | Five known points. Make new ones with pyproj for your window |
| `const zone =`, `const site =`, `const station =` | Sample feed answers. Keep only the feeds you use |
| `90-40.692`, `p.daylight(` | Latitude and sunrise times. Use a published table for your place |
| `O.road.length`, `route('Alexander Basin',` | One route you have checked by hand |
| `measured>500000` | Fails when trees come from LANDFIRE only |
| `for (const [key,part,past] of` | Which trailheads are past the winter gate |

**Keep as they are:** the checks for old feeds, saved copies, unknown files, file sizes, matching profile lengths, review dates and overlapping closures.

## Adapt the live check

`tests/live.mjs` reads the same page code and asks each feed for data. Change the forecast office, the Forest Service part, and the website address. Then replace the addresses in `tests/county-pages.json` with the official pages behind your rules.

After someone has read those pages, record how they look now:

```sh
node tests/live.mjs --accept
```

Later runs report when a page changes. **Do not run `--accept` just to clear a warning.** It means that a person read the page.

This check calls every feed in it. Remove the ones you do not use. It does not check avalanche.org.

## Check by hand before a release

- [ ] Desktop and phone width, light and dark surroundings
- [ ] Three trails you know: line, length, climb and name
- [ ] A route from a parking area to a known destination
- [ ] Every closure for today, tomorrow and the next change of season
- [ ] Every link on the Plan, trail and Sources pages
- [ ] Weather and snow against the agency's site
- [ ] **Where am I** on a real phone, on the published `https://` address
- [ ] Offline copy, with the network off
- [ ] Keyboard and screen reader tasks from [page 14](14-accessibility.md)
- [ ] The Sources page matches the data you used

Have someone who knows the area try it, and watch without helping.

## What we ran for this wiki

On December 23, 2026, in Millcreek's own repository at commit `3f442d2`:

| Check | Result |
|---|---|
| `node tests/check.mjs` | Passed: 65 profiles, 18,756 samples, 1,541,519 trees, 148 trail joins |
| `node tests/corridor.mjs --mobile --quick`, wide edition | Passed |
| `node tests/corridor.mjs --quick`, wide edition | Failed. The local package held older copies of five page files. Running `canyon_export.py` again should fix it |
| `node tests/live.mjs --road` | Failed at first, before the road files were uploaded. Passed later the same day: 566 files |
| `node tests/live.mjs` | Not run, because it calls avalanche.org |
| `tests/check_canyon.py` and the LiDAR builds | Not run again. Numbers come from saved reports |

Next: [Hosting and releases](17-hosting-and-releases.md)

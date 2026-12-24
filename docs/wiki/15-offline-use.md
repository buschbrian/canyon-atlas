# 15. Offline use

**Optional.** Many canyons have no signal. Visitors can save the map to their device before they leave.

## How it works

The Plan page has a **Save map** button. It copies a list of files into the browser. After that:

- With a signal, visitors always get the newest version.
- With no signal, or if a file takes more than 7 seconds, the browser uses the saved copy.
- A saved copy more than an hour old is refreshed when the page opens with a signal.
- **Remove** deletes it.

Saved: the map, trails, profiles, routes, slope, trees and the Sources page. Not saved: weather, snow, alerts, road LiDAR and historic maps.

It works only on `https://` addresses and on the local preview.

## Set your file list

The list is `offlineFiles` in `public/flight.js`. **Every name must exist, or saving fails.** The starter script took out the four forest and slope files because a first map does not have them.

After [Forest](07-forest.md) and [Route planner](08-route-planner.md), add these four after `'relief.jpg',`:

```js
'canopy.webp','slope.png','trees.bin','grove.bin',
```

Then run:

```sh
node starter/check_first_map.mjs
```

It fails if the list names a missing file, or if one of these four exists and is not in the list.

Work out the size and put it back in the text, so people know before they download. Search for `routes to this device` in `public/flight.js`. Millcreek's copy is about 17 MB.

## Test it (required if you offer it)

1. Open the preview, choose **Save map** and wait for "Saved for offline use".
2. Stop the preview server and turn off your network.
3. Reload the page. Open a trail, build a route and check that the forest draws.
4. Check that weather says it is unavailable.
5. Start the server again, reload, and choose **Remove**.

Repeat on a phone from your published site. Turn on airplane mode, close the browser fully and open it again. **Phones can delete saved sites when space is low or after weeks without use.** Tell visitors to check the copy before they leave, and to carry another map.

## Saved rules go stale

A saved copy keeps the access rules from the day it was made. The page shows that day and asks visitors to confirm rules after the review date. Keep both.

Next: [Testing](16-testing.md)

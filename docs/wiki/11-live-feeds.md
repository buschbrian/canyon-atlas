# 11. Live feeds

**Optional.** Weather, snow, avalanche danger and site status, read by the visitor's browser from public agencies.

The starter script turned every feed off. Turn on only the ones that fit your area, one at a time.

## The rule for every feed

**Show nothing rather than something old.** Each reading carries its time, and the page hides it when it is late. Keep these limits when you change a source.

| Feed | Hidden when |
|---|---|
| Forecast | Read more than 1 hour ago, made more than 3 hours ago, or its data is over 24 hours old |
| Weather alerts | Read more than 20 minutes ago |
| Snow station | Reading is more than 12 hours old |
| Avalanche rating | Outside its valid time, or read more than 3 hours ago |
| Forest Service site status | Last updated more than 180 days ago |

The page refreshes about every 15 minutes while someone is looking at it.

Weather and alerts use fixed map points, so visitors' locations are never sent. Each visitor's internet address does reach the agencies. Say so in your privacy text.

## Turn on weather

This works anywhere in the United States. It uses the National Weather Service, which is free and needs no key.

**1. Find the forecast grid** for each point. Use up to three, such as the entrance, the gate and the top. Latitude comes first here:

```sh
curl -s -A atlas-builder https://api.weather.gov/points/38.7910,-104.9030 | grep -E '"grid(Id|X|Y)"'
```

That returns an office (`PUB`) and two numbers (`87`, `89`).

**2. Edit `public/app.js`:**

- In `async function loadWeather(){`, delete the line under it that says only `return`.
- In `pointsWX`, replace the example line. Give `x` and `y` in atlas meters:

  ```js
   {name:'Upper canyon',label:'Upper',grid:'87,89',lat:38.7910,lon:-104.9030,x:13424,y:6411}
  ```

  Put a comma between lines when you add more points.
- Search for `/gridpoints/SLC/` and change `SLC` to your office. All points must share one office.

**3. Allow the address.** In `public/staticwebapp.config.json`, change `connect-src 'self';` to:

```text
connect-src 'self' https://api.weather.gov;
```

**4. Show the tab.** In `public/index.html`, add this before the `Land` button:

```html
<button data-nav="Weather">Weather</button>
```

Reload and open the Weather tab. The local preview does not use the settings in step 3, so test again on your host.

The Weather Service can move its grid. If a forecast looks wrong or stops, repeat step 1.

## Turn on snow stations

**Only for the western United States and Alaska.** Millcreek reads two SNOTEL stations from the Natural Resources Conservation Service. This lists every station in a state:

```sh
curl -s 'https://wcc.sc.egov.usda.gov/awdbRestApi/services/v1/stations?stationTriplets=*:CO:SNTL' \
  | python3 -c 'import json,sys
for s in json.load(sys.stdin): print(s["stationTriplet"], s["name"], s["elevation"], s["latitude"], s["longitude"])'
```

To turn it on:

1. In `public/conditions.js`, put your two stations in `snowStations`. The code expects exactly two.
2. Change the words `Snow at 6,960 ft · 8,940 ft` in the same file.
3. In `loadWinter()`, delete the line that says only `return`, and **delete the Forest Service request** unless you have set it up too.
4. Copy the snow section from the original `weatherPanel()` in `public/app.js`, and add your station page to `links` in `public/access.js`.
5. Add `https://wcc.sc.egov.usda.gov` to `connect-src`.

Station times stay on Pacific standard time all year. The code already handles that.

## Avalanche danger: ask first

**avalanche.org asks people to get permission before using its API.** Its [API page](https://api.avalanche.org/) says to contact avalanche.org or the American Avalanche Association. Ask through the [avalanche.org contact page](https://avalanche.org/about/#contact) and wait for a reply. We checked this on December 23, 2026.

**The feed is off in this copy.** Link to your local avalanche center's forecast instead.

If you get permission:

- Keep a copy of the reply with your source records.
- Add this request to the list in `loadWinter()` in `public/conditions.js`, after the snow request. Use your center's code in place of `UAC`:

```js
  getJSON('https://api.avalanche.org/v2/public/products/map-layer/UAC').then(v=>{Winter.danger=v;Winter.dangerAt=Date.now()}).catch(()=>{}),
```

- In `dangerRating()` in the same file, change the center `UAC` and the zone `Salt Lake`.
- Replace the words "Salt Lake zone" and "Utah Avalanche Center".
- Show a rating only during its valid time. The avalanche.org API guide asks for this.
- Always link to the full forecast. One number can't replace it.
- Add `https://api.avalanche.org` to `connect-src`, and to the matching list in `tests/check.mjs`.
- Correct the danger rating text on your Sources page.

## Forest Service site status

**Only for places in a national forest.** The page reads whether picnic areas and trailheads are listed as open or closed.

- Find your sites in the [recreation site layer](https://apps.fs.usda.gov/arcx/rest/services/EDW/EDW_RecInfraRecreationSites_02/MapServer/0) and note the `complex_name`.
- Change `MILLCREEK CANYON` in `loadWinter()`. The starter script already changed the coordinate system.
- **Give your places the exact coordinates from that layer.** The page matches a site only within 5 m.
- Add `https://apps.fs.usda.gov` to `connect-src`.

Use only the status, reason and date. We found descriptions in this list that belong to other places. The status can be weeks behind a new closure order.

## Local substitutes

| Millcreek uses | If yours differs |
|---|---|
| National Weather Service | Outside the U.S., use your national weather agency and rewrite `loadWeather()` |
| SNOTEL | A state snow network, or remove snow |
| Utah Avalanche Center | Your own center, with permission, or a link |
| Forest Service site list | State or county park status, or a link |
| Nothing for streams, smoke or fire | USGS stream gauges, AirNow or a state fire map may matter more to you. Check their terms and keys first |
| Nothing for parking | We found no live source. Say that no live count exists |

Do not put a secret key in this site. Everything in `public/` can be read by anyone. A feed that needs a key needs a small server in front of it, which this atlas does not have.

## Test every feed

1. Compare the page with the agency's own site at the same time.
2. Turn off your network and reload. The page should say the feed is unavailable, not show an old value as current.
3. Try a date other than today. Current readings should be labeled as today's.
4. Add the feed to your weekly check. See [Upkeep](18-upkeep.md).

Next: [Access rules](12-access-rules.md)

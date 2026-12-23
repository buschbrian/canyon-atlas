# 13. Design

**Required:** your own name and header. **Optional:** everything else.

## Make it clearly yours

The starter script changed the title, header, footer and contact. Still to do:

- Replace `public/icon.svg`, the small picture in the browser tab.
- Read every panel out loud. Fix any words that don't fit your place.
- Write your Sources page, `public/Sources.html`.
- Choose colors that match your city's standards.

Do not use Millcreek's name or logo, or suggest that Millcreek runs your map.

## Colors and type

Colors sit in `public/style.css` and, for map lines, in `public/app.js`.

| Use | Millcreek color |
|---|---|
| Text and header | `#173d35`, `#174539` |
| Page background | `#f8f7ef` |
| Selected trail | `#d94712` |
| Trails | `#113f39` |
| Trails to check | `#805226`, dashed |

The atlas uses each device's own sans-serif font, so it downloads no font files. It has a light theme only.

To change a color, search both files for its code and replace every match. Then check contrast on [the next page](14-accessibility.md). Map lines have to be readable over dark forest and pale rock, which is why each one has a light edge.

## Layout

Wide screens show a panel on the left and the map on the right. At 740 pixels and narrower, the map moves above the panel. Test both, plus a phone held sideways.

## Choices worth keeping

- **Put the visit first.** The first panel answers "can I go, and how do I get there?"
- **Show uncertainty where people look.** A dashed line and a sentence beat a footnote.
- **Give each reading its time and source.**
- **Load the map before the extras.** Trees, feeds and road LiDAR come later or on request.
- **Use plain words.** "Cars stop at the gate" is better than "Seasonal vehicular closure in effect".

## Millcreek only

| Part | What to do |
|---|---|
| Entrance card and fee booth pin | Hidden by the starter script. To restore the pin, set `boothMiles` above 0 and `booth` to a position in `starter/make_base.py`, then rewrite `entrancePanel()` |
| Archive tab with historic maps | Hidden. It needs scans you have fitted and the right to publish them |
| BST, bike and ski filters | Hidden. Add your own to `activities` and give each a trail list |
| Land layers | Hidden. Add polygons to `D` in `data.js` and restore the lines in `layers` |

Next: [Accessibility](14-accessibility.md)

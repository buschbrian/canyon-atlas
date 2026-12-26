# 19. Licenses

**Required.** Know what you may reuse, and give credit where visitors can see it. This page is not legal advice. Ask your attorney before you publish.

## The atlas code

The code, this wiki and the scripts in `starter/` are under the **MIT License**. You may use, change and share them, for free, in any project. In return:

- Keep the `LICENSE` file, with its copyright line, in your copy.
- Expect no warranty. The City of Millcreek can't promise help, updates or fixes.

The license does not cover the map data or Three.js. They keep the terms below and in [NOTICE](../../NOTICE.md). It also does not cover the City's name or logo, so put your own on your map.

## Software

| Item | License | What it means for you |
|---|---|---|
| Three.js r188, in `public/` | MIT | Keep the notice at the top of each file |
| roofer | GPL 3.0 | You run it on your computer. Its terms apply if you share the program or a changed version |
| CFTree | GPL 3.0 | Same |
| CFTree's TreeSeparation part | LGPL 3.0 | Same |
| PDAL, GDAL, rasterio, NumPy, Shapely, Pillow, pyproj | Open source, each with its own terms | You use them and do not ship them |

The roofer and CFTree programs are not in the repository. Do not add them.

## Data

| Source | Terms as we understand them | Credit to show |
|---|---|---|
| USGS elevation, LiDAR and names | U.S. public domain | U.S. Geological Survey, 3D Elevation Program, with project names and dates |
| LANDFIRE | U.S. government data | LANDFIRE, with the version |
| Forest Service layers | U.S. government data | USDA Forest Service, with the layer and date |
| Park and forest boundaries, if you used `draw.py` or `gather.py` | U.S. government data | U.S. Geological Survey, Protected Areas Database of the United States (PAD-US) 4.1, <https://doi.org/10.5066/P96WBCHS> |
| County lines, if you used `gather.py` | U.S. government data | U.S. Census Bureau, TIGERweb |
| National Weather Service | U.S. government data | National Weather Service |
| Sentinel-2 pictures, if you ran `seasons.py` | Free and open, [with credit](https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice) | Contains modified Copernicus Sentinel data, with the years |
| NASA leaf dates (MCD12Q2), if you ran `seasons.py` | U.S. government data | NASA MODIS Land Cover Dynamics, through ORNL DAAC |
| NRCS snow stations | U.S. government data | USDA Natural Resources Conservation Service |
| OpenStreetMap | **Open Database License 1.0** | © OpenStreetMap contributors, with a link |
| avalanche.org | **Ask for permission first** | As they tell you |
| State, county and city layers | Each one differs. Read it | As they ask |
| Scanned or printed maps | Often under copyright, unless a federal agency made them | Get permission |

**Not verified:** apart from OpenStreetMap and avalanche.org, we did not read the current terms of each service for this wiki. Read them for the layers you use. Do not use a federal logo, or suggest that an agency approves your map.

## OpenStreetMap takes extra care

If your road, trails, names, buildings or displayed paths come from OpenStreetMap, the database license applies to that data. The MIT License does not cover it:

- Show the credit on the map. A new map does this at the bottom of the screen in every view. **If your data comes from other sources, this credit still appears**, so change it in `public/app.js` if you use no OpenStreetMap data.
- Say on your Sources page that the data is under ODbL 1.0.
- If you publish a changed or combined database, you may have to offer it under the same license. The site already publishes the data in `data.js`. Millcreek's Sources page explains how to read it.

## Your own work

Decide how others may reuse what you add, and say so before you make the repository public. Check first that it holds no private data, keys or files you can't share. Anything in Git history counts as published.

## A Sources entry that works

> **Trails.** USDA Forest Service, National Forest System trails. Downloaded March 1, 2027. Clipped to the map window. Lengths are flat map lengths. Lines can be off by tens of feet, and some listed trails may not be open. [Link to the layer]

It says who, what, when, what you changed and what can be wrong.

Next: [Pitfalls](20-pitfalls.md)

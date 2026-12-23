# 4. Setup

**Required.** Install the tools and make your own copy of the code. If you installed the tools before [page 2](02-choose-your-area.md), start at "Copy the code".

## Install the tools

| Tool | Needed for | Version Millcreek used |
|---|---|---|
| Python with NumPy, rasterio, Shapely 2, Pillow and pyproj | Every data step | Python 3.14.11, NumPy 2.5.5, rasterio 1.5.2, Shapely 2.2.0, Pillow 13.0.0, pyproj 3.8.0 |
| GDAL command-line tools | Elevation and file conversion | 3.13.4 |
| Node.js 22 or newer | Checks, and the route planner script | 26.15.1 |
| QGIS | Looking at and fixing your data | Any current version |
| PDAL | LiDAR trees and road ride only | 2.10.2 |
| CFTree and roofer | LiDAR road ride only | See [page 9](09-lidar-road-ride.md) |

Install QGIS from [qgis.org](https://qgis.org/download/). One way to install the rest is [Miniforge](https://conda-forge.org/download/), which gives you the `conda` command:

```sh
conda create -n atlas -c conda-forge python numpy rasterio "shapely>=2" pillow pyproj gdal pdal nodejs
conda activate atlas
```

**Not verified:** Millcreek uses a different Python setup on macOS, so we did not run this exact command. Check the result:

```sh
python -c 'import numpy, rasterio, shapely, PIL, pyproj; print("Python packages are ready")'
gdalinfo --version
node --version
```

Activate the environment in every new terminal window. In these pages, `python` means the Python inside that environment.

## Copy the code

1. Read the `LICENSE` file. See [Licenses](19-licenses.md).
2. Download this repository and make **your own** repository from it.
3. Leave the release workflows in `.github/workflows/` alone for now. They do nothing until you set your own addresses on [page 17](17-hosting-and-releases.md).

## Check that the original works

From the root of your copy:

```sh
node tests/check.mjs
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

The first command should end with `Planning tools passed`. The second starts a local preview. Open <http://127.0.0.1:8765/> and press **Ctrl+C** in the terminal to stop it. Always use this preview. Opening `index.html` by double-clicking does not work.

You are looking at Mill Creek Canyon. If this fails, fix it before you change anything.

## Know the folders

| Folder | What it holds | Published? |
|---|---|---|
| `public/` | The website. **Everything in it is public** | Yes |
| `tools/` | Scripts that build the data | No |
| `tests/` | Checks | No |
| `work/` | Your source files from page 3. You create this | No |
| `.lidar/` | Point clouds and large working files. You create this | No. Never serve or commit it |
| `starter/` | The scripts described on page 24 | No |

Git already ignores `.lidar/`, `.tif`, `.geojson`, `.csv` and `.laz` files. It ignores `work/` too. Move the `work` folder from page 3 into your copy.

Next: [Terrain](05-terrain.md). Read [Pitfalls](20-pitfalls.md) first.

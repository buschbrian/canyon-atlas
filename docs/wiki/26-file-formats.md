# 26. File formats

What is inside each data file, exactly. Use this page to read the trees or terrain in another program, to write your own build script, or to give an AI agent what it needs. [Page 25](25-trees-and-seasons.md) explains the same files in plain words.

All of these sit in `public/`, or in a folder under `examples/` for a test map.

| File | Holds | Made by |
|---|---|---|
| `data.js` | Size of the map, terrain heights, trails, road, places, water | `starter/make_base.py` |
| `relief.jpg` | Shaded terrain, 4000 × 2000 pixels, 5 m each | `starter/make_base.py` |
| `trees.bin`, `grove.bin` | Every tree | `tools/forest.py pack` |
| `canopy.webp` | Crown picture, 4000 × 2000 pixels | `tools/forest.py pack` |
| `outdoors.js` | Trail joins, tree cover and slope along trails | `tools/outdoors.py` |
| `slope.png` | Slope angle classes, 4000 × 2000 pixels | `tools/outdoors.py` |

**The sizes on this page are for a 20 × 10 km map with 5 m pixels.** A map with a drawn area can have another size. The first line of its `data.js` says so, such as `const Area={width:64000,height:76000,cell:25}`, in meters. Then:

| Part | Size |
|---|---|
| Pictures | `width / cell` × `height / cell` pixels |
| Terrain and vegetation cells | `5 × cell` wide |
| Tree chunks | `512 × cell / 5` meters wide |
| Tree positions within a chunk | Steps of `cell / 10` meters |

The examples below read `Area`, so they work for any size.

Millcreek's own `data.js` and `relief.jpg` came from an earlier script that is not in this repository. The format is the same.

## Positions

Everything uses meters from the northwest corner of the window. `x` goes east and `y` goes south.

```text
easting  = WEST + x        x from 0 to 20000, or width
northing = TOP - y         y from 0 to 10000, or height
```

| Map | `WEST` | `TOP` | EPSG |
|---|---|---|---|
| Mill Creek Canyon | 431000 | 4510000 | 26912 |
| Huntsville | 420000 | 4570000 | 26912 |
| Big Snowy Mountains | 610000 | 5188000 | 26912 |
| Ocala National Forest | 421000 | 3236000 | 26917 |

## Trees

Both files are gzip. All numbers are little-endian. After unzipping, `trees.bin` holds:

| Bytes | Type | Content |
|---|---|---|
| 0 to 19 | 5 × uint32 | Tree count, count from LiDAR, 40 columns, 20 rows, 22 percent |
| 20 to 3219 | 800 × uint32 | Trees in each 512 m chunk, row by row from the northwest |
| 3220 to 323219 | 320,000 × uint8 | Vegetation group on an 800 × 400 grid of 25 m cells. 7 means mixed. Leafy shrubs use a tree group, so a cell with a group can have no trees |
| 323220 on | 4 byte planes | The first trees of every chunk |

`grove.bin` has only byte planes, for the rest of the trees. Each chunk's share in `trees.bin` is `floor((count × 22 + 99) / 100)`.

**Byte planes** means the first byte of every tree, then the second byte of every tree, and so on. It makes the file smaller. Put together, each tree is one uint32:

| Bits | Content | To read it |
|---|---|---|
| 0 to 9 | East within the chunk | Value ÷ 2, in meters |
| 10 to 19 | South within the chunk | Value ÷ 2, in meters |
| 20 to 24 | Height | Value + 2, in meters. Taller trees are stored as 33 |
| 25 to 27 | Crown radius | Value ÷ 2 + 1, in meters. Wider crowns are stored as 4.5 |
| 28 to 30 | Group | 0 to 6, below |
| 31 | Not used | |

| Group | Trees |
|---|---|
| 0 | Mixed conifer |
| 1 | Spruce and fir |
| 2 | Aspen |
| 3 | Bigtooth maple |
| 4 | Gambel oak |
| 5 | Pinyon, juniper and mahogany |
| 6 | Other trees |

### Read them in Python

It needs NumPy only:

```python
import gzip, re, sys
import numpy as np

folder = sys.argv[1]                       # public or examples/snowies   
near = gzip.open(folder+"/trees.bin").read()
far = gzip.open(folder+"/grove.bin").read()
count, measured, cols, rows, base = np.frombuffer(near, "<u4", 5)
size = re.match(r"const Area=\{width:(\d+),height:(\d+),cell:(\d+)\}", open(folder+"/data.js").read(99))
wide, high, cell = map(int, size.groups()) if size else (20000, 10000, 5)   # older maps have no Area line
chunk_size, step = 512*cell/5, cell/10     # meters
counts = np.frombuffer(near, "<u4", cols*rows, 20).astype(int)   # trees in each chunk
at = 20+4*cols*rows+(wide//cell//5)*(high//cell//5)   # skip the vegetation group grid
planes = lambda b: np.frombuffer(b, "u1").reshape(4, -1).T.copy().view("<u4")[:, 0]
first, rest = planes(near[at:]), planes(far)
have = (counts*int(base)+99)//100          # how many of each chunk are in trees.bin
chunk = np.concatenate([np.repeat(np.arange(cols*rows), have), np.repeat(np.arange(cols*rows), counts-have)])
v = np.concatenate([first, rest])
assert len(v) == count == counts.sum()
x = chunk % cols*chunk_size+(v & 1023)*step       # meters east of WEST
y = chunk//cols*chunk_size+(v >> 10 & 1023)*step  # meters south of TOP
height = (v >> 20 & 31)+2                  # meters
radius = (v >> 25 & 7)/2+1                 # meters
group = v >> 28 & 7                        # 0 to 6, see the table
print(count, "trees,", measured, "from LiDAR. By group:", np.bincount(group, minlength=7).tolist())
```

Save it as `read_trees.py` and run `python read_trees.py public`. It prints:

```text
1541519 trees, 1224434 from LiDAR. By group: [380508, 104074, 402257, 343439, 181384, 49508, 80349]
```

The file does not say which trees came from LiDAR, only how many. To check your own reader, compare the count, the seven group totals and a few positions. Heights are whole meters, so many trees tie.

The first part of any chunk is a fair sample that leans toward taller trees. To draw fewer trees, take the first part of each chunk. Don't take every tenth tree.

### Color them

`treeLook(group, day)` in `forest.js` returns the color and leaf fullness for a day of the year. It blends `leafYear` in plain RGB between the two nearest dates. Groups 0, 1 and 5 keep the one color in `evergreen`, unless `starter/trees.py` gave a group to larch or an evergreen broadleaf tree.

`canopy.webp` is gray crown shading, with the cover of trees and leafy shrubs as its transparency. Multiply it by the group color to paint the ground. To match the map exactly, first brighten the color 1.32 times, average aspen and conifer in mixed cells, and draw the result at 90 percent. `dressForest()` and `paintForest()` do this.

## Terrain

`data.js` sets `D` and `raw`, plus a few names for historic maps. `D` holds the features below. `raw` is the terrain, already decoded from base64 into a text string with one character for each byte.

- 801 × 401 heights as little-endian uint16. **There are two kinds.** Mill Creek, Huntsville and the Big Snowies store whole meters. Ocala and any map made with the current scripts store tenths of a meter above −100 m: `height = value / 10 - 100`
- Row by row from the northwest corner, 25 m apart. The first is at `x = 0, y = 0` and the last at `x = 20000, y = 10000`

The map draws two triangles in each 25 m cell. `elev(x, y)` in `app.js` reads a height the same way, so use it to place anything on the ground.

### Read it in Python

```python
import base64, json, re
from pathlib import Path
import numpy as np

text = Path("public/data.js").read_text()
D = json.loads(re.search(r"^const D=(.*)$", text, re.M)[1].rstrip(";"))
raw = base64.b64decode(re.search(r'const raw=atob\("([^"]+)"\)', text)[1])
size = re.match(r"const Area=\{width:(\d+),height:(\d+),cell:(\d+)\}", text)
wide, high, cell = map(int, size.groups()) if size else (20000, 10000, 5)
mesh = np.frombuffer(raw, "<u2").reshape(high//cell//5+1, wide//cell//5+1)   # mesh[row, column], five pixels apart
if "v/10-100" in Path("public/app.js").read_text():
    mesh = mesh/10-100   # The newer kind. Now both are in meters.
print(mesh.min(), "to", mesh.max(), "m,", len(D["routes"]), "trails")
```

It prints `1354 to 3115 m, 54 trails`.

## Trails, road and places

In `D`:

| Field | Shape |
|---|---|
| `routes` | Trails by number. Each has the fields below |
| `roads` | A list of lines, each a list of `[x, y]` |
| `places` | `[name, kind, x, y, height in meters, zone]`. Parking adds a note and trail numbers separated by spaces |
| `lakes`, `streams` | Polygons and lines |
| `wasatch` | Other main roads. The name is left over from Millcreek |
| `area` | The drawn outline, as polygons made of rings. Only on maps with a drawn area |

Each trail:

| Field | Meaning |
|---|---|
| `name` | Name shown |
| `lines` | Mapped parts, each a list of `[x, y]` |
| `profiles` | One for each part: `length` in meters and `points` as `[x, y, height in feet]`, at most 10 m apart |
| `mi` | Total length in miles |
| `lo`, `hi` | Lowest and highest point, in meters |
| `clip` | `true` if the trail is cut at the edge of the window |
| `osm` | Percent of points within 25 m of an OpenStreetMap path. Under 75 is marked for review |
| `bikeLimit`, `wilderness`, `watershed`, `old`, `bst`, `historicLayer`, `sourceID` | Millcreek only. The last three are on some trails. [The swap list](22-swap-list.md) covers them |

## Route planner

`outdoors.js` sets `O`:

| Field | Meaning |
|---|---|
| `road` | `points` as `[x, y, height in feet]`, `length` in meters, and the positions of `gate` and `booth` in that list |
| `sections` | `[trail number, part]` for each line in the network. The road is last |
| `joins` | `[section, point, section, point, gap in meters]`. Both numbers count from 0 |
| `trees` | By trail number, plus `road`, a list with one text string for each part. One digit for each profile point: tree cover in tenths, 0 to 9 |
| `steep` | The same layout. One digit for each profile point: the steepest class beside the trail, 0 to 5 |
| `scanned` | By trail number, a list with one number for each part. Percent of each part covered by LiDAR trees |
| `steps` | Class limits in degrees: 25, 30, 35, 40, 45 |
| `places` | Peaks and other names: `[name, kind, x, y, height in feet]` |

`joins`, `trees` and `steep` point into the profiles by position. **Rebuild `outdoors.js` whenever a trail changes.**

`slope.png` uses the same six classes as its color numbers. Class 0, under 25 degrees, is clear.

Back to the [start page](README.md)

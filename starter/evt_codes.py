import csv, sys
import numpy as np, rasterio
sys.path.insert(0, "tools")
from forest import TYPES
names = {int(r["VALUE"]):r["EVT_NAME"] for r in csv.DictReader(open(".lidar/landfire/LF2024_EVT.csv", encoding="utf-8-sig"))}
v, n = np.unique(rasterio.open(".lidar/landfire/EVT.tif").read(1), return_counts=True)
for i in np.argsort(-n)[:30]:
    print(v[i], f"{100*n[i]/n.sum():.1f}%", "grouped" if v[i] in TYPES else "NOT GROUPED", names.get(int(v[i]), "?"))

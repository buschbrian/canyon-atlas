"""Draw the area your map should cover, in your browser.

Starter script from the atlas wiki, in docs/wiki/. Run it from the repository root of your own copy:
python starter/draw.py
Draw a shape of any size, click a park or forest to use its boundary, or open a GeoJSON file. Save writes
work/area.geojson, and every later script works out its position, size and detail from that outline.
The page runs on this computer only. The background map, place names and boundaries come from the USGS.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import json
import sys

from pyproj import Transformer
import shapely as sh

from area import DRAWN, detail, shapes, window

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8770
HOSTS = (f"127.0.0.1:{PORT}", f"localhost:{PORT}")
PAGE = Path(__file__).with_name("draw_area.html")


def size(found):
    """What the map would be for this shape."""
    try:
        zone, west, top, width, height, cell, area = window(found)
    except SystemExit as error:
        return {"error":str(error)}
    except Exception:
        return {"error":"This shape can't be read"}
    # Many official boundaries touch or cross themselves by a hair. Only a crossing that changes the area matters.
    note = ("The outline crosses itself, so check that the right ground is filled" if any(abs(g.area-sh.make_valid(g).area) > .01*sh.make_valid(g).area for g in shapes(found))
            else "This is very small. Check that you meant to draw it" if area.area < 1e5 else "")
    corners = [(west, top), (west+width, top), (west+width, top-height), (west, top-height), (west, top)]
    back = Transformer.from_crs(zone, 4326, always_xy=True)
    return {"km2":area.area/1e6, "wide":width/1000, "high":height/1000, "cell":cell, "detail":detail(cell), "note":note,
            "window":[back.transform(*c) for c in corners]}


class Page(BaseHTTPRequestHandler):
    def answer(self, code, body, kind="application/json"):
        self.send_response(code)
        for name, value in [("Content-Type", kind), ("Content-Length", str(len(body))), ("Cache-Control", "no-store")]:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body)

    def ours(self):
        """Only this page, on this computer, may read or save."""
        return self.headers.get("Host") in HOSTS and self.headers.get("Origin", "http://"+HOSTS[0])[7:] in HOSTS

    def do_GET(self):
        if not self.ours():
            return self.answer(403, b"{}")
        if self.path == "/":
            return self.answer(200, PAGE.read_bytes(), "text/html; charset=utf-8")
        if self.path == "/area":
            return self.answer(200, DRAWN.read_bytes() if DRAWN.exists() else b"null")
        self.answer(404, b"{}")

    def do_POST(self):
        length = int(self.headers.get("Content-Length") or 0)
        if not self.ours() or self.headers.get("Content-Type") != "application/json" or length > 50_000_000:
            return self.answer(403, b'{"error":"The script refused this shape. It takes up to 50 MB, from this page only"}')
        try:
            found = json.loads(self.rfile.read(length))
        except ValueError:
            return self.answer(400, b'{"error":"This shape can\'t be read"}')
        result = size(found)
        if self.path == "/save" and "error" not in result:
            DRAWN.parent.mkdir(exist_ok=True)
            DRAWN.write_text(json.dumps(found))
            result["saved"] = True
            print(f"Saved {DRAWN}: {result['km2']:.0f} km2, a {result['wide']:g} x {result['high']:g} km map with {result['cell']} m cells", flush=True)
        self.answer(200, json.dumps(result).encode())

    def log_message(self, *_):
        pass


if __name__ == "__main__":
    print(f"Open http://127.0.0.1:{PORT}/ and draw your area. Press Control-C here when you have saved it.", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", PORT), Page).serve_forever()
    except KeyboardInterrupt:
        print()

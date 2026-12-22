"""
Vector map of Santa Cruz de la Sierra for the home page: the ring roads
(anillos 1 to 9), the main avenues, the Piraí river, the airport where the
live weather is measured, and the reanalysis grid cell the data represents.

Geometry comes from OpenStreetMap through the Overpass API (ODbL; the map
credits "© OpenStreetMap"). Many ring segments are named after an avenue and
carry the ring only in alt_name (e.g. "Avenida Cañoto" = "1er. Anillo"), so
both tags are read. The output is a small static SVG whose colours are CSS
classes, so it follows the portal's light and dark themes.

Run once, or whenever the map should be refreshed:

    python -m pipeline.build_map
"""

import math
import re
import time

import requests

from pipeline import config

OUT = config.ROOT / "web" / "assets" / "scz-map.svg"
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
BBOX = (-17.92, -63.32, -17.64, -63.04)          # south, west, north, east
QUERY = f"""[out:json][timeout:120];
(
  way["highway"]["name"~"[Aa]nillo"]{BBOX};
  way["highway"]["alt_name"~"[Aa]nillo"]{BBOX};
  way["highway"~"^(trunk|primary)$"]{BBOX};
  way["waterway"="river"]["name"~"Pira"](-18.0,-63.4,-17.55,-63.0);
);
out geom tags;"""

RING_WORDS = [
    (1, r"primer|1er|1ro"), (2, r"segundo|2do"), (3, r"tercer|3er|3ro"), (4, r"cuarto|4to"), (5, r"quinto|5to"),
    (6, r"sexto|6to"), (7, r"s[eé]ptimo|7mo"), (8, r"octavo|8vo"), (9, r"noveno|9no"),
]
SKIP_HIGHWAYS = {"path", "track", "service", "footway", "steps", "construction", "proposed"}

# Points of interest (lat, lon)
POINT = (config.LATITUDE, config.LONGITUDE)       # the portal's point
TROMPILLO = (-17.8116, -63.1715)                  # SLET, city airport
VIRU_VIRU = (-17.6448, -63.1354)                  # SLVR, 16 km north (off the map)
CELL = (-17.80, -63.20, 0.1)                       # ERA5-Land grid cell: centre lat, lon, size (degrees)

W = 360                                            # SVG width in user units (about its display size)
PAD = 4
FRAME_RINGS = 4                                    # frame on rings 1-4 (complete in OSM) plus the grid cell


def ring_of(tags):
    text = f"{tags.get('name', '')};{tags.get('alt_name', '')}".lower()
    if "anillo" not in text:
        return None
    for n, pattern in RING_WORDS:
        if re.search(rf"({pattern})\.? ?anillo|anillo ({pattern})", text):
            return n
    return None


def rdp(points, eps):
    """Ramer-Douglas-Peucker simplification on projected points."""
    if len(points) < 3:
        return points
    (x1, y1), (x2, y2) = points[0], points[-1]
    dx, dy = x2 - x1, y2 - y1
    norm = math.hypot(dx, dy) or 1e-9
    dmax, idx = 0.0, 0
    for i in range(1, len(points) - 1):
        x0, y0 = points[i]
        d = abs(dy * x0 - dx * y0 + x2 * y1 - y2 * x1) / norm
        if d > dmax:
            dmax, idx = d, i
    if dmax > eps:
        return rdp(points[: idx + 1], eps)[:-1] + rdp(points[idx:], eps)
    return [points[0], points[-1]]


def fetch_osm(attempts=4):
    """Overpass is a shared, often busy service: retry, alternating with a mirror."""
    for k in range(attempts):
        url = OVERPASS[k % len(OVERPASS)]
        try:
            resp = requests.post(url, data={"data": QUERY}, timeout=240,
                                 headers={"User-Agent": "clima-scz map builder (open-source climate portal)"})
            if resp.ok and resp.headers.get("content-type", "").startswith("application/json"):
                return resp.json()["elements"]
            print(f"  {url}: HTTP {resp.status_code}, retrying")
        except requests.RequestException as exc:
            print(f"  {url}: {exc.__class__.__name__}, retrying")
        time.sleep(15 * (k + 1))
    raise RuntimeError("Overpass API unavailable; try again later")


def one_path(paths):
    """Join many small paths into a single one, linking the pieces that touch: the same drawing with far fewer elements."""
    pieces = [re.findall(r"-?[\d.]+ -?[\d.]+", d) for d in paths]
    pieces = [p for p in pieces if len(p) > 1]
    starts = {}
    for k, p in enumerate(pieces):
        starts.setdefault(p[0], []).append(k)
    used, out = set(), []
    for k, p in enumerate(pieces):
        if k in used:
            continue
        used.add(k)
        line = list(p)
        while True:
            nxt = next((j for j in starts.get(line[-1], []) if j not in used), None)
            if nxt is None:
                break
            used.add(nxt)
            line += pieces[nxt][1:]
        out.append("M" + "L".join(line))
    return f'<path d="{"".join(out)}"/>' if out else ""


def main():
    elements = fetch_osm()

    rings, roads, river = {}, [], []
    for e in elements:
        tags, geom = e.get("tags", {}), e.get("geometry")
        if not geom:
            continue
        line = [(g["lat"], g["lon"]) for g in geom]
        if tags.get("waterway") == "river":
            river.append(line)
            continue
        if tags.get("highway") in SKIP_HIGHWAYS:
            continue
        n = ring_of(tags)
        if n and (tags.get("highway") != "cycleway" or n == 1):
            rings.setdefault(n, []).append(line)
        elif tags.get("highway") in ("trunk", "primary", "trunk_link", "primary_link"):
            roads.append(line)

    # Frame: rings 1-4 and the reanalysis cell, with a margin; equirectangular projection.
    clat, clon, size = CELL
    pts = [p for n in rings if n <= FRAME_RINGS for line in rings[n] for p in line]
    pts += [(clat - size / 2, clon - size / 2), (clat + size / 2, clon + size / 2)]
    lat_min, lat_max = min(p[0] for p in pts), max(p[0] for p in pts)
    lon_min, lon_max = min(p[1] for p in pts), max(p[1] for p in pts)
    m_lat, m_lon = (lat_max - lat_min) * 0.07, (lon_max - lon_min) * 0.07
    lat_min, lat_max, lon_min, lon_max = lat_min - m_lat, lat_max + m_lat * 1.6, lon_min - m_lon, lon_max + m_lon
    lat0 = (lat_min + lat_max) / 2
    kx = math.cos(math.radians(lat0))
    span_x = (lon_max - lon_min) * kx
    span_y = lat_max - lat_min
    scale = (W - 2 * PAD) / span_x
    H = round(span_y * scale + 2 * PAD)

    def proj(lat, lon):
        return ((lon - lon_min) * kx * scale + PAD, (lat_max - lat) * scale + PAD)

    def inside(x, y, m=40):
        return -m <= x <= W + m and -m <= y <= H + m

    def path(line, eps=0.35):
        xy = [proj(*p) for p in line]
        if not any(inside(x, y) for x, y in xy):
            return ""
        xy = rdp(xy, eps)
        return "M" + "L".join(f"{x:.1f} {y:.1f}" for x, y in xy)

    out = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" role="img" '
           'aria-labelledby="scz-map-title scz-map-desc">',
           f'<defs><clipPath id="scz-frame"><rect x="0" y="0" width="{W}" height="{H}" rx="6"/></clipPath></defs>',
           '<title id="scz-map-title">Mapa de Santa Cruz de la Sierra</title>',
           '<desc id="scz-map-desc">Los anillos de la ciudad, el río Piraí, el aeropuerto El Trompillo y la celda de 11 km '
           'del modelo climático que representa los datos del portal.</desc>']

    out.append('<g clip-path="url(#scz-frame)">')
    # reanalysis grid cell (drawn first, under everything)
    x1, y1 = proj(clat + size / 2, clon - size / 2)
    x2, y2 = proj(clat - size / 2, clon + size / 2)
    out.append(f'<rect class="m-cell" x="{x1:.1f}" y="{y1:.1f}" width="{x2 - x1:.1f}" height="{y2 - y1:.1f}" rx="2"/>')

    out.append('<g class="m-roads">' + one_path([d for d in (path(l, 0.8) for l in roads) if d]) + "</g>")
    out.append('<g class="m-river">' + one_path([d for d in (path(l) for l in river) if d]) + "</g>")
    for n in sorted(rings):
        ds = [d for d in (path(l) for l in rings[n]) if d]
        out.append(f'<g class="m-ring m-ring-{n}">' + one_path(ds) + "</g>")
    out.append("</g>")

    # ring labels at each ring's northernmost point inside the frame
    for n in sorted(rings):
        cand = [proj(*p) for line in rings[n] for p in line]
        cand = [(x, y) for x, y in cand if 12 < x < W - 12 and 24 < y < H - 12]
        if not cand or n > 6:
            continue
        x, y = min(cand, key=lambda c: c[1])
        out.append(f'<text class="m-ring-label" x="{x:.1f}" y="{y - 3:.1f}">{n}</text>')

    # river label beside the river, a third of the way down (clear of the cell label at the top)
    rpts = [proj(*p) for line in river for p in line]
    rpts = [(x, y) for x, y in rpts if 20 < x < W - 80 and 0.25 * H < y < 0.6 * H]
    if rpts:
        rx, ry = min(rpts, key=lambda c: abs(c[1] - 0.36 * H))
        out.append(f'<text class="m-label m-river-label" x="{rx + 7:.1f}" y="{ry + 4:.1f}">río Piraí</text>')

    cx, cy = proj(clat - size / 2, clon - size / 2)
    out.append(f'<text class="m-label m-cell-label" x="{cx + 5:.1f}" y="{cy - 6:.1f}">celda del modelo (11 km)</text>')

    tx, ty = proj(*TROMPILLO)
    out.append(f'<g class="m-station"><title>Aeropuerto El Trompillo: aquí se mide el tiempo de ahora</title>'
               f'<circle cx="{tx:.1f}" cy="{ty:.1f}" r="5"/></g>'
               f'<text class="m-label" x="{tx + 9:.1f}" y="{ty + 4:.1f}">El Trompillo</text>')

    px, py = proj(*POINT)
    out.append(f'<g class="m-point"><title>Centro de la ciudad: el punto de los datos del portal</title>'
               f'<circle cx="{px:.1f}" cy="{py:.1f}" r="4"/></g>'
               f'<text class="m-label m-point-label" x="{px - 8:.1f}" y="{py - 9:.1f}">centro</text>')

    # Viru Viru lies north of the frame: point at it from the top edge
    # its real bearing may fall just past the frame's east edge: keep the marker inside
    vx = min(proj(*VIRU_VIRU)[0], W - 10)
    out.append(f'<g class="m-offmap"><title>Aeropuerto Viru Viru, 16 km al norte del centro</title>'
               f'<path d="M{vx:.1f} 3l-5 9h10z"/></g>'
               f'<text class="m-label" x="{vx - 9:.1f}" y="12" text-anchor="end">Viru Viru, 16 km al norte</text>')

    out.append(f'<a href="https://www.openstreetmap.org/copyright"><text class="m-credit" x="{W - PAD:.1f}" y="{H - 4:.1f}">© OpenStreetMap</text></a>')
    out.append("</svg>")

    OUT.write_text("\n".join(out), encoding="utf-8")
    counts = {n: len(v) for n, v in sorted(rings.items())}
    print(f"[OK] {OUT.relative_to(config.ROOT)}: {W}x{H}, rings {counts}, {len(roads)} avenues, "
          f"{len(river)} river segments, {OUT.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()

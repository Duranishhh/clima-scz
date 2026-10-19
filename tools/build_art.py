"""
Background line art in a tattoo-flash style: Santa Cruz motifs drawn as
strokes (a toborochi tree in bloom, the sun, the moon, clouds, a storm, wind,
the ring roads, sparkles), and the flag of Santa Cruz waving. Colours are CSS
classes, so the art follows the light and dark themes.

The groups named sky-* are scenes: web/js/ambient.js shows the ones that match
the weather reported by the city's airports at that moment.

    python tools/build_art.py   ->  web/assets/art.svg, web/assets/flag.svg
"""

import math
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "web" / "assets" / "art.svg"
W, H = 1600, 1000


def f(x):
    return f"{x:.1f}".rstrip("0").rstrip(".")


def flower(cx, cy, r):
    """Five-petal toborochi flower."""
    petals = []
    for k in range(5):
        a = math.radians(k * 72 - 90)
        petals.append(f'<ellipse cx="{f(cx + math.cos(a) * r)}" cy="{f(cy + math.sin(a) * r)}" rx="{f(r * 0.62)}" '
                      f'ry="{f(r * 0.42)}" transform="rotate({k * 72} {f(cx + math.cos(a) * r)} {f(cy + math.sin(a) * r)})"/>')
    return "".join(petals) + f'<circle cx="{f(cx)}" cy="{f(cy)}" r="{f(r * 0.28)}"/>'


def leaf(x, y, angle, size=14):
    return (f'<path d="M0 0 C{f(size * .35)} {f(-size * .45)} {f(size * .8)} {f(-size * .35)} {f(size)} 0 '
            f'C{f(size * .8)} {f(size * .35)} {f(size * .35)} {f(size * .45)} 0 0Z" transform="translate({f(x)} {f(y)}) rotate({angle})"/>')


def toborochi():
    ink = [
        # bottle-shaped trunk, swollen low and thin at the neck
        "M150 990C138 948 116 884 124 822C132 762 164 720 177 680C185 654 186 628 182 600",
        "M270 990C282 948 304 884 296 822C288 762 256 720 243 680C235 654 234 628 238 600",
        # bark
        "M172 910q38 -15 76 0", "M160 850q50 -18 100 0", "M178 780q32 -12 64 0", "M190 712q20 -8 40 0",
        # ground
        "M60 992q40 -8 80 0t80 0t80 0t80 0",
        # branches
        "M182 600C170 560 140 540 100 520", "M142 546C126 525 116 505 110 478",
        "M200 598C196 552 202 512 190 470", "M222 598C228 552 242 522 232 472",
        "M238 600C256 566 290 546 332 532", "M290 548C304 530 314 512 320 488",
        "M160 556C150 535 152 515 156 500",
    ]
    thorns = []
    for x, y, side in [(124, 842, -1), (126, 802, -1), (134, 766, -1), (148, 730, -1),
                       (296, 842, 1), (294, 802, 1), (286, 766, 1), (272, 730, 1), (138, 900, -1), (282, 900, 1)]:
        thorns.append(f"M{x} {y}l{8 * side} -5l{-8 * side} -5")
    flowers = []
    for cx, cy in [(100, 512), (86, 530), (114, 498), (110, 470), (96, 482), (190, 462), (176, 450), (204, 448),
                   (232, 462), (248, 452), (218, 448), (334, 522), (348, 538), (320, 486), (334, 474), (156, 492),
                   (142, 482), (270, 506), (258, 490)]:
        flowers.append(flower(cx, cy, 7))
    leaves = [leaf(124, 520, -150), leaf(176, 480, -110), leaf(244, 482, -70), leaf(306, 520, -30), leaf(212, 440, -90, 12)]
    return (f'<g class="art-ink">{"".join(f"<path d={chr(34)}{d}{chr(34)}/>" for d in ink + thorns)}{"".join(leaves)}</g>'
            f'<g class="art-pink">{"".join(flowers)}</g>')


def sun(cx, cy):
    rays = []
    for k in range(16):
        a = math.radians(k * 22.5)
        if k % 2 == 0:
            x1, y1 = cx + math.cos(a) * 62, cy + math.sin(a) * 62
            x2, y2 = cx + math.cos(a) * 104, cy + math.sin(a) * 104
            rays.append(f"M{f(x1)} {f(y1)}L{f(x2)} {f(y2)}")
        else:
            pts = []
            for i, r in enumerate(range(62, 90, 7)):
                off = 5 if i % 2 else -5
                b = a + math.radians(off / 2)
                pts.append((cx + math.cos(b) * r, cy + math.sin(b) * r))
            rays.append("M" + "L".join(f"{f(x)} {f(y)}" for x, y in pts))
    body = (f'<circle cx="{cx}" cy="{cy}" r="48"/><circle cx="{cx}" cy="{cy}" r="34" stroke-dasharray="3 6"/>'
            + "".join(f'<path d="{d}"/>' for d in rays))
    return f'<g class="art-amber art-sun">{body}</g>'


def cloud_path(x, y, k=1.0):
    """Outline of a cloud whose base is about 165*k wide."""
    return (f"M{f(x - 80 * k)} {f(y + 30 * k)}a{f(30 * k)} {f(30 * k)} 0 0 1 {f(20 * k)} {f(-52 * k)}"
            f"a{f(42 * k)} {f(42 * k)} 0 0 1 {f(78 * k)} {f(-16 * k)}a{f(36 * k)} {f(36 * k)} 0 0 1 {f(62 * k)} {f(22 * k)}"
            f"a{f(26 * k)} {f(26 * k)} 0 0 1 {f(4 * k)} {f(46 * k)}Z")


def cloud(x, y, k=1.0):
    return (f'<path d="{cloud_path(x, y, k)}"/><path d="M{f(x - 50 * k)} {f(y + 6 * k)}q{f(16 * k)} {f(-18 * k)} {f(36 * k)} {f(-10 * k)}"/>')


def storm(x, y):
    bolt = f"M{x + 2} {y + 38}l-22 46h22l-14 44l42 -60h-22l16 -30Z"
    return f'<g class="art-ink">{cloud(x, y)}</g><g class="art-amber"><path d="{bolt}"/></g>'


def drops(x, y):
    return '<g class="art-blue">' + "".join(
        f'<path d="M{x - 60 + i * 26} {y + 48}l-8 18"/><path d="M{x - 52 + i * 26} {y + 78}l-8 18"/>' for i in range(5) if i != 2) + "</g>"


def moon(cx, cy):
    """A crescent with a few craters; the stars around it twinkle."""
    body = (f'<path d="M{cx + 26} {cy - 62}A68 68 0 1 0 {cx + 62} {cy + 30}A54 54 0 0 1 {cx + 26} {cy - 62}Z"/>'
            f'<circle cx="{cx - 34}" cy="{cy - 8}" r="8"/><circle cx="{cx - 14}" cy="{cy + 32}" r="5"/><circle cx="{cx - 22}" cy="{cy - 34}" r="4"/>')
    return f'<g class="art-amber">{body}</g>'


def fog():
    lines = []
    for k, (x, y, w) in enumerate([(120, 200, 520), (760, 120, 420), (980, 250, 520), (260, 360, 380), (60, 520, 460), (1080, 440, 460), (900, 760, 520), (240, 820, 420)]):
        lines.append(f'<path d="M{x} {y}q{w // 8} {-14 if k % 2 else 14} {w // 4} 0t{w // 4} 0t{w // 4} 0t{w // 4} 0"/>')
    return f'<g class="art-ink">{"".join(lines)}</g>'


def wind(x, y):
    paths = [
        f"M{x - 170} {y}C{x - 100} {y} {x - 60} {y - 30} {x - 20} {y - 30}C{x + 20} {y - 30} {x + 30} {y + 5} {x} {y + 10}"
        f"C{x - 20} {y + 13} {x - 25} {y - 8} {x - 10} {y - 10}",
        f"M{x - 210} {y + 35}C{x - 120} {y + 35} {x - 50} {y + 25} {x + 10} {y + 25}C{x + 70} {y + 25} {x + 90} {y + 55} {x + 55} {y + 65}",
        f"M{x - 150} {y + 70}C{x - 90} {y + 70} {x - 50} {y + 75} {x - 10} {y + 75}",
    ]
    return '<g class="art-ink">' + "".join(f'<path d="{d}"/>' for d in paths) + "</g>"


def rings(cx, cy):
    out = []
    for k, s in enumerate((26, 52, 80, 110)):
        out.append(f'<rect x="{cx - s}" y="{cy - s}" width="{2 * s}" height="{2 * s}" rx="{f(s * .48)}" '
                   f'transform="rotate({6 + k * 3} {cx} {cy})"/>')
    return f'<g class="art-blue">{"".join(out)}<circle cx="{cx}" cy="{cy}" r="3"/></g>'


def sparkle(x, y, s=1.0):
    d = "M0 -12C2 -2 2 -2 12 0C2 2 2 2 0 12C-2 2 -2 2 -12 0C-2 -2 -2 -2 0 -12Z"
    return f'<path class="art-spark" style="--d:{(x * 7 + y) % 50 / 10:.1f}s" d="{d}" transform="translate({x} {y}) scale({s})"/>'


# ---------------------------------------------------------------- the flag
FLAG_W, FLAG_H, PHASES = 190, 126, 12


def flag():
    """
    Green, white and green, waving. Every line of the cloth is one path whose
    shape is computed for 12 moments of the wave; SMIL interpolates between them.
    The cloth is fixed to the pole and moves more the farther it is from it.
    """
    x0, y0, n = 18, 16, 10

    def point(u, v, t):
        a = 2 * math.pi * (1.35 * u - t)
        lift = u ** 0.8
        x = x0 + FLAG_W * u - 5 * lift * math.cos(a + 0.6) - 3 * lift
        y = y0 + FLAG_H * v + 13 * lift * math.sin(a) + 3.5 * lift * math.sin(2 * a + 1 + v) + 7 * u * u
        return x, y

    def smooth(points, start="M"):
        """Catmull-Rom through the points, as cubic curves (same commands at every moment)."""
        d = f"{start}{f(points[0][0])} {f(points[0][1])}"
        for k in range(len(points) - 1):
            p0, p1, p2, p3 = (points[max(0, min(len(points) - 1, k + q))] for q in (-1, 0, 1, 2))
            c1 = (p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6)
            c2 = (p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6)
            d += f"C{f(c1[0])} {f(c1[1])} {f(c2[0])} {f(c2[1])} {f(p2[0])} {f(p2[1])}"
        return d

    def stripe(v0, v1, t):
        top = [point(k / n, v0, t) for k in range(n + 1)]
        bottom = [point(k / n, v1, t) for k in range(n, -1, -1)]
        return smooth(top) + smooth(bottom, "L") + "Z"

    def fold(u, t):
        """A crease of the cloth, where the wave turns."""
        return smooth([point(u + 0.03 * math.sin(3 * q / 4), q / 4, t) for q in range(5)])

    def moving(make, cls):
        values = [make(k / PHASES) for k in range(PHASES)]
        return (f'<path class="{cls}" d="{values[0]}"><animate attributeName="d" dur="2.6s" repeatCount="indefinite" '
                f'values="{";".join(values + values[:1])}"/></path>')

    parts = [f'<path class="flag-pole" d="M{x0 - 6} 6V300"/><circle class="flag-pole" cx="{x0 - 6}" cy="5" r="4"/>',
             moving(lambda t: stripe(0, 1 / 3, t), "flag-green"), moving(lambda t: stripe(1 / 3, 2 / 3, t), "flag-white"),
             moving(lambda t: stripe(2 / 3, 1, t), "flag-green")]
    parts += [moving(lambda t, u=u: fold(u, t), "flag-fold") for u in (0.28, 0.52, 0.77)]
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {FLAG_W + 34} 230" aria-hidden="true" focusable="false">' + "".join(parts) + "</svg>")


def scene(name, *content):
    return f'<g class="sky-{name}">{"".join(content)}</g>'


def main():
    stars = [(1180, 90, .9), (1270, 210, .6), (1080, 180, .5), (760, 60, .7), (560, 110, .6), (380, 70, .8), (250, 180, .5), (940, 160, .5), (1560, 300, .6), (1350, 330, .5), (90, 120, .6), (640, 220, .45)]
    parts = [
        toborochi(),
        rings(1490, 600),
        scene("sun", sun(1430, 150)),
        scene("moon", moon(1430, 150), *(sparkle(*s) for s in stars)),
        scene("clouds", f'<g class="art-ink">{cloud(1290, 235, 1.15)}{cloud(560, 110, 1.0)}{cloud(930, 190, .7)}</g>'),
        scene("rain", f'<g class="art-ink">{cloud(150, 300)}{cloud(1010, 110, 1.2)}</g>', drops(150, 300), drops(1010, 130)),
        scene("storm", storm(150, 300), storm(1330, 250)),
        scene("fog", fog()),
        scene("wind", wind(1300, 880), wind(760, 160)),
        sparkle(900, 70), sparkle(1110, 300, 0.7), sparkle(430, 560, 0.8), sparkle(1330, 420, 0.6),
        sparkle(760, 950, 0.9), sparkle(60, 640, 0.7), sparkle(1560, 900, 0.8),
    ]
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice" '
           f'aria-hidden="true" focusable="false">' + "".join(parts) + "</svg>")
    for path, content in ((OUT, svg), (OUT.with_name("flag.svg"), flag())):
        path.write_text(content, encoding="utf-8")
        print(f"[OK] {path.name}: {len(content) / 1024:.1f} KB")


if __name__ == "__main__":
    main()

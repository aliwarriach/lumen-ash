"""Draws a script L as SVG polygons, like a pointed pen: downstrokes swell, upstrokes are hairlines."""
import math
import sys

# Centerline: cubic segments (p0, c1, c2, p3) with the thinnest and thickest width on each.
SEGMENTS = [
    # small hook out of the ball terminal at the top
    (((612, 300), (630, 252), (598, 222), (566, 236)), 16, 40),
    # the slanted main downstroke, swelling
    (((566, 236), (536, 250), (528, 330), (510, 420)), 14, 74),
    (((510, 420), (492, 510), (470, 600), (445, 660)), 14, 74),
    # the bottom loop
    (((445, 660), (425, 712), (380, 760), (352, 742)), 16, 60),
    (((352, 742), (326, 724), (360, 690), (420, 700)), 15, 32),
    # the base stroke and its tail lifting toward the sun
    (((420, 700), (500, 716), (560, 760), (640, 744)), 26, 50),
    (((640, 744), (700, 732), (740, 700), (764, 660)), 15, 32),
]
BALL = ((612, 300), 25)  # the round terminal where the pen starts


def bez(seg, t):
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = seg
    u = 1 - t
    x = u**3 * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t**3 * x3
    y = u**3 * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t**3 * y3
    dx = 3 * u * u * (x1 - x0) + 6 * u * t * (x2 - x1) + 3 * t * t * (x3 - x2)
    dy = 3 * u * u * (y1 - y0) + 6 * u * t * (y2 - y1) + 3 * t * t * (y3 - y2)
    return x, y, dx, dy


def samples(n=90):
    pts = []
    for seg, wmin, wmax in SEGMENTS:
        for i in range(n):
            pts.append((*bez(seg, i / n), wmin, wmax))
    seg, wmin, wmax = SEGMENTS[-1]
    pts.append((*bez(seg, 1.0), wmin, wmax))
    return pts


def ribbon():
    pts = samples()
    total = len(pts)
    raw = []
    for x, y, dx, dy, wmin, wmax in pts:
        ln = math.hypot(dx, dy) or 1
        down = max(0.0, dy / ln)  # 1 when the pen moves straight down, 0 when level or rising
        raw.append(wmin + (wmax - wmin) * min(1.0, down * 1.15) ** 1.2)
    # smooth the width so segment joins don't step
    k = 14
    widths = []
    for i in range(total):
        lo, hi = max(0, i - k), min(total, i + k + 1)
        widths.append(sum(raw[lo:hi]) / (hi - lo))
    left, right = [], []
    for i, (x, y, dx, dy, _, _) in enumerate(pts):
        ln = math.hypot(dx, dy) or 1
        nx, ny = -dy / ln, dx / ln
        f = i / (total - 1)
        taper = max(0.15, min(1.0, (1 - f) / 0.1))  # the tail thins to a point
        h = widths[i] * taper / 2
        left.append((x + nx * h, y + ny * h))
        right.append((x - nx * h, y - ny * h))
    return left, right


def quads(fill="#FFFFFF"):
    left, right = ribbon()
    out = []
    for i in range(len(left) - 1):
        a, b, c, d = left[i], left[i + 1], right[i + 1], right[i]
        out.append(
            f'<polygon points="{a[0]:.1f},{a[1]:.1f} {b[0]:.1f},{b[1]:.1f} {c[0]:.1f},{c[1]:.1f} {d[0]:.1f},{d[1]:.1f}" '
            f'fill="{fill}" stroke="{fill}" stroke-width="1.6" stroke-linejoin="round"/>'
        )
    (bx, by), br = BALL
    out.append(f'<circle cx="{bx}" cy="{by}" r="{br}" fill="{fill}"/>')
    return "\n".join(out)


if __name__ == "__main__":
    sys.stdout.write(quads(sys.argv[1] if len(sys.argv) > 1 else "#FFFFFF"))

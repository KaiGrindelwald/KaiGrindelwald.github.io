"""Art direction v2: GBA-style town. 26x18 tiles (416x288 px), hue-shifted colour ramps,
signage on every building, selective outlining, light from top-left.
Pixels hold colour KEYS; palettes (day / golden / night) map keys -> hex at render time."""
import colorsys
import json
import math
import random

random.seed(11)

# ---------------- palette (day) ----------------
DAY = {
    "ol": "#2b2236",  # global outline (dark plum, not black)
    # grass
    "g0": "#3b7a3e", "g1": "#58a24c", "g2": "#7cc35e", "g3": "#aee07e",
    "tg0": "#245c36", "tg1": "#3f8a43", "tg2": "#62b452", "tg3": "#93d86c",
    # trees
    "t0": "#173f35", "t1": "#24603f", "t2": "#3b8a4a", "t3": "#62b05a", "t4": "#9ad672",
    "tr0": "#4a3228", "tr1": "#74503a",
    # path / dirt
    "p0": "#a9845a", "p1": "#cfae7c", "p2": "#e6cc97", "p3": "#f6e6bc",
    # stone
    "s0": "#6f6a86", "s1": "#9893ad", "s2": "#c3bfd3", "s3": "#e6e4ef",
    # water
    "w0": "#1f4f9a", "w1": "#2f74c8", "w2": "#56a3e6", "w3": "#a8dcfa",
    # walls
    "c0": "#a5876f", "c1": "#d2b896", "c2": "#efdcbc", "c3": "#fff4df",
    # roofs
    "r0": "#6e2231", "r1": "#a8343c", "r2": "#d9503f", "r3": "#f4835e",
    "b0": "#25336e", "b1": "#3552a8", "b2": "#4f7ad6", "b3": "#86acf0",
    "l0": "#16484f", "l1": "#21787c", "l2": "#33a89c", "l3": "#78d8c2",
    "v0": "#331d5a", "v1": "#523493", "v2": "#7c52c4", "v3": "#ad86ec",
    "o0": "#7e3f17", "o1": "#b86224", "o2": "#e48c34", "o3": "#f6bf66",
    "y0": "#9a6a10", "y1": "#d89e1c", "y2": "#f6cd3c", "y3": "#fff08a",
    # metal / glass
    "m0": "#3d4256", "m1": "#646c86", "m2": "#98a0b8", "m3": "#cfd5e3",
    "gl0": "#2c5a86", "gl1": "#4f8cc4", "gl2": "#8cc6ee", "gl3": "#dff4ff",
    # wood
    "wd0": "#4e2e22", "wd1": "#7a4a30", "wd2": "#a86c44", "wd3": "#d29a62",
    # accents
    "pk": "#ff5fa2", "cy": "#4ff0ee", "wh": "#ffffff", "rd": "#e8404a", "fy": "#ffd84a", "fb": "#7fb8ff",
    # emissive-at-night keys (day values)
    "win": "#8cc6ee", "win2": "#dff4ff", "lamp": "#fff4c8", "neon1": "#ff5fa2", "neon2": "#4ff0ee", "scr": "#7fe0ff",
    # skin / cloth
    "sk0": "#c77d56", "sk1": "#f1bf94", "hr0": "#221a2e", "hr1": "#3e3150",
    "ja0": "#1e5a8c", "ja1": "#2f86c8", "ja2": "#5fb0ea", "pn0": "#2e2a44", "pn1": "#4a4466",
    "hp0": "#1b1b26", "hp1": "#ff6a5c", "coat0": "#b9c2d6", "coat1": "#eef2fa",
    # beach + sea (animated keys: sea*, sh*, fm*, spk, mq*, bk, lh, nt*, fs*, rp*, tv)
    "sd0": "#d9a95e", "sd1": "#ecc785", "sd2": "#f7dfa6", "sd3": "#fff1cf",
    "sea0": "#1d5fb0", "sea1": "#2774c4", "sea2": "#3388d4", "sea3": "#2a6cbc",
    "sh0": "#27b3c4", "sh1": "#3cc6d2", "sh2": "#5ad6dc", "sh3": "#34bccb",
    "fm0": "#ffffff", "fm1": "#d8f6ff", "fm2": "#9fe4f2",
    "spk": "#2774c4", "mq0": "#ff5fa2", "mq1": "#ffd84a", "bk": "#e8404a", "lh": "#fff4c8",
    "nt0": "#ffd84a", "nt1": "#ff5fa2", "fs0": "#a8dcfa", "fs1": "#ffffff", "rp0": "#56a3e6", "rp1": "#a8dcfa", "rp2": "#2f74c8",
    "tv": "#8cc6ee",
    "pl0": "#6b4a2e", "pl1": "#9a6c40", "pl2": "#c49556",
    "pf0": "#1f6b3a", "pf1": "#2f9a48", "pf2": "#5cc85a", "pf3": "#a2ec78",
    "um0": "#e8404a", "um1": "#fff4df",
    "sh": "#2f5c33",  # ground shadow on grass
    "shp": "#b8956a",  # ground shadow on path/stone
}
EMISSIVE_NIGHT = {
    "fm0": "#7ffff0", "fm1": "#3fe8e0", "fm2": "#1fb8c8", "lh": "#fff6a0", "tv": "#7fa8ff", "mq0": "#ff4f9a", "mq1": "#ffd84a",
    "bk": "#ff3a3a", "nt0": "#ffd84a", "nt1": "#ff4f9a",
    "win": "#ffd36a", "win2": "#fff1b0", "lamp": "#fff2a8", "neon1": "#ff4f9a", "neon2": "#3ff8ff",
    "scr": "#8ff0ff", "fy": "#ffd84a", "pk": "#ff4f9a", "cy": "#3ff8ff", "y3": "#fff08a", "rd": "#ff4a4a",
}


def _hex(h):
    return tuple(int(h[i:i + 2], 16) / 255 for i in (1, 3, 5))


def _tohex(c):
    return "#" + "".join(f"{max(0, min(255, round(v * 255))):02x}" for v in c)


def _mix(a, b, t):
    return tuple(x * (1 - t) + y * t for x, y in zip(a, b))


def make_golden(day):
    out = {}
    for k, v in day.items():
        c = _hex(v)
        c = _mix(c, (1.0, 0.62, 0.38), 0.18)
        c = tuple(x * 0.97 for x in c)
        out[k] = _tohex(c)
    out["win"], out["win2"] = "#ffcf7a", "#fff0c0"
    return out


def make_night(day):
    out = {}
    for k, v in day.items():
        c = _hex(v)
        h, l, s = colorsys.rgb_to_hls(*c)
        c = _mix(c, (0.10, 0.13, 0.32), 0.58)
        c = tuple(x * 0.85 for x in c)
        out[k] = _tohex(c)
    out.update(EMISSIVE_NIGHT)
    return out


PALETTES = {"day": DAY, "golden": make_golden(DAY), "night": make_night(DAY)}
KEYS = list(DAY.keys())

# ---------------- canvas ----------------
ALPHA = "".join(chr(c) for c in list(range(35, 127)) + list(range(192, 256)) if chr(c) not in "'\\|\"<>&`$")
assert len(ALPHA) > len(KEYS), (len(ALPHA), len(KEYS))


class Img:
    def __init__(s, w, h, fill="g1"):
        s.w, s.h = w, h
        s.p = [[fill] * w for _ in range(h)]
        # Collision footprints and door anchors are recorded by the same code that draws each object,
        # so art and collision can't drift apart. gen_site.py turns them into a 1 px mask and zones.
        s.feet = []    # (x0, y0, x1, y1, v): v=1 solid, v=0 force walkable
        s.doors = {}   # id -> (x0, y0, x1, y1) trigger rect in front of the door

    def foot(s, x0, y0, x1, y1, v=1):
        s.feet.append((int(x0), int(y0), int(x1), int(y1), v))

    def door_at(s, id_, x0, y0, x1, y1):
        s.doors[id_] = (int(x0), int(y0), int(x1), int(y1))

    def px(s, x, y, c):
        if c and 0 <= x < s.w and 0 <= y < s.h:
            s.p[y][x] = c

    def get(s, x, y):
        return s.p[y][x] if 0 <= x < s.w and 0 <= y < s.h else None

    def rect(s, x, y, w, h, c):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                s.px(xx, yy, c)

    def hl(s, x, y, w, c):
        s.rect(x, y, w, 1, c)

    def vl(s, x, y, h, c):
        s.rect(x, y, 1, h, c)

    def box(s, x, y, w, h, c):
        s.hl(x, y, w, c); s.hl(x, y + h - 1, w, c); s.vl(x, y, h, c); s.vl(x + w - 1, y, h, c)

    def disc(s, cx, cy, r, c):
        for yy in range(int(cy - r - 1), int(cy + r + 2)):
            for xx in range(int(cx - r - 1), int(cx + r + 2)):
                if (xx + 0.5 - cx) ** 2 + (yy + 0.5 - cy) ** 2 <= r * r:
                    s.px(xx, yy, c)

    def ell(s, cx, cy, rx, ry, c):
        for yy in range(int(cy - ry - 1), int(cy + ry + 2)):
            for xx in range(int(cx - rx - 1), int(cx + rx + 2)):
                if ((xx + 0.5 - cx) / rx) ** 2 + ((yy + 0.5 - cy) / ry) ** 2 <= 1:
                    s.px(xx, yy, c)

    def shade_where(s, x, y, w, h, mapping):
        for yy in range(y, y + h):
            for xx in range(x, x + w):
                c = s.get(xx, yy)
                if c in mapping:
                    s.px(xx, yy, mapping[c])

    def sprite(s, x, y, rows, cmap):
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch in cmap:
                    s.px(x + i, y + j, cmap[ch])

    def blit(s, other, x, y):
        for j in range(other.h):
            for i in range(other.w):
                s.px(x + i, y + j, other.p[j][i])

    def rle(s):
        idx = {k: i for i, k in enumerate(KEYS)}
        A = ALPHA
        rows = []
        for row in s.p:
            out, cur, n = [], row[0], 0
            for c in row:
                if c == cur and n < 63:
                    n += 1
                else:
                    out.append(A[idx[cur]] + A[n]); cur, n = c, 1
            out.append(A[idx[cur]] + A[n])
            rows.append("".join(out))
        return "|".join(rows)


SHADOW_MAP = {"sd1": "sd0", "sd2": "sd1", "sd3": "sd2", "g0": "sh", "g1": "sh", "g2": "g0", "g3": "g1", "tg1": "tg0", "tg2": "tg1", "tg3": "tg2",
              "p1": "p0", "p2": "shp", "p3": "p1", "s1": "s0", "s2": "s1", "s3": "s2"}

# ---------------- 3x5 font ----------------
FONT = {
    "A": [".#.", "#.#", "###", "#.#", "#.#"], "B": ["##.", "#.#", "##.", "#.#", "##."],
    "C": [".##", "#..", "#..", "#..", ".##"], "D": ["##.", "#.#", "#.#", "#.#", "##."],
    "E": ["###", "#..", "##.", "#..", "###"], "G": [".##", "#..", "#.#", "#.#", ".##"],
    "H": ["#.#", "#.#", "###", "#.#", "#.#"], "I": ["###", ".#.", ".#.", ".#.", "###"],
    "L": ["#..", "#..", "#..", "#..", "###"], "M": ["#.#", "###", "###", "#.#", "#.#"],
    "O": [".#.", "#.#", "#.#", "#.#", ".#."], "R": ["##.", "#.#", "##.", "#.#", "#.#"],
    "Y": ["#.#", "#.#", ".#.", ".#.", ".#."], "T": ["###", ".#.", ".#.", ".#.", ".#."],
    "U": ["#.#", "#.#", "#.#", "#.#", "###"], "S": [".##", "#..", ".#.", "..#", "##."],
    "P": ["##.", "#.#", "##.", "#..", "#.."], "N": ["##.", "#.#", "#.#", "#.#", "#.#"],
    "W": ["#.#", "#.#", "###", "###", "#.#"], "K": ["#.#", "#.#", "##.", "#.#", "#.#"],
    " ": ["..", "..", "..", "..", ".."],
}


def text_w(t):
    return sum(len(FONT[ch][0]) + 1 for ch in t) - 1


def text(img, x, y, t, c):
    for ch in t:
        g = FONT[ch]
        for j, row in enumerate(g):
            for i, v in enumerate(row):
                if v == "#":
                    img.px(x + i, y + j, c)
        x += len(g[0]) + 1


def sign_plate(img, cx, y, label, bg="wd1", fg="c3", edge="wd0"):
    w = text_w(label) + 6
    x = cx - w // 2
    img.rect(x, y, w, 9, bg)
    img.box(x, y, w, 9, "ol")
    img.hl(x + 1, y + 1, w - 2, edge if bg != "wd1" else "wd2")
    img.hl(x + 1, y + 7, w - 2, edge)
    text(img, x + 3, y + 2, label, fg)
    return x, w


# ---------------- terrain ----------------
GRASS_TILE = [
    "................",
    "..3.............",
    ".3.3........0...",
    "...........0.0..",
    "................",
    "......2.........",
    ".....2.2........",
    "................",
    "..........3.....",
    ".0.......3.3....",
    "0.0.............",
    "................",
    "....2...........",
    "...2.2......3...",
    "...........3.3..",
    "................",
]


def grass(img):
    for y in range(img.h):
        for x in range(img.w):
            ch = GRASS_TILE[y % 16][x % 16]
            img.px(x, y, {"0": "g0", "2": "g2", "3": "g3"}.get(ch, "g1"))


def tall_grass(img, tx, ty, tw, th):
    for j in range(th):
        for i in range(tw):
            x0, y0 = (tx + i) * 16, (ty + j) * 16
            img.rect(x0, y0, 16, 16, "tg1")
            for (bx, by) in ((1, 2), (9, 2), (5, 9), (13, 9)):
                # blade clump: dark base, mid body, bright tips
                img.hl(x0 + bx, y0 + by + 5, 6, "tg0")
                for k in range(6):
                    hgt = 5 - abs(k - 2.5) // 1
                    for h in range(int(hgt)):
                        img.px(x0 + bx + k, y0 + by + 5 - h, "tg2" if h > 1 else "tg1")
                    img.px(x0 + bx + k, y0 + by + 5 - int(hgt), "tg3" if k % 2 == 0 else "tg2")
                img.px(x0 + bx, y0 + by + 4, "tg0")


def path_area(img, x, y, w, h, kind="dirt"):
    ramp = ("p0", "p1", "p2", "p3") if kind == "dirt" else ("s0", "s1", "s2", "s3")
    img.rect(x, y, w, h, ramp[2])
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            n = (xx * 7 + yy * 13) % 23
            if n == 0:
                img.px(xx, yy, ramp[1])
            elif n == 5:
                img.px(xx, yy, ramp[3])
    if kind == "stone":
        for yy in range(y, y + h, 8):
            img.hl(x, yy, w, ramp[1])
        for yy in range(y, y + h, 8):
            off = 0 if (yy // 8) % 2 == 0 else 8
            for xx in range(x + off, x + w, 16):
                img.vl(xx, yy, 8, ramp[1])
                img.px(xx + 1, yy + 1, ramp[3])


def path_edges(img, ramp=("p0", "p1", "p2", "p3")):
    """Darken path pixels bordering grass on bottom/right, lighten top/left: gives the raised edge look."""
    pathset = set(ramp) | {"shp"}
    grassset = {"g0", "g1", "g2", "g3"}
    marks = []
    for y in range(img.h):
        for x in range(img.w):
            c = img.get(x, y)
            if c in pathset:
                if img.get(x, y - 1) in grassset:
                    marks.append((x, y, "g0")); marks.append((x, y + 1, ramp[1]))
                if img.get(x, y + 1) in grassset:
                    marks.append((x, y, ramp[0]))
                if img.get(x - 1, y) in grassset:
                    marks.append((x, y, ramp[1]))
                if img.get(x + 1, y) in grassset:
                    marks.append((x, y, ramp[0]))
    for x, y, c in marks:
        img.px(x, y, c)


# ---------------- props ----------------

def tree(img, x, y, size=1.0):
    """Pokémon-style round tree: canopy of clumps, outline, light top-left, trunk."""
    r = 9 * size
    cx, cy = x + 8, y + 9
    # shadow
    img.ell(cx + 2, y + 27, 8 * size, 3, "sh")
    # trunk
    img.foot(x + 5, y + 20, x + 11, y + 26)
    img.rect(x + 6, y + 18, 4, 8, "tr0"); img.rect(x + 7, y + 18, 2, 7, "tr1")
    img.hl(x + 5, y + 25, 6, "tr0")
    # canopy outline then fills
    clumps = [(cx - 4, cy + 2, r * 0.62), (cx + 4, cy + 2, r * 0.62), (cx, cy - 3, r * 0.7), (cx - 5, cy - 2, r * 0.5), (cx + 5, cy - 2, r * 0.5), (cx, cy + 4, r * 0.6)]
    for (a, b, rr) in clumps:
        img.disc(a, b, rr + 1, "ol")
    for (a, b, rr) in clumps:
        img.disc(a, b, rr, "t1")
    for (a, b, rr) in clumps:
        img.disc(a - 1, b - 1, rr - 1.5, "t2")
    for (a, b, rr) in clumps:
        img.disc(a - 2, b - 2, max(1, rr - 3.6), "t3")
    for (a, b, rr) in clumps[2:4]:
        img.px(int(a - 3), int(b - 3), "t4"); img.px(int(a - 2), int(b - 4), "t4")
    # underside darkness
    for xx in range(int(cx - r), int(cx + r) + 1):
        for yy in range(int(cy + 3), int(cy + r + 2)):
            if img.get(xx, yy) in ("t2", "t3"):
                img.px(xx, yy, "t1")
            elif img.get(xx, yy) == "t1" and yy > cy + 6:
                img.px(xx, yy, "t0")


def flowers(img, x, y, c):
    for (dx, dy) in ((1, 1), (6, 3), (3, 6), (9, 0), (11, 5), (8, 8)):
        img.px(x + dx, y + dy, c); img.px(x + dx + 1, y + dy, c); img.px(x + dx, y + dy + 1, c); img.px(x + dx + 1, y + dy + 1, c)
        img.px(x + dx, y + dy, "wh") if c != "wh" else img.px(x + dx, y + dy, "fy")
        img.px(x + dx + 1, y + dy + 2, "g0")


def flower_bed(img, x, y, w, colors=("rd", "fy", "pk", "fb")):
    img.foot(x, y + 2, x + w, y + 10)
    img.rect(x, y, w, 10, "wd1"); img.box(x, y, w, 10, "ol"); img.rect(x + 1, y + 1, w - 2, 7, "wd0")
    for i in range(1, w - 2, 3):
        c = colors[(i // 3) % len(colors)]
        img.px(x + i, y + 2, "g2"); img.px(x + i + 1, y + 3, "g1")
        img.px(x + i, y + 1, c); img.px(x + i + 1, y + 1, c); img.px(x + i, y, c)
    img.hl(x + 1, y + 8, w - 2, "wd2")


def lamp(img, x, y):
    img.foot(x, y + 17, x + 4, y + 22)
    img.ell(x + 2, y + 21, 3, 1.5, "shp")
    img.rect(x + 1, y + 6, 2, 15, "m0"); img.vl(x + 1, y + 6, 15, "m1")
    img.rect(x, y + 20, 4, 2, "m0")
    img.rect(x - 1, y, 6, 6, "ol"); img.rect(x, y + 1, 4, 4, "lamp"); img.px(x, y + 1, "wh")
    img.hl(x - 1, y - 1, 6, "m0")


def bench(img, x, y):
    img.foot(x, y + 2, x + 16, y + 10)
    img.rect(x, y, 16, 3, "wd2"); img.box(x, y, 16, 3, "ol"); img.hl(x + 1, y + 1, 14, "wd3")
    img.rect(x, y + 4, 16, 3, "wd1"); img.box(x, y + 4, 16, 3, "ol")
    img.vl(x + 2, y + 7, 3, "ol"); img.vl(x + 13, y + 7, 3, "ol")


def signpost(img, x, y):
    img.foot(x + 1, y + 7, x + 14, y + 16)
    img.ell(x + 7, y + 15, 6, 1.5, "sh")
    img.rect(x + 6, y + 8, 3, 7, "wd1"); img.vl(x + 6, y + 8, 7, "ol"); img.vl(x + 8, y + 8, 7, "ol")
    img.rect(x, y, 15, 9, "wd2"); img.box(x, y, 15, 9, "ol"); img.hl(x + 1, y + 1, 13, "wd3")
    for i in range(2, 13, 3):
        img.hl(x + i, y + 4, 2, "wd0")


def fence(img, x, y, n, horizontal=True):
    for i in range(n):
        px = x + i * 8 if horizontal else x
        py = y if horizontal else y + i * 8
        img.rect(px + 2, py, 4, 10, "c3"); img.box(px + 2, py, 4, 10, "ol"); img.vl(px + 4, py + 1, 8, "c1")
    if horizontal:
        img.rect(x, y + 3, n * 8, 2, "c2"); img.hl(x, y + 3, n * 8, "c3"); img.hl(x, y + 5, n * 8, "ol")


def mailbox(img, x, y):
    img.foot(x, y + 7, x + 8, y + 14)
    img.rect(x + 3, y + 6, 2, 8, "wd1")
    img.rect(x, y, 8, 7, "rd"); img.box(x, y, 8, 7, "ol"); img.hl(x + 1, y + 1, 6, "r3"); img.vl(x + 7, y + 2, 4, "fy")


def drop_shadow(img, x, y, w, h):
    img.shade_where(x, y, w, h, SHADOW_MAP)


# ---------------- buildings ----------------

def roof_gabled(img, x, y, w, h, ramp):
    """3/4-view roof: shingle rows, light top, dark eave, overhang."""
    r0, r1, r2, r3 = ramp
    img.rect(x, y, w, h, r2)
    for j in range(h):
        t = j / max(1, h - 1)
        base = r3 if t < 0.2 else (r2 if t < 0.65 else r1)
        img.hl(x, y + j, w, base)
    for j in range(3, h - 3, 4):
        img.hl(x, y + j, w, r1 if j / h < 0.65 else r0)
        off = 0 if (j // 4) % 2 == 0 else 3
        for i in range(x + off, x + w, 6):
            img.px(i, y + j + 1, r1)
            img.px(i, y + j + 2, r1)
    # ridge highlight
    img.hl(x + 1, y + 1, w - 2, r3)
    # eave
    img.hl(x, y + h - 2, w, r0); img.hl(x, y + h - 1, w, "ol")
    img.box(x, y, w, h, "ol")
    # side bevel: darker right edge
    img.vl(x + w - 2, y + 1, h - 3, r1)
    img.vl(x + 1, y + 1, h - 3, r3)


def wall(img, x, y, w, h, ramp=("c0", "c1", "c2", "c3")):
    c0, c1, c2, c3 = ramp
    img.rect(x, y, w, h, c2)
    img.hl(x, y, w, c0); img.hl(x, y + 1, w, c1)  # shadow under eave
    img.vl(x + w - 2, y, h, c1)
    img.hl(x, y + h - 2, w, c1)
    img.box(x, y, w, h, "ol")


def window(img, x, y, w=10, h=8, frame="wd1"):
    img.rect(x, y, w, h, "win"); img.box(x - 1, y - 1, w + 2, h + 2, "ol")
    img.hl(x, y, w, frame); img.vl(x + w // 2, y, h, frame); img.hl(x, y + h // 2, w, frame)
    img.px(x + 1, y + 1, "win2"); img.px(x + 2, y + 1, "win2"); img.px(x + 1, y + 2, "win2")
    img.px(x + w // 2 + 1, y + h // 2 + 1, "win2")
    img.hl(x - 1, y + h + 1, w + 2, "c1")


def door(img, x, y, w=10, h=13, c=("wd0", "wd1", "wd2")):
    img.rect(x, y, w, h, c[1]); img.box(x - 1, y - 1, w + 2, h + 1, "ol")
    img.vl(x + w // 2, y, h, c[0]); img.hl(x, y, w, c[2])
    img.px(x + w // 2 - 2, y + h // 2, "fy"); img.px(x + w // 2 + 2, y + h // 2, "fy")
    # step
    img.rect(x - 2, y + h, w + 4, 3, "s2"); img.box(x - 2, y + h, w + 4, 3, "ol"); img.hl(x - 1, y + h + 1, w + 2, "s3")


def house_home(img, x, y):
    W, H = 80, 64
    img.foot(x - 3, y - 2, x + W + 3, y + H - 2)
    img.door_at("home", x + 30, y + H - 4, x + 50, y + H + 6)
    drop_shadow(img, x + W, y + 22, 5, H - 20); drop_shadow(img, x + 3, y + H, W, 4)
    # chimney
    img.rect(x + 56, y - 4, 9, 14, "r1"); img.box(x + 56, y - 4, 9, 14, "ol"); img.hl(x + 57, y - 3, 7, "s3"); img.hl(x + 56, y - 5, 9, "ol")
    for k, (dx, dy) in enumerate(((0, -9), (3, -14), (-1, -19))):
        img.disc(x + 60 + dx, y + dy, 2.5 - k * 0.4, "s3")
    roof_gabled(img, x - 3, y + 2, W + 6, 30, ("r0", "r1", "r2", "r3"))
    wall(img, x, y + 32, W, H - 32)
    window(img, x + 8, y + 40); window(img, x + W - 18, y + 40)
    img.shade_where(x + 8, y + 40, 10, 8, {"win": "tv"})
    # flower boxes under windows
    for wx in (x + 7, x + W - 19):
        img.rect(wx, y + 50, 12, 3, "wd1"); img.box(wx, y + 50, 12, 3, "ol")
        for i in range(1, 11, 2):
            img.px(wx + i, y + 49, ("rd", "fy", "pk")[i % 3])
    door(img, x + 35, y + 46, 10, 15)
    sign_plate(img, x + 40, y + 34, "HOME", bg="wd2", fg="ol", edge="wd1")


def lab(img, x, y):
    W, H = 96, 76
    img.foot(x - 2, y - 6, x + W + 2, y + H)
    img.door_at("lab", x + 36, y + H - 2, x + 60, y + H + 8)
    drop_shadow(img, x + W, y + 18, 6, H - 16); drop_shadow(img, x + 3, y + H, W, 5)
    # flat roof slab with rooftop units
    img.rect(x - 2, y + 6, W + 4, 18, "l2")
    for j in range(6, 24):
        img.hl(x - 2, y + j, W + 4, "l3" if j < 9 else ("l2" if j < 18 else "l1"))
    img.box(x - 2, y + 6, W + 4, 18, "ol"); img.hl(x - 2, y + 22, W + 4, "l0")
    # vents / AC units
    for ux in (x + 8, x + 22):
        img.rect(ux, y + 9, 10, 8, "m2"); img.box(ux, y + 9, 10, 8, "ol"); img.hl(ux + 1, y + 10, 8, "m3")
        for k in range(3):
            img.hl(ux + 2, y + 12 + k * 2 - 1, 6, "m1")
    # satellite dish on roof
    img.rect(x + 74, y + 4, 3, 10, "m0")
    img.ell(x + 76, y - 1, 10, 7, "ol"); img.ell(x + 76, y - 1, 9, 6, "m3"); img.ell(x + 77, y, 6, 4, "m2")
    img.px(x + 76, y - 1, "ol"); img.rect(x + 75, y - 4, 2, 4, "m0"); img.px(x + 75, y - 6, "rd")
    # glass curtain wall
    wy = y + 24
    img.rect(x, wy, W, H - 24, "gl1"); img.box(x, wy, W, H - 24, "ol")
    for i in range(1, 8):
        img.vl(x + i * 12, wy, H - 24, "m1")
    img.hl(x, wy + 18, W, "m1")
    # reflections: diagonal bands
    for xx in range(x + 1, x + W - 1):
        for yy in range(wy + 1, y + H - 1):
            d = (xx - yy) % 28
            if d < 3:
                img.px(xx, yy, "gl2")
            elif d == 3:
                img.px(xx, yy, "gl3")
            if yy > wy + 18 and img.get(xx, yy) == "gl1" and (xx + yy) % 2 == 0:
                img.px(xx, yy, "gl0")
    for i in range(1, 8):
        img.vl(x + i * 12, wy, H - 24, "m1")
    img.hl(x, wy + 18, W, "m1"); img.hl(x, wy, W, "l0")
    # lit monitors visible inside (cyan glow)
    for mx in (x + 4, x + 16, x + 64, x + 76):
        img.rect(mx + 1, wy + 23, 6, 4, "scr"); img.box(mx, wy + 22, 8, 6, "ol")
    # sliding door
    dx = x + 38
    img.rect(dx, wy + 28, 20, H - 24 - 28, "gl2"); img.box(dx - 1, wy + 27, 22, H - 24 - 27, "ol"); img.vl(dx + 10, wy + 28, H - 52, "ol")
    img.rect(dx - 4, y + H, 28, 3, "s2"); img.box(dx - 4, y + H, 28, 3, "ol")
    # signage: teal plate with LAB + flask icon
    sx, sw = sign_plate(img, x + W // 2, wy + 7, "LAB", bg="l1", fg="wh", edge="l0")
    img.sprite(sx - 10, wy + 6, ["..##..", "..##..", ".#..#.", "#.cc.#", "#cccc#", ".####."], {"#": "ol", "c": "cy"})
    img.sprite(sx + sw + 3, wy + 6, ["..##..", "..##..", ".#..#.", "#.pp.#", "#pppp#", ".####."], {"#": "ol", "p": "pk"})


def clock_gate(img, cx, y):
    """Original four-minaret clock gate (echoes Charminar, not a copy)."""
    bw, bh = 52, 62
    x = cx - bw // 2
    img.foot(cx - 36, y - 20, cx + 38, y + bh)
    img.door_at("gate", cx - 12, y + bh - 2, cx + 12, y + bh + 8)
    drop_shadow(img, x + bw + 6, y + 20, 5, bh - 18); drop_shadow(img, x, y + bh, bw + 10, 5)
    # body (sandstone = wall ramp with warmer tone)
    img.rect(x, y + 14, bw, bh - 14, "c2")
    for j in range(y + 14, y + bh):
        img.vl(x + bw - 3, j, 1, "c1"); img.vl(x + bw - 2, j, 1, "c0")
    img.box(x, y + 14, bw, bh - 14, "ol")
    # cornice bands
    for by in (y + 14, y + 34):
        img.rect(x - 2, by, bw + 4, 4, "c3"); img.box(x - 2, by, bw + 4, 4, "ol"); img.hl(x - 1, by + 2, bw + 2, "c1")
    # small arched balcony openings on upper storey
    for ax in range(x + 6, x + bw - 8, 10):
        img.rect(ax, y + 22, 6, 9, "wd0"); img.disc(ax + 3, y + 22, 3, "wd0"); img.box(ax - 1, y + 21, 8, 11, "ol")
        img.px(ax + 1, y + 23, "c0")
    # main arch
    ax, aw = cx - 11, 22
    img.rect(ax, y + 44, aw, bh - 44, "wd0")
    img.disc(cx, y + 45, 11, "wd0")
    for t in range(0, 180, 3):
        a = math.radians(t)
        img.px(int(cx + 12 * math.cos(a)), int(y + 45 - 12 * math.sin(a)), "ol")
    img.vl(ax - 1, y + 45, bh - 45, "ol"); img.vl(ax + aw, y + 45, bh - 45, "ol")
    # view through arch: grass + path beyond
    img.rect(ax, y + bh - 8, aw, 7, "g2"); img.rect(ax + 7, y + bh - 8, 8, 7, "p2")
    # clock face
    img.disc(cx, y + 26, 7, "ol"); img.disc(cx, y + 26, 6, "c3"); img.disc(cx - 1, y + 25, 3, "wh")
    img.vl(cx, y + 21, 5, "ol"); img.hl(cx, y + 26, 4, "rd")
    for (dx, dy) in ((0, -5), (5, 0), (0, 5), (-5, 0)):
        img.px(cx + dx, y + 26 + dy, "s0")
    # parapet merlons
    for i in range(x + 2, x + bw - 2, 6):
        img.rect(i, y + 8, 4, 6, "c3"); img.box(i, y + 8, 4, 6, "ol")
    # minarets
    for mx in (x - 8, x + bw):
        img.rect(mx, y + 2, 9, bh - 2, "c2")
        img.vl(mx + 6, y + 2, bh - 2, "c1"); img.vl(mx + 7, y + 2, bh - 2, "c0"); img.vl(mx + 1, y + 2, bh - 2, "c3")
        img.box(mx, y + 2, 9, bh - 2, "ol")
        for band in (y + 14, y + 34, y + 50):
            img.rect(mx - 2, band, 13, 3, "c3"); img.box(mx - 2, band, 13, 3, "ol")
        # dome
        img.disc(mx + 4.5, y - 2, 6, "ol"); img.disc(mx + 4.5, y - 2, 5, "l2"); img.disc(mx + 3.5, y - 3, 2.5, "l3"); img.rect(mx + 1, y + 1, 7, 2, "l1")
        img.vl(mx + 4, y - 11, 4, "y1"); img.px(mx + 4, y - 12, "y3")
    sign_plate(img, cx, y + 4, "ABOUT", bg="y1", fg="ol", edge="y0")


def gallery(img, x, y):
    W, H = 96, 72
    img.foot(x - 4, y - 6, x + W + 4, y + H)
    img.door_at("gallery", x + 38, y + H - 2, x + 58, y + H + 8)
    drop_shadow(img, x + W, y + 22, 6, H - 20); drop_shadow(img, x + 3, y + H, W, 5)
    # roof (orange tiles) with pediment front
    roof_gabled(img, x - 3, y + 6, W + 6, 22, ("o0", "o1", "o2", "o3"))
    # pediment triangle on front
    for j in range(12):
        half = int(j * 3.4)
        img.hl(x + W // 2 - half, y + 16 + j, half * 2 + 1, "s3" if j < 10 else "s2")
        img.px(x + W // 2 - half - 1, y + 16 + j, "ol"); img.px(x + W // 2 + half + 1, y + 16 + j, "ol")
    img.disc(x + W // 2, y + 23, 3, "y2"); img.box(x + W // 2 - 2, y + 22, 5, 3, "ol")
    # entablature
    img.rect(x - 2, y + 28, W + 4, 5, "s3"); img.box(x - 2, y + 28, W + 4, 5, "ol"); img.hl(x - 1, y + 31, W + 2, "s1")
    # stone wall + columns
    img.rect(x, y + 33, W, H - 33, "s1"); img.box(x, y + 33, W, H - 33, "ol")
    for cxp in range(x + 5, x + W - 4, 15):
        img.rect(cxp, y + 33, 6, H - 37, "s3"); img.vl(cxp + 4, y + 33, H - 37, "s2"); img.vl(cxp + 5, y + 33, H - 37, "s1")
        img.box(cxp - 1, y + 33, 8, H - 37, "ol"); img.rect(cxp - 2, y + 33, 10, 2, "s3"); img.box(cxp - 2, y + 33, 10, 2, "ol")
    # steps
    for k in range(3):
        img.rect(x - 2 + k * 2, y + H - 4 + k * 2, W + 4 - k * 4, 2, "s3" if k % 2 == 0 else "s2")
    img.hl(x - 2, y + H - 4, W + 4, "ol")
    # big framed painting banner between columns (colourful)
    px0, py0 = x + 26, y + 37
    img.rect(px0 - 2, py0 - 2, 44, 24, "y1"); img.box(px0 - 3, py0 - 3, 46, 26, "ol"); img.box(px0 - 1, py0 - 1, 42, 22, "y3")
    # painting: sunset over hills
    for j in range(20):
        img.hl(px0, py0 + j, 40, ("o3", "o2", "pk", "v2", "v1")[min(4, j // 4)])
    img.disc(px0 + 26, py0 + 9, 4, "y3")
    for i in range(40):
        hh = int(5 + 3 * math.sin(i / 5.0))
        img.vl(px0 + i, py0 + 20 - hh, hh, "t2" if i < 20 else "t1")
    door(img, x + 43, y + H - 17, 10, 11, ("wd0", "wd1", "wd2"))
    sign_plate(img, x + W // 2, y + 6, "GALLERY", bg="o1", fg="wh", edge="o0")


def arcade(img, x, y):
    W, H = 96, 62
    img.foot(x - 4, y - 8, x + W + 4, y + H - 2)
    img.door_at("arcade", x + 38, y + H - 4, x + 58, y + H + 6)
    drop_shadow(img, x + W, y + 18, 6, H - 16); drop_shadow(img, x + 3, y + H, W, 5)
    roof_gabled(img, x - 3, y + 4, W + 6, 20, ("v0", "v1", "v2", "v3"))
    # marquee board with chase lights
    mx, mw = x + 14, W - 28
    img.rect(mx, y - 6, mw, 18, "v0"); img.box(mx, y - 6, mw, 18, "ol")
    for i in range(mx + 2, mx + mw - 2, 3):
        img.px(i, y - 4, "mq0" if (i // 3) % 2 else "mq1"); img.px(i, y + 9, "mq1" if (i // 3) % 2 else "mq0")
    for j in range(y - 4, y + 10, 3):
        img.px(mx + 2, j, "mq0" if (j // 3) % 2 else "mq1"); img.px(mx + mw - 3, j, "mq1" if (j // 3) % 2 else "mq0")
    text(img, mx + (mw - text_w("ARCADE")) // 2, y + 1, "ARCADE", "neon2")
    # joystick icon on marquee left
    img.sprite(mx + 5, y - 1, [".rr.", ".rr.", "..#.", "####"], {"r": "neon1", "#": "wh"})
    img.sprite(mx + mw - 10, y - 1, [".rr.", ".rr.", "..#.", "####"], {"r": "neon1", "#": "wh"})
    # wall dark violet
    wall(img, x, y + 24, W, H - 24, ("v0", "v1", "v1", "v2"))
    img.shade_where(x + 1, y + 26, W - 2, H - 27, {"v1": "v1"})
    # windows showing arcade cabinets with glowing screens
    for wx in (x + 6, x + W - 34):
        img.rect(wx, y + 30, 28, 22, "ol"); img.rect(wx + 1, y + 31, 26, 20, "b0")
        for k, cxp in enumerate((wx + 3, wx + 15)):
            img.rect(cxp, y + 35, 10, 16, "v1"); img.box(cxp, y + 35, 10, 16, "ol")
            img.rect(cxp + 2, y + 37, 6, 5, ("scr", "neon1")[k]); img.px(cxp + 2, y + 37, "wh")
            img.rect(cxp + 2, y + 44, 6, 2, "m2"); img.px(cxp + 3, y + 43, "rd"); img.px(cxp + 6, y + 44, "fy")
        img.hl(wx + 1, y + 31, 26, "gl2")
    door(img, x + 43, y + 38, 10, 21, ("ol", "neon1", "pk"))
    img.rect(x + 44, y + 40, 8, 6, "neon2")


def radio(img, x, y):
    # tall lattice tower (red/white) with a small studio hut at the base
    tx, top, base = x + 26, y - 4, y + 72
    img.foot(tx - 8, y + 26, tx + 12, y + 44)          # tower legs (v1 let you walk through them)
    img.foot(x - 4, y + 40, x + 56, y + 82)            # studio hut
    img.door_at("radio", x + 28, y + 80, x + 46, y + 90)
    drop_shadow(img, tx + 6, top + 20, 4, base - top - 22)
    for yy in range(top, base):
        spread = (yy - top) // 7
        seg = ((yy - top) // 10) % 2
        col = "rd" if seg == 0 else "wh"
        img.px(tx - spread, yy, "ol"); img.px(tx - spread + 1, yy, col)
        img.px(tx + 2 + spread, yy, "ol"); img.px(tx + 1 + spread, yy, col)
        if (yy - top) % 7 == 0:
            img.hl(tx - spread, yy, 4 + spread * 2, "ol")
        if (yy - top) % 7 == 3:
            for k in range(-spread + 1, spread + 2):
                if (k + yy) % 2 == 0:
                    img.px(tx + k, yy, "m1")
    img.disc(tx + 1, top - 2, 2.5, "ol"); img.disc(tx + 1, top - 2, 1.6, "bk"); img.px(tx, top - 3, "wh")
    # broadcast arcs + music notes
    for r, c in ((7, "fy"), (11, "pk")):
        for t in range(25, 70, 4):
            a = math.radians(t)
            img.px(int(tx + 1 + r * math.cos(a)), int(top - 2 - r * math.sin(a)), c)
            img.px(int(tx + 1 - r * math.cos(a)), int(top - 2 - r * math.sin(a)), c)
    NOTE = ["..##", "..#.", "..#.", "###.", "##.."]
    img.sprite(tx + 12, top + 8, NOTE, {"#": "nt0"}); img.sprite(tx - 16, top + 16, NOTE, {"#": "nt1"})
    # hut
    hx, hy, hw, hh = x, y + 44, 52, 40
    drop_shadow(img, hx + hw, hy + 14, 5, hh - 12); drop_shadow(img, hx + 3, hy + hh, hw, 4)
    roof_gabled(img, hx - 3, hy, hw + 6, 16, ("b0", "b1", "b2", "b3"))
    wall(img, hx, hy + 16, hw, hh - 16)
    window(img, hx + 5, hy + 22, 9, 7)
    door(img, hx + 32, hy + 24, 10, 13)
    sign_plate(img, hx + 22, hy + 4, "RADIO", bg="b1", fg="wh", edge="b0")


def fountain(img, cx, cy):
    img.foot(cx - 20, cy - 10, cx + 21, cy + 12)
    img.ell(cx, cy + 2, 20, 10, "ol"); img.ell(cx, cy + 2, 19, 9, "s2"); img.ell(cx, cy + 1, 16, 7, "s3")
    img.ell(cx, cy + 2, 15, 6, "w1"); img.ell(cx - 2, cy + 1, 10, 3.5, "w2")
    for (dx, dy) in ((-8, 2), (6, 3), (-2, 4), (10, 0)):
        img.hl(cx + dx, cy + dy, 3, "w3")
    img.rect(cx - 3, cy - 8, 6, 10, "s1"); img.box(cx - 3, cy - 8, 6, 10, "ol"); img.vl(cx - 2, cy - 7, 8, "s3")
    img.ell(cx, cy - 9, 6, 2.5, "ol"); img.ell(cx, cy - 9, 5, 1.6, "w2")
    for k, (dx, dy) in enumerate(((-4, -13), (0, -15), (4, -13), (-6, -10), (6, -10), (-2, -17), (2, -17))):
        img.px(cx + dx, cy + dy, "fs0" if k % 2 else "fs1"); img.px(cx + dx, cy + dy + 1, "fs1" if k % 2 else "fs0")


def pond(img, x, y, w, h):
    cx, cy = x + w / 2, y + h / 2
    # ellipse footprint, one row at a time, so you can walk right up to the bank
    for yy in range(y, y + h):
        t = (yy + 0.5 - cy) / (h / 2)
        if abs(t) < 1:
            half = (w / 2) * math.sqrt(1 - t * t)
            img.foot(cx - half, yy, cx + half + 1, yy + 1)
    img.ell(cx, cy, w / 2 + 1, h / 2 + 1, "ol"); img.ell(cx, cy, w / 2, h / 2, "w1")
    img.ell(cx, cy + 1, w / 2 - 2, h / 2 - 2, "w1"); img.ell(cx - 2, cy - 2, w / 2 - 5, h / 2 - 5, "w2")
    for k, (dx, dy) in enumerate(((-10, -4), (4, -6), (8, 3), (-4, 5), (-14, 1), (12, -1))):
        img.hl(int(cx + dx), int(cy + dy), 4, ("rp0", "rp1", "rp2")[k % 3])
    # shoreline top darker (bank)
    for xx in range(x, x + w):
        for yy in range(y, y + h):
            if img.get(xx, yy) == "w1" and img.get(xx, yy - 2) == "ol":
                img.px(xx, yy, "w0")
    # lily pads
    for (dx, dy) in ((-12, 3), (10, -2)):
        img.ell(cx + dx, cy + dy, 3, 2, "g2"); img.px(int(cx + dx), int(cy + dy) - 1, "pk")




# ---------------- beach ----------------

def sea_and_shore(img, y_shore, y_end):
    """Sand above, turquoise shallows, deep sea. Pixels get cycling keys so palette rotation moves the waves."""
    W = img.w
    for x in range(W):
        sy = int(y_shore + 3 * math.sin(x / 13.0) + 2 * math.sin(x / 5.0 + 1))
        for y in range(sy, y_end):
            d = y - sy
            band = (y + int(2.2 * math.sin(x / 9.0 + y / 6.0))) // 2
            if d < 2:
                img.px(x, y, "fm%d" % ((x // 3 + d) % 3))
            elif d < 18:
                img.px(x, y, "sh%d" % (band % 4))
                if (x * 13 + y * 7) % 41 == 0:
                    img.px(x, y, "fm2")
            else:
                img.px(x, y, "sea%d" % (band % 4))
                if (x * 17 + y * 11) % 97 == 0:
                    img.px(x, y, "spk"); img.px(x + 1, y, "spk")
        # wet sand line just above the foam
        img.px(x, sy - 1, "sd0"); img.px(x, sy - 2, "sd1")


def sand(img, x, y, w, h):
    for yy in range(y, y + h):
        for xx in range(x, x + w):
            n = (xx * 7 + yy * 13) % 29
            img.px(xx, yy, "sd1" if n == 0 else ("sd3" if n == 7 else "sd2"))
    # dithered grass->sand edge
    for xx in range(x, x + w):
        for k in range(4):
            if (xx + k) % (k + 2) == 0:
                img.px(xx, y + k, "g2" if k < 2 else "g3")


def boardwalk(img, x, y, w, h):
    img.rect(x, y, w, h, "wd2")
    for xx in range(x, x + w, 4):
        img.vl(xx, y, h, "wd1")
        if (xx // 4) % 3 == 0:
            img.px(xx + 2, y + h // 2, "wd0")
    img.hl(x, y, w, "wd3"); img.hl(x, y + h - 1, w, "wd0"); img.hl(x, y + h, w, "ol")


def pier(img, x, y, w, h):
    img.foot(x + 1, y, x + w - 1, y + h, 0)            # deck is walkable over the water
    # posts under the deck, visible in water
    for py in range(y + 6, y + h, 10):
        img.rect(x - 1, py, 2, 5, "wd0"); img.rect(x + w - 1, py, 2, 5, "wd0")
    img.rect(x, y, w, h, "wd2")
    for yy in range(y, y + h, 4):
        img.hl(x, yy, w, "wd1")
        if (yy // 4) % 2 == 0:
            img.px(x + 3, yy + 2, "wd0"); img.px(x + w - 4, yy + 2, "wd0")
    img.vl(x, y, h, "ol"); img.vl(x + w - 1, y, h, "ol")
    img.vl(x + 1, y, h, "wd3")


def lighthouse(img, cx, base):
    H = 52
    top = base - H
    img.foot(cx - 9, top + 4, cx + 10, base)
    img.ell(cx + 3, base + 1, 11, 3, "sea0")
    for yy in range(top + 10, base):
        t = (yy - top - 10) / (H - 10)
        half = int(5 + 3 * t)
        stripe = ((yy - top) // 8) % 2
        col_l, col_m, col_r = ("r3", "r2", "r1") if stripe == 0 else ("wh", "c3", "c1")
        img.px(cx - half, yy, "ol"); img.px(cx + half, yy, "ol")
        img.hl(cx - half + 1, yy, 2, col_l); img.hl(cx - half + 3, yy, half * 2 - 5, col_m); img.hl(cx + half - 2, yy, 2, col_r)
    img.hl(cx - 9, base - 1, 19, "ol")
    # gallery + lamp room
    img.rect(cx - 8, top + 8, 17, 3, "m1"); img.box(cx - 8, top + 8, 17, 3, "ol")
    img.rect(cx - 4, top, 9, 8, "lh"); img.box(cx - 5, top - 1, 11, 10, "ol"); img.vl(cx, top, 8, "m1")
    img.rect(cx - 6, top - 5, 13, 4, "r1"); img.box(cx - 6, top - 5, 13, 4, "ol"); img.px(cx, top - 7, "ol"); img.px(cx, top - 6, "y2")
    img.rect(cx - 1, base - 9, 3, 7, "wd0"); img.box(cx - 2, base - 10, 5, 9, "ol")


def palm(img, x, base, lean=1, h=30):
    """Leaning segmented trunk + 7 fronds + coconuts. (x, base) = trunk foot."""
    img.foot(x - 3, base - 5, x + 4, base + 1)
    img.ell(x + lean * 10, base + 1, 9, 2.5, "shp" if img.get(x, base) in ("sd1", "sd2", "sd3") else "sh")
    pts = []
    for i in range(h):
        t = i / h
        px_ = x + int(lean * 9 * t * t)
        pts.append((px_, base - i))
    for i, (px_, py) in enumerate(pts):
        seg = (i // 3) % 2
        img.px(px_ - 2, py, "ol"); img.px(px_ + 2, py, "ol")
        img.px(px_ - 1, py, "pl2" if seg else "pl1"); img.px(px_, py, "pl1" if seg else "pl2"); img.px(px_ + 1, py, "pl0")
        if i % 3 == 0:
            img.hl(px_ - 1, py, 3, "pl0")
    cx, cy = pts[-1]
    fronds = [(-1, -0.25, 16), (1, -0.25, 16), (-1, 0.35, 15), (1, 0.35, 15), (-0.35, -1, 10), (0.4, -1, 10), (-0.2, 0.9, 9)]
    for (dx, dy, L) in fronds:
        n = math.hypot(dx, dy); dx, dy = dx / n, dy / n
        for k in range(L):
            fx = cx + dx * k
            fy = cy + dy * k + 0.035 * k * k * (1 if abs(dx) > 0.5 else 0.4)
            wdt = max(1, int(4.2 * math.sin(math.pi * (k + 1) / (L + 1))))
            for w_ in range(-wdt, wdt + 1):
                ox, oy = -dy * w_, dx * w_
                c = "pf3" if w_ < -wdt + 1 and k < L - 3 else ("pf2" if w_ <= 0 else "pf1")
                img.px(int(fx + ox), int(fy + oy), c)
            img.px(int(fx - dy * (wdt + 1)), int(fy + dx * (wdt + 1)), "pf0")
            img.px(int(fx + dy * (wdt + 1)), int(fy - dx * (wdt + 1)), "ol")
            img.px(int(fx), int(fy), "pf0" if k % 4 == 3 else img.get(int(fx), int(fy)))
    for (dx, dy) in ((-2, 2), (1, 3), (3, 1)):
        img.disc(cx + dx, cy + dy, 1.8, "ol"); img.disc(cx + dx, cy + dy, 1.1, "wd1"); img.px(cx + dx - 1, cy + dy - 1, "wd3")


def umbrella(img, cx, y):
    img.foot(cx - 2, y + 15, cx + 3, y + 22)
    img.ell(cx + 4, y + 22, 11, 3, "sd0")
    img.vl(cx, y + 6, 16, "ol"); img.vl(cx + 1, y + 6, 16, "wd3")
    for j in range(8):
        half = 3 + j * 1.6
        for xx in range(int(cx - half), int(cx + half) + 1):
            seg = int((xx - cx + 20) // 4) % 2
            img.px(xx, y + j, "um0" if seg else "um1")
        img.px(int(cx - half) - 1, y + j, "ol"); img.px(int(cx + half) + 1, y + j, "ol")
    img.hl(int(cx - 14), y + 8, 30, "ol")
    img.px(cx, y - 1, "ol")


def towel(img, x, y, c1="b2", c2="wh"):
    for j in range(8):
        img.hl(x, y + j, 18, c1 if (j // 2) % 2 == 0 else c2)
    img.box(x - 1, y - 1, 20, 10, "ol")


def sandcastle(img, x, y):
    img.foot(x, y + 4, x + 18, y + 14)
    img.rect(x, y + 6, 18, 8, "sd1"); img.box(x, y + 6, 18, 8, "ol"); img.hl(x + 1, y + 7, 16, "sd3")
    for tx in (x + 1, x + 12):
        img.rect(tx, y, 5, 8, "sd1"); img.box(tx, y, 5, 8, "ol"); img.px(tx + 1, y + 1, "sd3")
    img.rect(x + 7, y + 9, 4, 5, "sd0"); img.vl(x + 3, y - 4, 4, "ol"); img.rect(x + 4, y - 4, 3, 2, "rd")


def starfish(img, x, y, c="o2"):
    img.sprite(x, y, ["..#..", ".###.", "#####", ".#.#.", "#...#"], {"#": c})


def shell(img, x, y):
    img.sprite(x, y, [".##.", "#ww#", "#ww#", ".##."], {"#": "pk", "w": "wh"})


def surfboard(img, x, y, c="b2"):
    img.foot(x - 1, y + 2, x + 7, y + 19)
    img.ell(x + 3, y + 9, 3.5, 10, "ol"); img.ell(x + 3, y + 9, 2.6, 9, c); img.vl(x + 3, y + 1, 16, "wh")


def bottle(img, x, y):
    img.sprite(x, y, [".oo.....", "o##o....", "o###oooo", "o#w####c", "o###oooo", "o##o....", ".oo....."], {"o": "ol", "#": "gl2", "w": "wh", "c": "wd2"})


def hibiscus(img, x, y):
    img.disc(x + 4, y + 5, 5, "ol"); img.disc(x + 4, y + 5, 4, "pf1"); img.disc(x + 3, y + 4, 2, "pf2")
    for (dx, dy) in ((1, 2), (6, 3), (3, 7)):
        img.disc(x + dx, y + dy, 1.6, "rd"); img.px(x + dx, y + dy, "fy")

# ---------------- characters (16x20) ----------------
HERO_DOWN = [
    "....oooooo......",
    "...ohhhhhho.....",
    "..ohhhHHhhho....",
    "..ohhHHHHhho....",
    ".kohhhhhhhhok...",
    ".kkossssssokk...",
    ".kkosesseso.k...",
    "..kosssssso.....",
    "...ossmmsso.....",
    "...oojjjjoo.....",
    "..ojJJjjJJjo....",
    ".osojJjjjJjoso..",
    ".osojjjjjjjoso..",
    "..oojjjjjjoo....",
    "...oppppppo.....",
    "...opp..ppo.....",
    "...opo..opo.....",
    "...oKKo.oKKo....",
    "...oooo.oooo....",
    "................",
]
HERO_UP = [
    "....oooooo......",
    "...ohhhhhho.....",
    "..ohhhHHhhho....",
    "..ohhHHHHhho....",
    ".kohhhhhhhhok...",
    ".kkohhhhhhokk...",
    ".kkohhhhhho.k...",
    "..kohhhhhho.....",
    "...osssssso.....",
    "...oojjjjoo.....",
    "..ojjjjjjjjo....",
    ".osojjJJjjjoso..",
    ".osojjjjjjjoso..",
    "..oojjjjjjoo....",
    "...oppppppo.....",
    "...opp..ppo.....",
    "...opo..opo.....",
    "...oKKo.oKKo....",
    "...oooo.oooo....",
    "................",
]
HERO_SIDE = [
    ".....oooooo.....",
    "....ohhhhhho....",
    "...ohhhHHhhho...",
    "...ohhHHHhsso...",
    "...okkhhhssso...",
    "...okkhhsseso...",
    "...okkhhsssso...",
    "....okkhsssmo...",
    ".....ossssoo....",
    ".....ojjjjo.....",
    "....ojJJjjjo....",
    "....ojjsjjjo....",
    "....ojjsojjo....",
    "....oojjjjoo....",
    ".....opppppo....",
    ".....oppoppo....",
    ".....opo.opo....",
    "....oKKo.oKKo...",
    "....oooo.oooo...",
    "................",
]
GUIDE = [
    "....oooooo......",
    "...oHHHHHHo.....",
    "..oHHHHHHHHo....",
    "..oHssssssHo....",
    "..osseessesso...",
    "..ossggssggso...",
    "...osssmsso.....",
    "....ossssso.....",
    "...occcccccoo...",
    "..occCccccCcco..",
    ".osoccccccccoso.",
    ".osocccbbcccoso.",
    "..oocccbbccco...",
    "...occcccccco...",
    "...occccccccco..",
    "....oppo.oppo...",
    "....oppo.oppo...",
    "....oKKo.oKKo...",
    "....oooo.oooo...",
    "................",
]
CMAP = {"o": "ol", "h": "hr0", "H": "hr1", "s": "sk1", "e": "ol", "m": "sk0", "k": "hp0", "j": "ja1", "J": "ja2",
        "p": "pn1", "K": "hp1", "c": "coat1", "C": "coat0", "b": "cy", "g": "m2"}


def char(img, x, y, rows):
    img.ell(x + 7.5, y + 19, 5.5, 1.6, "sh")
    img.sprite(x, y, rows, CMAP)
    # headphone accent on side views
    return img


# ---------------- scenes ----------------

def overworld():
    W, H = 448, 408
    img = Img(W, H)
    grass(img)
    sand(img, 0, 300, W, 60)
    sea_and_shore(img, 352, H)
    # streets
    path_area(img, 16, 176, 416, 32)
    path_area(img, 208, 208, 32, 76)
    path_area(img, 66, 112, 26, 64)
    path_area(img, 357, 108, 26, 68)
    path_area(img, 160, 112, 128, 64, kind="stone")
    path_area(img, 208, 96, 32, 16, kind="stone")
    path_edges(img)
    path_edges(img, ("s0", "s1", "s2", "s3"))
    boardwalk(img, 16, 282, 416, 16)           # seafront promenade
    pier(img, 212, 298, 24, 84)
    img.rect(198, 372, 52, 22, "wd2"); img.box(198, 372, 52, 22, "ol")
    for yy in range(373, 393, 4):
        img.hl(199, yy, 50, "wd1")
    img.hl(199, 373, 50, "wd3")
    # tall grass
    tall_grass(img, 1, 7, 2, 3)
    tall_grass(img, 25, 7, 2, 3)
    # jungle canopy along the top, palms down the sides
    for tx in range(-8, W, 16):
        tree(img, tx, -14)
    for tx in range(0, W, 32):
        tree(img, tx - 8, 2)
    for ty in range(16, 120, 18):
        tree(img, -6, ty); tree(img, W - 10, ty + 8)
    for ty, lean in ((150, 1), (210, 1)):
        palm(img, 6, ty, lean=lean, h=28)
    for ty in (160, 236):
        palm(img, W - 8, ty, lean=-1, h=28)
    # buildings
    lab(img, 30, 34)
    clock_gate(img, 224, 40)
    gallery(img, 322, 34)
    palm(img, 150, 118, lean=1, h=26); palm(img, 298, 118, lean=-1, h=26)
    fountain(img, 224, 146)
    for lx, ly in ((166, 116), (278, 116), (166, 150), (278, 150)):
        lamp(img, lx, ly)
    bench(img, 178, 160); bench(img, 254, 160)
    flower_bed(img, 172, 114, 32); flower_bed(img, 244, 114, 32)
    radio(img, 372, 196)
    house_home(img, 32, 214)
    arcade(img, 256, 218)
    pond(img, 124, 232, 60, 30)
    mailbox(img, 102, 262)
    signpost(img, 108, 150)
    for (hx, hy) in ((116, 216), (176, 214), (196, 248), (12, 262)):
        hibiscus(img, hx, hy)
    for (fx, fy, c) in ((110, 124, "rd"), (124, 140, "fy"), (300, 118, "pk"), (130, 194, "fb"), (330, 126, "fy")):
        flowers(img, fx, fy, c)
    # beach dressing
    palm(img, 40, 338, lean=1, h=32); palm(img, 150, 344, lean=-1, h=26)
    palm(img, 300, 340, lean=1, h=30); palm(img, 412, 336, lean=-1, h=32)
    umbrella(img, 92, 312); towel(img, 98, 330, "b2", "wh")
    umbrella(img, 352, 310); towel(img, 334, 330, "o2", "fy")
    sandcastle(img, 168, 318)
    surfboard(img, 270, 306, "pk"); surfboard(img, 279, 308, "l2")
    bottle(img, 388, 345)
    starfish(img, 60, 344); starfish(img, 250, 342, "pk"); shell(img, 128, 340); shell(img, 320, 346)
    lighthouse(img, 224, 392)
    # characters
    char(img, 216, 214, HERO_UP)
    char(img, 96, 112, GUIDE)
    char(img, 310, 278, HERO_DOWN)
    return img


def lab_interior(town):
    W, H = 240, 160
    img = Img(W, H, fill="wd2")
    # back wall (teal) with wainscot
    img.rect(0, 0, W, 50, "l1")
    for x in range(0, W, 8):
        img.vl(x, 0, 38, "l2")
    img.rect(0, 38, W, 12, "wd1"); img.hl(0, 38, W, "wd3"); img.hl(0, 49, W, "ol")
    for x in range(4, W, 16):
        img.rect(x, 41, 8, 6, "wd0"); img.box(x, 41, 8, 6, "wd2")
    img.hl(0, 0, W, "l0"); img.hl(0, 1, W, "l0")
    # floor: warm planks
    for y in range(50, H):
        for x in range(W):
            band = (y - 50) // 6
            img.px(x, y, "wd2" if band % 2 == 0 else "wd3")
            if (x + band * 11) % 37 == 0:
                img.px(x, y, "wd1")
        if (y - 50) % 6 == 5:
            img.hl(0, y, W, "wd1")
    # whiteboards
    for bx in (10, 172):
        img.rect(bx, 8, 58, 28, "wh"); img.box(bx - 1, 7, 60, 30, "ol"); img.box(bx, 8, 58, 28, "m2")
        lines = [("b1", 0), ("rd", 1), ("b1", 2), ("l1", 3)]
        for col, k in lines:
            xx = bx + 4
            while xx < bx + 50 - (k * 5):
                seg = 3 + (xx * 7 + k) % 5
                img.hl(xx, 12 + k * 5, seg, col)
                xx += seg + 2
        img.rect(bx + 6, 36, 46, 2, "m1")
    # left board: z_t -> z_t+1 diagram
    img.rect(16, 30, 8, 4, "fb"); img.box(16, 30, 8, 4, "ol"); img.hl(25, 31, 7, "ol"); img.px(31, 30, "ol"); img.px(31, 32, "ol")
    img.rect(33, 30, 8, 4, "pk"); img.box(33, 30, 8, 4, "ol")
    # central CRT exhibit: shows a dreamed (soft, jittered) crop of the actual town
    cx, cy, cw, ch = 84, 6, 72, 54
    img.rect(cx - 6, cy - 4, cw + 12, ch + 10, "m0"); img.box(cx - 6, cy - 4, cw + 12, ch + 10, "ol")
    img.hl(cx - 5, cy - 3, cw + 10, "m1")
    img.rect(cx, cy, cw, ch, "ol")
    sx0, sy0 = 176, 96
    for yy in range(ch - 4):
        for xx in range(cw - 4):
            jx = int(2 * math.sin(yy / 3.0) + random.random() * 2)
            jy = int(random.random() * 2)
            c = town.get(sx0 + (xx * 3) // 2 + jx, sy0 + (yy * 3) // 2 + jy) or "g1"
            if random.random() < 0.06:
                c = random.choice(["pk", "cy", "w3", "y3"])
            img.px(cx + 2 + xx, cy + 2 + yy, c)
    for yy in range(cy + 2, cy + ch - 2, 2):
        for xx in range(cx + 2, cx + cw - 2):
            c = img.get(xx, yy)
            img.px(xx, yy, SHADOW_MAP.get(c, c))
    img.px(cx + 3, cy + 3, "wh"); img.hl(cx + 3, cy + 2, 10, "wh")
    # plinth + plaque + LED strip
    img.rect(cx + 10, cy + ch + 6, cw - 20, 16, "wd1"); img.box(cx + 10, cy + ch + 6, cw - 20, 16, "ol"); img.hl(cx + 11, cy + ch + 7, cw - 22, "wd3")
    img.rect(cx + 22, cy + ch + 11, cw - 44, 6, "y2"); img.box(cx + 22, cy + ch + 11, cw - 44, 6, "ol")
    for i in range(cx - 4, cx + cw + 4, 2):
        img.px(i, cy + ch + 5, "cy" if i % 4 else "pk")
    # bookshelves
    for bx in (74, 160):
        img.rect(bx - 2, 20, 1, 1, "ol")
    for bx in (0, 222):
        img.rect(bx, 10, 18, 40, "wd1"); img.box(bx, 10, 18, 40, "ol")
        for sy in (12, 22, 32, 42):
            for k in range(7):
                col = ("rd", "b2", "y2", "l2", "v2", "o2", "g2")[(k + sy) % 7]
                img.rect(bx + 2 + k * 2, sy, 2, 8, col); img.px(bx + 2 + k * 2, sy, "ol")
            img.hl(bx + 1, sy + 8, 16, "wd0")
    # desks with monitors
    for dx in (12, 170):
        img.ell(dx + 30, 98, 30, 3, "wd1")
        img.rect(dx, 80, 58, 7, "wd3"); img.box(dx, 80, 58, 7, "ol"); img.hl(dx + 1, 81, 56, "c3")
        img.rect(dx + 4, 87, 3, 10, "ol"); img.rect(dx + 51, 87, 3, 10, "ol")
        for k, mx in enumerate((dx + 6, dx + 32)):
            img.rect(mx, 64, 20, 14, "ol"); img.rect(mx + 1, 65, 18, 12, "b0")
            for j in range(3):
                img.hl(mx + 3, 67 + j * 3, 6 + (j * 5 + k * 3) % 9, ("scr", "neon1", "fy")[j])
            img.rect(mx + 8, 78, 4, 2, "ol")
        # chair
        img.rect(dx + 20, 92, 14, 8, "rd"); img.box(dx + 20, 92, 14, 8, "ol"); img.hl(dx + 21, 93, 12, "r3")
    # plants
    for px0 in (4, 222):
        img.rect(px0 + 2, 122, 12, 12, "o1"); img.box(px0 + 2, 122, 12, 12, "ol"); img.hl(px0 + 3, 123, 10, "o3")
        for (dx, dy, r) in ((8, 114, 6), (4, 118, 4), (12, 118, 4)):
            img.disc(px0 + dx, dy, r + 1, "ol")
        for (dx, dy, r) in ((8, 114, 6), (4, 118, 4), (12, 118, 4)):
            img.disc(px0 + dx, dy, r, "t2"); img.disc(px0 + dx - 1, dy - 1, r - 2, "t3")
    # rug
    img.rect(80, 114, 80, 30, "v1"); img.box(80, 114, 80, 30, "ol"); img.box(83, 117, 74, 24, "y2"); img.box(85, 119, 70, 20, "pk")
    for i in range(88, 154, 8):
        img.px(i, 128, "y2"); img.px(i + 4, 130, "cy")
    # door mat / exit
    img.rect(108, 152, 24, 8, "rd"); img.box(108, 152, 24, 8, "ol")
    char(img, 112, 98, HERO_UP)
    char(img, 152, 84, GUIDE)
    return img


def sheet():
    img = Img(100, 24, fill="g2")
    for i, spr in enumerate((HERO_DOWN, HERO_UP, HERO_SIDE, GUIDE)):
        char(img, 4 + i * 24, 2, spr)
    return img


if __name__ == "__main__":
    town = overworld()
    labimg = lab_interior(town)
    out = {"overworld": town.rle(), "lab": labimg.rle(), "sheet": sheet().rle(), "keys": KEYS, "palettes": PALETTES}
    import os
    here = os.path.dirname(os.path.abspath(__file__))
    json.dump(out, open(os.path.join(here, "scenes3.json"), "w"))
    for k in ("overworld", "lab", "sheet"):
        v = out[k]
        print(k, len(v), "chars", sum(len(r) // 2 for r in v.split("|")), "runs")
    # PNG previews
    from PIL import Image
    for name, im in (("overworld", town), ("lab", labimg), ("sheet", sheet())):
        for pal in ("day", "night"):
            P = PALETTES[pal]
            png = Image.new("RGB", (im.w, im.h))
            png.putdata([tuple(int(P[c][i:i + 2], 16) for i in (1, 3, 5)) for row in im.p for c in row])
            png.resize((im.w * 3, im.h * 3), Image.NEAREST).save(os.path.join(here, f"v3_{name}_{pal}.png"))

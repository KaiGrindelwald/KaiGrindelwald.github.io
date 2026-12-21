"""Export every game asset the site needs from the same procedural art code as the canvas mocks.

Output: public/assets/world.json
  keys, palettes{day,golden,night}, transparent index,
  scenes{name: {w,h,rle,solid(8px grid rle), zones[], spawn{}}},
  sprites{name: {w,h,frames{dir:[rle...]}}}
Characters are NOT baked into scenes; the engine draws them.
"""
import json
import math
import sys

import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_art as G  # noqa: E402

G.char = lambda img, x, y, rows: img  # strip baked-in characters

TRANSP = "_t"
KEYS = G.KEYS + [TRANSP]
ALPHA = G.ALPHA
IDX = {k: i for i, k in enumerate(KEYS)}
assert len(ALPHA) > len(KEYS)


def rle_keys(rows2d):
    out = []
    for row in rows2d:
        runs, cur, n = [], row[0], 0
        for c in row:
            if c == cur and n < len(ALPHA) - 1:
                n += 1
            else:
                runs.append(ALPHA[IDX[cur]] + ALPHA[n]); cur, n = c, 1
        runs.append(ALPHA[IDX[cur]] + ALPHA[n])
        out.append("".join(runs))
    return "|".join(out)


def rle_bits(grid):
    """Solid grid -> rows of run lengths alternating free/solid starting with free, '.'-joined."""
    rows = []
    for row in grid:
        runs, cur, n = [], 0, 0
        for v in row:
            if v == cur:
                n += 1
            else:
                runs.append(n); cur, n = v, 1
        runs.append(n)
        rows.append(",".join(map(str, runs)))
    return "|".join(rows)


class Solid:
    """1 px collision mask. v1 used an 8 px grid, which put invisible walls up to 7 px away from the art."""

    def __init__(s, w, h, cell=1):
        s.cell, s.cw, s.ch = cell, w, h
        s.g = [[0] * w for _ in range(h)]

    def rect(s, x0, y0, x1, y1, v=1):
        for y in range(max(0, int(y0)), min(s.ch, int(y1))):
            row = s.g[y]
            for x in range(max(0, int(x0)), min(s.cw, int(x1))):
                row[x] = v

    def from_keys(s, img, keys):
        for y in range(s.ch):
            row, src = s.g[y], img.p[y]
            for x in range(s.cw):
                if src[x] in keys:
                    row[x] = 1

    def apply_feet(s, img):
        # walkable carve-outs first (pier over water), then solids, so a solid on a carve-out still blocks
        for (x0, y0, x1, y1, v) in img.feet:
            if v == 0:
                s.rect(x0, y0, x1, y1, 0)
        for (x0, y0, x1, y1, v) in img.feet:
            if v == 1:
                s.rect(x0, y0, x1, y1, 1)

    def apply_override(s, name):
        """Optional hand-painted layer: art/collision/<scene>.png, same size as the scene.
        Magenta (255,0,255) = solid, cyan (0,255,255) = walkable, anything else = keep generated."""
        path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "art", "collision", f"{name}.png")
        if not os.path.exists(path):
            return False
        from PIL import Image
        im = Image.open(path).convert("RGB")
        assert im.size == (s.cw, s.ch), f"{path} is {im.size}, scene is {(s.cw, s.ch)}"
        px = im.load()
        for y in range(s.ch):
            for x in range(s.cw):
                c = px[x, y]
                if c == (255, 0, 255):
                    s.g[y][x] = 1
                elif c == (0, 255, 255):
                    s.g[y][x] = 0
        return True


WATER = {f"sea{i}" for i in range(4)} | {f"sh{i}" for i in range(4)}
DOOR_INFO = {
    "lab": ("lab", "LAB", "Research + world-model demo"),
    "gate": ("panel:about", "CLOCK GATE", "About + timeline"),
    "gallery": ("gallery", "GALLERY", "Art + visualisations"),
    "home": ("home", "HOME", "Resume PC + contact"),
    "arcade": ("arcade", "ARCADE", "Playable project demos"),
    "radio": ("radio", "RADIO", "Music"),
}


def town():
    img = G.overworld()
    W, H = img.w, img.h
    S = Solid(W, H)
    S.from_keys(img, WATER)
    S.rect(0, 0, W, 30)                       # jungle canopy
    S.rect(0, 0, 12, 300); S.rect(W - 12, 0, W, 300)
    S.rect(0, 0, 4, H); S.rect(W - 4, 0, W, H)
    S.apply_feet(img)                         # buildings, props, pier deck: recorded by gen_art as it draws

    zones = []
    for id_, (to, label, sub) in DOOR_INFO.items():
        zones.append({"id": id_, "kind": "door", "rect": list(img.doors[id_]), "to": to, "label": label, "sub": sub})
    zones += [
        {"id": "lighthouse", "kind": "talk", "rect": [210, 330, 238, 342], "to": "panel:now", "label": "LIGHTHOUSE", "sub": "Now: what I'm working on"},
        {"id": "pond", "kind": "talk", "rect": [120, 228, 188, 266], "to": "snake", "label": "POND", "sub": "Replay the snake intro"},
        {"id": "bottle", "kind": "talk", "rect": [384, 340, 400, 354], "to": "panel:bottle", "label": "BEACH", "sub": "Easter eggs wash up here"},
        {"id": "sign", "kind": "talk", "rect": [106, 148, 125, 168], "to": "say:sign"},
        {"id": "mailbox", "kind": "talk", "rect": [100, 260, 112, 278], "to": "panel:contact"},
    ]
    npcs = [
        {"id": "guide", "sprite": "guide", "x": 96, "y": 112, "dir": "down", "say": "guide_town"},
        {"id": "kid", "sprite": "kid", "x": 318, "y": 278, "dir": "down", "say": "kid"},
    ]
    return img, S, zones, npcs, {"x": 224, "y": 236, "dir": "up"}


def frame_walls(img, top, wall_ramp, trim):
    img.rect(0, 0, img.w, top, wall_ramp[1])
    for x in range(0, img.w, 8):
        img.vl(x, 0, top - 12, wall_ramp[2])
    img.rect(0, top - 12, img.w, 12, trim[1]); img.hl(0, top - 12, img.w, trim[3]); img.hl(0, top - 1, img.w, "ol")
    img.hl(0, 0, img.w, wall_ramp[0]); img.hl(0, 1, img.w, wall_ramp[0])


def exit_mat(img):
    img.rect(108, 152, 24, 8, "rd"); img.box(108, 152, 24, 8, "ol"); img.hl(110, 154, 20, "r3")


def base_interior_solid(img, top):
    S = Solid(img.w, img.h)
    S.rect(0, 0, img.w, top + 2)
    S.rect(0, 0, 4, img.h); S.rect(img.w - 4, 0, img.w, img.h)
    S.rect(0, img.h - 2, 104, img.h); S.rect(136, img.h - 2, img.w, img.h)
    return S


EXIT_ZONE = {"id": "exit", "kind": "door", "rect": [108, 154, 132, 160], "to": "town"}


def lab_scene(town_img):
    img = G.lab_interior(town_img)
    S = base_interior_solid(img, 50)
    S.rect(78, 0, 162, 62)       # CRT screen
    S.rect(86, 62, 154, 96)      # plinth (v1 blocked 78-162 down to the desks, sealing off the whiteboards and shelves)
    S.rect(12, 78, 72, 100); S.rect(170, 78, 230, 100)   # desks
    S.rect(0, 0, 20, 52); S.rect(220, 0, 240, 52)        # shelves
    S.rect(4, 104, 18, 134); S.rect(222, 104, 238, 134)  # plants
    zones = [EXIT_ZONE,
             {"id": "crt", "kind": "talk", "rect": [86, 80, 154, 96], "to": "panel:worldmodel"},
             {"id": "wb1", "kind": "talk", "rect": [10, 48, 70, 58], "to": "panel:research"},
             {"id": "wb2", "kind": "talk", "rect": [170, 48, 230, 58], "to": "panel:research"},
             {"id": "desk1", "kind": "talk", "rect": [12, 96, 72, 106], "to": "project:crosslingual-concept-transfer"},
             {"id": "desk2", "kind": "talk", "rect": [170, 96, 230, 106], "to": "project:polymer-property-prediction"},
             {"id": "shelf", "kind": "talk", "rect": [0, 50, 22, 60], "to": "say:shelf"}, {"id": "shelf2", "kind": "talk", "rect": [218, 50, 240, 60], "to": "say:shelf"}]
    npcs = [{"id": "prof", "sprite": "guide", "x": 152, "y": 100, "dir": "down", "say": "guide_lab"}]
    return img, S, zones, npcs, {"x": 120, "y": 146, "dir": "up"}


def arcade_scene(projects):
    img = G.Img(240, 160, fill="v0")
    frame_walls(img, 46, ("v0", "v1", "v2", "v3"), ("b0", "b1", "b2", "b3"))
    for x in range(4, 240, 12):               # neon strip
        img.px(x, 36, "mq0" if (x // 12) % 2 else "mq1"); img.px(x + 6, 36, "mq1" if (x // 12) % 2 else "mq0")
    for y in range(46, 160):                  # checker floor
        for x in range(240):
            img.px(x, y, "b0" if ((x // 8) + (y // 8)) % 2 else "v0")
    img.rect(60, 104, 120, 36, "v1"); img.box(60, 104, 120, 36, "ol"); img.box(63, 107, 114, 30, "mq0")
    S = base_interior_solid(img, 46)
    zones = [EXIT_ZONE]
    n = len(projects)
    top = projects[: min(6, n)]
    bot = projects[6:]
    screens = ("scr", "neon1", "fy", "neon2", "pk", "cy", "l3", "o3")
    def cab(cx, cy, i, slug):
        img.ell(cx + 10, cy + 33, 11, 2.5, "ol")
        img.rect(cx, cy, 20, 32, "v1"); img.box(cx, cy, 20, 32, "ol")
        img.rect(cx + 1, cy + 1, 18, 4, screens[(i + 3) % 8]); img.hl(cx + 1, cy + 5, 18, "ol")
        img.rect(cx + 3, cy + 8, 14, 10, "ol"); img.rect(cx + 4, cy + 9, 12, 8, screens[i % 8]); img.px(cx + 4, cy + 9, "wh")
        img.rect(cx + 2, cy + 20, 16, 4, "m2"); img.box(cx + 2, cy + 20, 16, 4, "ol")
        img.px(cx + 6, cy + 21, "rd"); img.px(cx + 12, cy + 21, "fy"); img.px(cx + 14, cy + 21, "cy")
        img.vl(cx + 1, cy + 6, 25, "v2")
        S.rect(cx, cy, cx + 20, cy + 32)
        zones.append({"id": f"cab{i}", "kind": "talk", "rect": [cx - 2, cy + 30, cx + 22, cy + 40], "to": f"project:{slug}"})
    gap = 240 // (len(top) + 1)
    for i, p in enumerate(top):
        cab(gap * (i + 1) - 10, 50, i, p)
    if bot:
        gap2 = 240 // (len(bot) + 1)
        for j, p in enumerate(bot):
            cx = gap2 * (j + 1) - 10
            if 50 < cx < 170:  # keep the middle carpet clear
                cx = 22 + j * 26 if cx < 120 else 196 - (len(bot) - 1 - j) * 26
            cab(cx, 98, 6 + j, p)
    exit_mat(img)
    return img, S, zones, [], {"x": 120, "y": 146, "dir": "up"}


def gallery_scene(n_frames=6):
    img = G.Img(240, 160, fill="s2")
    frame_walls(img, 54, ("s1", "s2", "s3", "wh"), ("wd0", "wd1", "wd2", "wd3"))
    for y in range(54, 160):
        for x in range(240):
            img.px(x, y, "c2" if ((x // 16) + (y // 16)) % 2 else "c1")
    S = base_interior_solid(img, 54)
    zones = [EXIT_ZONE]
    cols = (("o3", "o2", "pk", "v2"), ("w3", "w2", "w1", "g2"), ("y3", "fy", "o2", "r2"), ("l3", "l2", "b2", "v1"), ("pk", "v2", "b1", "ol"), ("g3", "t3", "t2", "w2"))
    for i in range(n_frames):
        fx = 12 + i * 37
        img.rect(fx - 2, 10, 32, 28, "y1"); img.box(fx - 3, 9, 34, 30, "ol"); img.box(fx - 1, 11, 30, 26, "y3")
        c = cols[i % len(cols)]
        for j in range(24):
            img.hl(fx, 12 + j, 28, c[min(3, j // 6)])
        img.rect(fx + 8, 40, 12, 3, "wh"); img.box(fx + 8, 40, 12, 3, "ol")
        zones.append({"id": f"art{i}", "kind": "talk", "rect": [fx - 3, 52, fx + 31, 62], "to": f"art:{i}"})
    for bx in (60, 160):
        img.rect(bx, 96, 24, 6, "wd2"); img.box(bx, 96, 24, 6, "ol"); img.vl(bx + 2, 102, 4, "ol"); img.vl(bx + 21, 102, 4, "ol")
        S.rect(bx, 96, bx + 24, 106)
    exit_mat(img)
    return img, S, zones, [], {"x": 120, "y": 146, "dir": "up"}


def home_scene():
    img = G.Img(240, 160, fill="wd2")
    frame_walls(img, 50, ("r0", "c2", "c3", "wh"), ("wd0", "wd1", "wd2", "wd3"))
    for y in range(50, 160):
        for x in range(240):
            band = (y - 50) // 6
            img.px(x, y, "wd2" if band % 2 == 0 else "wd3")
        if (y - 50) % 6 == 5:
            img.hl(0, y, 240, "wd1")
    S = base_interior_solid(img, 50)
    # desk + PC
    img.rect(150, 56, 60, 8, "wd1"); img.box(150, 56, 60, 8, "ol"); img.vl(154, 64, 10, "ol"); img.vl(204, 64, 10, "ol")
    img.rect(164, 36, 26, 20, "ol"); img.rect(166, 38, 22, 15, "b0")
    for k in range(4):
        img.hl(168, 40 + k * 3, 6 + (k * 5) % 12, ("scr", "fy", "neon1", "scr")[k])
    img.rect(174, 56, 6, 2, "ol")
    S.rect(150, 50, 210, 74)
    # bed
    img.rect(14, 56, 34, 48, "wd1"); img.box(14, 56, 34, 48, "ol"); img.rect(16, 58, 30, 10, "wh"); img.rect(16, 70, 30, 32, "b2"); img.hl(16, 70, 30, "b3")
    S.rect(14, 56, 48, 104)
    # TV + rug
    img.rect(80, 34, 30, 18, "ol"); img.rect(82, 36, 26, 13, "tv"); img.rect(90, 52, 14, 4, "wd0")
    img.rect(84, 96, 72, 34, "o1"); img.box(84, 96, 72, 34, "ol"); img.box(87, 99, 66, 28, "y2")
    # bookshelf + plant
    img.rect(214, 52, 20, 40, "wd1"); img.box(214, 52, 20, 40, "ol")
    for sy in (54, 64, 74, 84):
        for k in range(8):
            img.rect(216 + k * 2, sy, 2, 8, ("rd", "b2", "y2", "l2", "v2", "o2", "g2", "pk")[(k + sy) % 8])
    S.rect(214, 50, 234, 92)
    exit_mat(img)
    zones = [EXIT_ZONE,
             {"id": "pc", "kind": "talk", "rect": [150, 72, 210, 80], "to": "panel:resume"},
             {"id": "bed", "kind": "talk", "rect": [14, 104, 48, 112], "to": "say:bed"},
             {"id": "tv", "kind": "talk", "rect": [78, 50, 112, 60], "to": "say:tv"},
             {"id": "books", "kind": "talk", "rect": [212, 90, 236, 98], "to": "panel:experience"}]
    return img, S, zones, [], {"x": 120, "y": 146, "dir": "up"}


def radio_scene():
    img = G.Img(240, 160, fill="b0")
    frame_walls(img, 50, ("b0", "b1", "b2", "b3"), ("m0", "m1", "m2", "m3"))
    for y in range(50, 160):
        for x in range(240):
            img.px(x, y, "m1" if ((x // 6) + (y // 6)) % 2 else "m0")
    S = base_interior_solid(img, 50)
    # foam panels on the wall
    for px in range(8, 232, 20):
        img.rect(px, 8, 14, 22, "v1"); img.box(px, 8, 14, 22, "ol")
        for k in range(3):
            img.hl(px + 2, 11 + k * 6, 10, "v2")
    # mixing desk
    img.rect(60, 58, 120, 14, "m2"); img.box(60, 58, 120, 14, "ol")
    for k in range(16):
        img.vl(64 + k * 7, 61, 4, ("rd", "fy", "cy", "pk")[k % 4]); img.px(64 + k * 7, 66, "wh")
    S.rect(60, 54, 180, 74)
    # jukebox
    img.rect(196, 52, 24, 34, "wd1"); img.box(196, 52, 24, 34, "ol"); img.rect(200, 56, 16, 10, "nt1"); img.rect(202, 58, 12, 6, "ol")
    img.hl(198, 70, 20, "nt0"); img.rect(200, 74, 16, 10, "wd0")
    S.rect(196, 50, 220, 86)
    # speakers
    for sx in (20, 36):
        img.rect(sx, 60, 12, 20, "ol"); img.disc(sx + 6, 66, 3, "m1"); img.disc(sx + 6, 75, 4, "m1"); img.disc(sx + 6, 75, 2, "ol")
    S.rect(20, 58, 48, 80)
    exit_mat(img)
    zones = [EXIT_ZONE,
             {"id": "jukebox", "kind": "talk", "rect": [192, 86, 224, 94], "to": "panel:music"},
             {"id": "desk", "kind": "talk", "rect": [60, 74, 180, 82], "to": "say:radio_desk"}]
    return img, S, zones, [], {"x": 120, "y": 146, "dir": "up"}


# ---------------------------------------------------------------- sprites
def sprite_grid(rows, transparent=TRANSP):
    g = [[transparent] * 16 for _ in range(20)]
    for j, row in enumerate(rows):
        for i, ch in enumerate(row):
            if ch in G.CMAP:
                g[j][i] = G.CMAP[ch]
    return g


def walk_frames(base):
    """3-frame walk from one idle pose: lift one foot, idle, lift the other. Body bobs 1px on lifted frames."""
    def lift(g, left):
        h = [r[:] for r in g]
        cols = range(0, 8) if left else range(8, 16)
        for x in cols:
            for y in (16, 17, 18):
                h[y][x] = g[y + 1][x] if y + 1 < 20 and y < 18 else TRANSP
            h[18][x] = TRANSP
        # bob: shift everything above the legs up 1px
        out = [r[:] for r in h]
        for y in range(0, 15):
            out[y] = h[y + 1][:]
        return out
    return [base, lift(base, True), base, lift(base, False)]


def mirror(g):
    return [list(reversed(r)) for r in g]


def sprites():
    hero = {"down": sprite_grid(G.HERO_DOWN), "up": sprite_grid(G.HERO_UP), "right": sprite_grid(G.HERO_SIDE)}
    hero["left"] = mirror(hero["right"])
    guide = {"down": sprite_grid(G.GUIDE)}
    remap = {"ja1": "o2", "ja2": "o3", "hr0": "wd0", "hr1": "wd1", "hp0": "l1", "hp1": "y2", "pn1": "b1"}
    kid = {"down": [[remap.get(c, c) for c in row] for row in hero["down"]]}
    out = {}
    for name, dirs in (("hero", hero), ("guide", guide), ("kid", kid)):
        out[name] = {"w": 16, "h": 20, "frames": {d: [rle_keys(f) for f in walk_frames(g)] for d, g in dirs.items()}}
    for name, (frames, cmap) in PROPS.items():
        grids = [prop_grid(f, cmap) for f in frames]
        out[name] = {"w": len(grids[0][0]), "h": len(grids[0]), "frames": {"down": [rle_keys(g) for g in grids]}}
    return out


def prop_grid(rows, cmap):
    return [[cmap.get(ch, TRANSP) for ch in row] for row in rows]


# Easter-egg props. Original stand-ins in the town palette; replace with your own sprites any time.
_HEX_A = [
    "....oooo....",
    "...oLLlbo...",
    "..oLWllbbo..",
    ".oLWlllbbbo.",
    ".oLllllbbbo.",
    ".oLllllbbbo.",
    ".oLllllbbbo.",
    ".oLllllbbbo.",
    "..oLlllbbo..",
    "...oLlbbo...",
    "....oooo....",
    "...ssssss...",
]
_HEX_B = [r.replace("W", "l").replace("L", "W") if i in (2, 3, 4) else r for i, r in enumerate(_HEX_A)]
_PHONE_A = [
    "..oooooooooo..",
    ".orrrrrrrrrro.",
    "orrRoooooRrrro",
    "oRRo......oRRo",
    ".oo.oooooo.oo.",
    "...orrrrrro...",
    "..orrowworro..",
    "..orwwkwwwro..",
    "..orrowworro..",
    "..orrrrrrrro..",
    "...oooooooo...",
    "...ssssssss...",
]
_PHONE_B = ["." + r[:-1] if i < 4 else r for i, r in enumerate(_PHONE_A)]  # handset jumps on the ring
_DUCK = [
    "...ooo....",
    "..oyyyo...",
    "..oykyoo..",
    "..oyyyobbo",
    "o.oyyyoooo",
    "oyoyyyyyo.",
    "oyyyyyyyo.",
    ".oyyyyyo..",
    "..ooooo...",
]
_FLOPPY = [
    "oooooooooo",
    "oddWWWWddo",
    "oddWkkWddo",
    "oddWWWWddo",
    "oddddddddo",
    "odwwwwwwdo",
    "odwkkkkwdo",
    "odwwwwwwdo",
    "odwwwwwwdo",
    "oooooooooo",
]
_TAG = [
    "..oooo....oo....oo....",
    ".oppppo..occo..occo...",
    "oppoopo..occco.occo...",
    "oppoopo..occcocco.....",
    "oppppppo.occ.occco....",
    "oppoopo..occ..occo....",
    "oppoopo..occ...cco.ppo",
    "ooo.ooo..ooo...ooo.oo.",
    "......................",
    "pppppppppcccccccccc...",
]
PROPS = {
    "hexcrystal": ([_HEX_A, _HEX_B], {"o": "ol", "L": "l3", "l": "cy", "b": "b2", "W": "wh", "s": "sh"}),
    "phone": ([_PHONE_A, _PHONE_B], {"o": "ol", "r": "rd", "R": "r3", "w": "wh", "k": "ol", "s": "sh"}),
    "duck": ([_DUCK], {"o": "ol", "y": "fy", "k": "ol", "b": "o2"}),
    "floppy": ([_FLOPPY], {"o": "ol", "d": "b1", "W": "s2", "w": "wh", "k": "ol"}),
    "tag": ([_TAG], {"o": "ol", "p": "pk", "c": "cy"}),
}


def main(projects_path, out_path):
    projects = [p["slug"] for p in json.load(open(projects_path))["projects"] if p.get("where") == "arcade"]
    t_img, t_S, t_z, t_n, t_sp = town()
    scenes = {"town": (t_img, t_S, t_z, t_n, t_sp)}
    scenes["lab"] = lab_scene(G.overworld())
    scenes["arcade"] = arcade_scene(projects)
    scenes["gallery"] = gallery_scene()
    scenes["home"] = home_scene()
    scenes["radio"] = radio_scene()
    out = {"keys": KEYS, "alpha": ALPHA, "transparent": IDX[TRANSP],
           "palettes": {k: {**v, TRANSP: "#00000000"} for k, v in G.PALETTES.items()},
           "scenes": {}, "sprites": sprites()}
    for name, (img, S, zones, npcs, spawn) in scenes.items():
        if S.apply_override(name):
            print(f"collision override applied: art/collision/{name}.png")
        out["scenes"][name] = {"w": img.w, "h": img.h, "rle": rle_keys(img.p), "cell": S.cell, "cw": S.cw, "ch": S.ch,
                               "solid": rle_bits(S.g), "zones": zones, "npcs": npcs, "spawn": spawn}
    json.dump(out, open(out_path, "w"), ensure_ascii=False, separators=(",", ":"))
    # Optional debug previews with the collision overlay: set KB_DEBUG_DIR to a folder to get them.
    dbg = os.environ.get("KB_DEBUG_DIR")
    if dbg:
        from PIL import Image
        P = G.PALETTES["day"]
        for name, (img, S, zones, npcs, spawn) in scenes.items():
            im = Image.new("RGB", (img.w, img.h))
            im.putdata([tuple(int(P[c][i:i + 2], 16) for i in (1, 3, 5)) for row in img.p for c in row])
            ov = im.copy().load()
            px = im.load()
            for y in range(S.ch):
                for x in range(S.cw):
                    if S.g[y][x]:
                        r, g, b = px[x, y]; px[x, y] = (min(255, r + 90), g // 2, b // 2)
            from PIL import ImageDraw
            d = ImageDraw.Draw(im)
            for z in zones:
                x0, y0, x1, y1 = z["rect"]; d.rectangle([x0, y0, x1 - 1, y1 - 1], outline=(0, 255, 255) if z["kind"] == "door" else (255, 255, 0))
            im.resize((img.w * 2, img.h * 2), Image.NEAREST).save(os.path.join(dbg, f"dbg_{name}.png"))
    print("ok", {k: (v[0].w, v[0].h, len(v[2])) for k, v in scenes.items()})


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])

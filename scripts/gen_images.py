"""hero.png (plain-view avatar), favicon.png, og.png (link preview: a crop of the town)."""
import json, sys
sys.path.insert(0, "scripts")
import gen_art as G
from PIL import Image

G.char = lambda img, x, y, rows: img
P = G.PALETTES["day"]
rgb = lambda k: tuple(int(P[k][i:i + 2], 16) for i in (1, 3, 5))
hero = Image.new("RGBA", (16, 20), (0, 0, 0, 0))
for j, row in enumerate(G.HERO_DOWN):
    for i, ch in enumerate(row):
        if ch in G.CMAP:
            hero.putpixel((i, j), rgb(G.CMAP[ch]) + (255,))
hero.resize((64, 80), Image.NEAREST).save("public/assets/hero.png")
fav = Image.new("RGBA", (32, 32), (0, 0, 0, 0)); fav.paste(hero.crop((0, 0, 16, 16)).resize((32, 32), Image.NEAREST)); fav.save("public/assets/favicon.png")
town = G.overworld()
im = Image.new("RGB", (town.w, town.h)); im.putdata([rgb(c) for row in town.p for c in row])
og = im.crop((24, 100, 424, 310)).resize((1200, 630), Image.NEAREST)
og.save("public/assets/og.png")
print("images ok")

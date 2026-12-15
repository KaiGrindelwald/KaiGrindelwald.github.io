# Kai Bay art kit

Everything you need to replace my placeholder art with your own. Drop finished files back into this folder and tell me; I wire them in.

## Files

| File | What it is |
|---|---|
| `kai-bay-full.gpl` | The whole town palette (98 colours, named by ramp). Import into Resprite / Aseprite. |
| `kai-bay-characters.gpl` | 40-colour subset for characters (outline, skin, hair, clothes, accents). Start with this. |
| `kai-bay-palette.png` | Same ramps as a swatch sheet, for apps that can't import .gpl (eyedropper from it). |
| `hero-sheet-template.png` | 64×80 px sheet: 4 rows (down, up, left, right) × 4 cols (idle, walk 1–3), 16×20 cells. Column 1 has my placeholder. Draw over it. |
| `hero-sheet-guide-x8.png` | The same sheet blown up with the grid and labels, for reference only. |

## What to draw where

| Art | Tool | Why |
|---|---|---|
| Hero, NPCs, small props (sprites) | Resprite on iPad, or Aseprite on the laptop | Needs 1-pixel tools, indexed palette, frame timeline. Fresco can't place single pixels: its smallest brush is about 3 px. |
| Gallery paintings, visualisation frames | Fresco, as you normally paint | These are shown full-resolution in the Gallery and the plain view; I make a pixel thumbnail for the in-game frame. |
| Concept sketches (buildings, the bay, the hero's look) | Fresco | Sketch big and loose; send it and I build tiles from it, or you pixel over it. |

## iPad route (recommended): Fresco + Resprite

1. Install Resprite (free; Premium removes export limits and adds symmetry, stroke and text tools, none of which a 64×80 sheet needs).
2. AirDrop or Files-copy `kai-bay-characters.gpl` and `hero-sheet-template.png` to the iPad.
3. Resprite: import the palette (GPL is supported), open the template PNG, and work in the indexed-like colour mode so every pixel stays a palette colour.
4. Optional: sketch the hero big in Fresco first, export PNG, bring it into Resprite as a reference layer at low opacity, and pixel over it.
5. Rules: 16×20 per frame, outline in the plum `ol` colour (never pure black), light from the top left, headphones stay (dark band + coral cups).
6. Export: PNG sprite sheet at 1×, no scaling, no margin, transparent background. Name it `hero.png`. Animated GIF preview optional.

## Laptop route: Aseprite (or free LibreSprite)

1. Aseprite on Windows (paid on Steam/itch, or build from source free). LibreSprite is a free fork with the same basics.
2. Palette panel > Load palette > `kai-bay-characters.gpl`. Sprite > Color mode > Indexed.
3. Open `hero-sheet-template.png`, or make a 16×20 sprite with 16 frames and tags `down`, `up`, `left`, `right`.
4. File > Export Sprite Sheet: by rows, 1×, no padding, PNG. Keep the `.aseprite` file too and send both.

## Gallery paintings from Fresco

- Export PNG (or JPG at max quality), sRGB, long edge 2048 px.
- Name them `gallery-01-title.png`, `gallery-02-title.png`, … and add a one-line caption in `gallery.txt` (title, year, medium).
- Any palette is fine here; the frame and thumbnail are mine to make.

## Hand-off checklist

- [ ] `hero.png` (and `hero.aseprite` / Resprite package if you have it)
- [ ] `guide.png` (Lab NPC) and any other NPCs, same 16×20 grid
- [ ] `gallery-XX-*.png` + `gallery.txt`
- [ ] Any concept sketches in `sketches/`

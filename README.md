# Clock Gate Bay

Agyeya's portfolio as a walkable pixel-art beach town, with a plain portfolio view one keypress (Esc) away.

## Run

```powershell
npm install
npm run dev            # http://localhost:5173  (uses the committed assets)
npm run build          # regenerates assets from scripts/, type-checks, builds to dist/
```

`npm run build` needs Python 3 with Pillow (`pip install pillow`) because the art is generated, not hand-placed.

## How it fits together

| Path | What |
|---|---|
| `content/projects.json` | The projects. Single source of truth: Arcade cabinets, Lab desks, plain-view cards and detail sheets all render from it. Add a project here and rebuild; the Arcade grows a cabinet. |
| `content/site.json` | Name, links, about, now, research list, experience, art, music, NPC dialogue. |
| `scripts/gen_art.py` | Procedural pixel art (palette ramps, buildings, props, characters). Same code as the canvas mocks. |
| `scripts/gen_site.py` | Exports scenes (town + 5 interiors), sprites, collision grid, doors/zones/NPCs to `public/assets/world.json`. |
| `scripts/gen_images.py` | `hero.png`, `favicon.png`, `og.png`. |
| `src/game/renderer.ts` | WebGL2 indexed-colour renderer: each scene is an 8-bit index texture, one 256x1 palette texture is shared. |
| `src/game/palette.ts` | Palette cycling (waves, foam, neon, lamps, radio light) and IST time of day. |
| `src/game/engine.ts` | Movement, collision, camera, doors, NPCs, dialogue, banners, map, ambient overlays. |
| `src/cold/cold.ts` | Cold open: terminal, ARE YOU A HUMAN?, YES I AM snake, dither wipe. |
| `src/plain/plain.ts` | Plain view (light/dark, motes, jukebox). |
| `src/ui/project.ts` | The one project component used by both views. |

Routes: `#/` (cold open on first visit, then town), `#/game[/lab|arcade|gallery|home|radio]`, `#/plain`, `#/p/<slug>` (deep link to a project, for applications).

Controls: arrows/WASD walk · Z/Space/Enter interact · X/Backspace close · M map · ? help · Esc plain view. Touch devices get a d-pad and A/B.

## Your art

Drop sprites into `art/` (see `art/README.md`). Until then the procedural placeholders are used.

## Deploy (GitHub Pages)

1. Create a repo named `KaiGrindelwald.github.io` and push this folder to `main`.
2. Move `deploy-workflow.yml` to `.github/workflows/deploy.yml` (PowerShell: `mkdir .github\workflows; move deploy-workflow.yml .github\workflows\deploy.yml`), then Repo Settings > Pages > Source: GitHub Actions.
3. The `deploy` workflow builds and publishes on every push. Site: https://kaigrindelwald.github.io
4. Put your resume at `public/resume.pdf`.

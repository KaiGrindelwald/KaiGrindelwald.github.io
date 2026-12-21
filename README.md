# Clock Gate Bay

My portfolio as a walkable pixel-art beach town, with a plain portfolio view one keypress (Esc) away.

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

Routes: `#/` (cold open on first visit, then town), `#/game[/lab|arcade|gallery|home|radio]`, `#/plain`, `#/p/<slug>` (deep link to a project, for applications). `?debug` shows collision; `?kbtest` exposes the game as `window.__kb` for tests.

Controls: arrows/WASD walk (diagonals too) · Z/Space/Enter interact · X/Backspace close · M map · / help · Esc plain view · ` collision overlay. Touch devices get a joystick and A/B.

## V2 at a glance

- Movement: 8 directions, 1 px collision generated from the art, corner sliding (see Collision below).
- Phones and tablets: joystick (touch the left half and drag) plus A/B on any touchscreen, iPad-with-keyboard included; a key press hides them. Small screens collapse the HUD into a ☰ menu, sheets go full screen, notch-safe.
- Controls guide: shown once on the first visit; `?` button or `/` key any time. A prompt ("Z · Talk") appears over the player whenever something can be used.
- Map (`M`): the real town in the current palette, "you are here", click or tap any place to go there, arrow keys + Enter.
- World model: talk to the engineer in the Lab, or use the big screen. Nothing downloads until the visitor says yes. See `worldmodel/README.md`.
- Easter eggs on the beach: a crystal at night (Arcane), a phone that rings at golden hour (Control Resonant). Use the ☀ button to try them any time. Found secrets count on the map.

## Music

Edit `music` in `content/site.json`:

- `station`: files you have the rights to (your own, CC0/CC-BY, royalty-free) in `public/music/`, as `{ "title", "artist", "src": "/music/x.mp3", "credit" }`. They play as the town radio; the ♪ button appears once there's at least one.
- `picks`: any song whose YouTube upload allows embedding, as `{ "title", "artist", "youtube": "VIDEO_ID" }`. They play in the Radio hut's jukebox and the plain view (YouTube's player has to stay visible, so they don't play in the background).
- `playlist`: a Spotify or Apple Music link, shown as a button. Spotify embeds only play 30 s previews for most visitors, so it's a link, not a player.

Don't put copyrighted recordings in `public/`: the repo is public and a takedown hits the whole site.

## Collision

Each object in `scripts/gen_art.py` records its own footprint (`img.foot`) and door trigger (`img.door_at`) in the same function that draws it, and `gen_site.py` turns those into a 1 px collision mask. Water is solid per pixel; the pier deck is carved back out.

- See it in the game: press backtick (`` ` ``) or open `/?debug#/game`. Red = solid, cyan = doors, yellow = talk zones, white = your hitbox.
- Paint your own: put `art/collision/<scene>.png` (same size as the scene: town 448x408, interiors 240x160). Magenta `#ff00ff` = solid, cyan `#00ffff` = walkable, any other colour = keep the generated mask. Scenes: town, lab, arcade, gallery, home, radio.
- `npm test` checks the physics and that every door and talk zone in every scene is reachable from its spawn point. `npm run build` runs it too, so a collision change that seals something off fails the deploy.

## Your art

Drop sprites into `art/` (see `art/README.md`). Until then the procedural placeholders are used.

## Deploy (GitHub Pages)

1. Create a repo named `KaiGrindelwald.github.io` and push this folder to `main`.
2. Move `deploy-workflow.yml` to `.github/workflows/deploy.yml` (PowerShell: `mkdir .github\workflows; move deploy-workflow.yml .github\workflows\deploy.yml`), then Repo Settings > Pages > Source: GitHub Actions.
3. The `deploy` workflow builds and publishes on every push. Site: https://kaigrindelwald.github.io
4. Put your resume at `public/resume.pdf`.

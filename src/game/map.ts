// The map: the town itself, drawn from its own colour indices in the current palette (so it's night
// on the map when it's night in town), with a "you are here" marker and a button on every place.
// Click or tap a place to go there; arrow keys move between places, Enter travels.
import type { Scene, Zone } from './assets';
import { showModal, closeModal } from '../ui/modal';
import { esc, projects } from '../content';

export type MapHost = {
  town: Scene;
  sceneName: string;
  player: { x: number; y: number };
  palData: Uint8Array;
  returnDoor: string | null;
  secrets: { found: number; total: number };
  travel: (z: Zone) => void;
  openProject: (slug: string) => void;
};

export function openMap(h: MapHost) {
  const t = h.town;
  const places = t.zones.filter((z) => z.label);
  // where to put "you are here": the player in town, or the door of the building they're in
  let here = { x: h.player.x, y: h.player.y };
  if (h.sceneName !== 'town') {
    const door = t.zones.find((z) => z.to === h.sceneName);
    if (door) here = { x: (door.rect[0] + door.rect[2]) / 2, y: door.rect[3] };
  }
  const pct = (x: number, y: number) => `left:${((x / t.w) * 100).toFixed(2)}%;top:${((y / t.h) * 100).toFixed(2)}%`;
  const centre = (z: Zone) => ({ x: (z.rect[0] + z.rect[2]) / 2, y: (z.rect[1] + z.rect[3]) / 2 });
  const html = `<div class="detail mapsheet">
    <div class="d-head"><h2>Map</h2><span class="stack">Tap or click a place to go there · arrow keys + Enter</span></div>
    <div class="mapbox">
      <canvas width="${t.w}" height="${t.h}" aria-hidden="true"></canvas>
      ${places.map((z, i) => {
        const c = centre(z);
        return `<button type="button" class="pin" data-i="${i}" style="${pct(c.x, z.rect[1] - 4)}" aria-label="Go to ${esc(z.label!)}: ${esc(z.sub || '')}">${esc(z.label!)}</button>`;
      }).join('')}
      <span class="here" style="${pct(here.x, here.y)}" aria-hidden="true"></span>
    </div>
    <p class="role"><span class="here-key"></span> you are here${h.sceneName !== 'town' ? ` (inside the ${esc(h.sceneName)})` : ''} · secrets found ${h.secrets.found}/${h.secrets.total}</p>
    <p class="role">Projects: ${projects.map((p) => `<button class="link" data-proj="${esc(p.slug)}">${esc(p.name)}</button>`).join(' · ')}</p>
  </div>`;
  showModal(html, { skin: 'game', label: 'Map' });
  const sheet = document.querySelector('.modal .mapsheet') as HTMLElement;

  // paint the town through the live palette
  const cv = sheet.querySelector('canvas') as HTMLCanvasElement;
  const g = cv.getContext('2d')!;
  const im = g.createImageData(t.w, t.h);
  const P = h.palData;
  for (let i = 0; i < t.idx.length; i++) {
    const k = t.idx[i] * 4;
    im.data[i * 4] = P[k]; im.data[i * 4 + 1] = P[k + 1]; im.data[i * 4 + 2] = P[k + 2]; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);

  const pins = [...sheet.querySelectorAll<HTMLButtonElement>('.pin')];
  sheet.addEventListener('click', (e) => {
    const el = e.target as HTMLElement;
    const pin = el.closest<HTMLElement>('.pin');
    if (pin) {
      closeModal();
      h.travel(places[Number(pin.dataset.i)]);
      return;
    }
    const s = el.closest<HTMLElement>('[data-proj]')?.dataset.proj;
    if (s) h.openProject(s);
  });
  // spatial arrow-key navigation between pins
  sheet.addEventListener('keydown', (e) => {
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const d = dirs[e.key];
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    const cur = pins.indexOf(document.activeElement as HTMLButtonElement);
    if (cur < 0) return pins[0]?.focus();
    const a = centre(places[cur]);
    let best = -1, bestScore = Infinity;
    places.forEach((z, i) => {
      if (i === cur) return;
      const b = centre(z), dx = b.x - a.x, dy = b.y - a.y;
      const along = dx * d[0] + dy * d[1];
      if (along <= 0) return;
      const score = along + 2 * Math.abs(dx * d[1] + dy * d[0]);
      if (score < bestScore) { bestScore = score; best = i; }
    });
    if (best >= 0) pins[best].focus();
  });
  // start keyboard focus on the nearest place
  let near = 0, nd = Infinity;
  places.forEach((z, i) => { const c = centre(z), dd = Math.hypot(c.x - here.x, c.y - here.y); if (dd < nd) { nd = dd; near = i; } });
  pins[near]?.focus({ preventScroll: true });
}

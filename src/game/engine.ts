import { World, Scene, Zone, Dir } from './assets';
import { Renderer, Tex } from './renderer';
import { Input } from './input';
import { animatedPalette, istTimeOfDay, lerpPalette, TimeOfDay } from './palette';
import { showModal, modalOpen, closeModal } from '../ui/modal';
import { projectDetail } from '../ui/project';
import { panelHtml } from '../ui/panels';
import { projectBySlug, projects, site, esc } from '../content';

type Callbacks = { onPlain: () => void; onSnake: () => void };
const SPEED = 72; // scene px / s
const TICK_MS = 150;
const HB = { w: 10, h: 6 }; // player hitbox at the feet

const PLACES: { label: string; scene: string; door?: string }[] = [
  { label: 'Town square', scene: 'town' },
  { label: 'Lab · research', scene: 'lab' },
  { label: 'Arcade · projects', scene: 'arcade' },
  { label: 'Gallery · art', scene: 'gallery' },
  { label: 'Home · resume', scene: 'home' },
  { label: 'Radio · music', scene: 'radio' },
];

export class Game {
  r: Renderer;
  input = new Input();
  overlay: HTMLCanvasElement;
  octx: CanvasRenderingContext2D;
  scene!: Scene;
  sceneTex: Record<string, Tex> = {};
  spriteTex: Record<string, Tex> = {};
  player = { x: 0, y: 0, dir: 'up' as Dir, moving: false, anim: 0 };
  cam = { x: 0, y: 0 };
  scale = 3;
  tick = 0;
  tickAcc = 0;
  tod: TimeOfDay = istTimeOfDay();
  todMode: 'auto' | TimeOfDay = 'auto';
  basePal: Record<string, string>;
  fromPal: Record<string, string> | null = null;
  palK = 1;
  dialogue: string[] = [];
  dialogueEl: HTMLElement;
  bannerEl: HTMLElement;
  fadeEl: HTMLElement;
  hudEl: HTMLElement;
  lastBanner = '';
  returnDoor: string | null = null;
  running = false;
  frozen = false;
  reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  last = 0;
  time = 0;
  dex = new Set<string>(JSON.parse(localStorage.getItem('kb_dex') || '[]'));

  constructor(public root: HTMLElement, public world: World, public cb: Callbacks) {
    root.innerHTML = `
      <canvas class="gl" aria-label="Clock Gate Bay, a pixel-art town. Use arrow keys to walk, Z or Enter to interact, M for the map, Esc for the plain portfolio."></canvas>
      <canvas class="fx" aria-hidden="true"></canvas>
      <div class="banner" aria-live="polite"></div>
      <div class="dialogue" role="dialog" aria-live="polite" hidden></div>
      <div class="hud">
        <button type="button" data-hud="map">Map <kbd>M</kbd></button>
        <button type="button" data-hud="time" aria-label="Time of day">☀ Auto</button>
        <span class="dex" title="Projects you've visited">Projectdex 0/${projects.length}</span>
        <button type="button" data-hud="plain" class="solid">I'M A RECRUITER ▸</button>
      </div>
      <div class="fade"></div>`;
    this.r = new Renderer(root.querySelector('canvas.gl')!);
    this.r.transparent = world.transparent;
    this.overlay = root.querySelector('canvas.fx')!;
    this.octx = this.overlay.getContext('2d')!;
    this.dialogueEl = root.querySelector('.dialogue')!;
    this.bannerEl = root.querySelector('.banner')!;
    this.fadeEl = root.querySelector('.fade')!;
    this.hudEl = root.querySelector('.hud')!;
    this.basePal = world.palettes[this.tod];
    this.hudEl.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button')?.dataset.hud;
      if (b === 'map') this.openMap();
      if (b === 'time') this.cycleTime();
      if (b === 'plain') this.cb.onPlain();
    });
    if (matchMedia('(pointer: coarse)').matches) this.input.mountTouch(root);
    for (const [name, s] of Object.entries(world.scenes)) this.sceneTex[name] = this.r.texture(s.idx, s.w, s.h);
    for (const [name, sp] of Object.entries(world.sprites))
      for (const [dir, frames] of Object.entries(sp.frames))
        frames.forEach((f, i) => (this.spriteTex[`${name}:${dir}:${i}`] = this.r.texture(f, sp.w, sp.h)));
    window.addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (this.last = performance.now()));
    this.updateDex();
    this.enter('town');
    this.resize();
  }

  // ---------------------------------------------------------------- lifecycle
  start() {
    if (this.running) return;
    this.running = true;
    this.input.enabled = true;
    this.root.hidden = false;
    this.resize();
    this.last = performance.now();
    const loop = (t: number) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (t - this.last) / 1000);
      this.last = t;
      if (!document.hidden) this.update(dt);
      this.render();
      this.input.endFrame();
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }
  stop() {
    this.running = false;
    this.input.enabled = false;
    this.root.hidden = true;
  }

  resize() {
    const W = this.root.clientWidth || innerWidth;
    const H = this.root.clientHeight || innerHeight;
    this.scale = Math.max(2, Math.min(6, Math.floor(Math.min(W / 240, H / 160))));
    if (W < 520) this.scale = Math.max(2, Math.floor(W / 200));
    this.r.resize(W, H, this.scale);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(W * dpr);
    this.overlay.height = Math.round(H * dpr);
    this.overlay.style.width = W + 'px';
    this.overlay.style.height = H + 'px';
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // ---------------------------------------------------------------- scenes
  enter(name: string, at?: { x: number; y: number; dir: Dir }) {
    this.scene = this.world.scenes[name];
    const sp = at || this.scene.spawn;
    Object.assign(this.player, { x: sp.x, y: sp.y, dir: sp.dir, moving: false });
    this.lastBanner = '';
  }

  transition(fn: () => void) {
    this.frozen = true;
    this.fadeEl.classList.add('on');
    setTimeout(() => {
      fn();
      this.snapCamera();
      this.fadeEl.classList.remove('on');
      setTimeout(() => (this.frozen = false), 180);
    }, this.reduce ? 0 : 220);
  }

  goTo(scene: string) {
    if (scene === 'town') {
      const z = this.returnDoor && this.world.scenes.town.zones.find((q) => q.id === this.returnDoor);
      this.transition(() => this.enter('town', z ? { x: (z.rect[0] + z.rect[2]) / 2, y: z.rect[3] + 10, dir: 'down' } : undefined));
      this.returnDoor = null;
    } else {
      const door = this.world.scenes.town.zones.find((q) => q.to === scene);
      this.returnDoor = door?.id || null;
      this.transition(() => this.enter(scene));
    }
  }

  // ---------------------------------------------------------------- update
  blocked(x: number, y: number) {
    const s = this.scene;
    const x0 = x - HB.w / 2, x1 = x + HB.w / 2, y0 = y - HB.h, y1 = y;
    if (x0 < 0 || y0 < 0 || x1 > s.w || y1 > s.h) return true;
    for (let cy = Math.floor(y0 / s.cell); cy <= Math.floor((y1 - 0.01) / s.cell); cy++)
      for (let cx = Math.floor(x0 / s.cell); cx <= Math.floor((x1 - 0.01) / s.cell); cx++)
        if (s.solid[cy * s.cw + cx]) return true;
    for (const n of s.npcs) if (x1 > n.x + 3 && x0 < n.x + 13 && y1 > n.y + 14 && y0 < n.y + 20) return true;
    return false;
  }

  hit(z: Zone, x0: number, y0: number, x1: number, y1: number) {
    const [a, b, c, d] = z.rect;
    return x1 > a && x0 < c && y1 > b && y0 < d;
  }

  update(dt: number) {
    this.time += dt;
    // animation tick (palette cycling) at a fixed 150 ms
    if (!this.reduce) {
      this.tickAcc += dt * 1000;
      while (this.tickAcc >= TICK_MS) {
        this.tickAcc -= TICK_MS;
        this.tick = (this.tick + 1) % 720;
      }
    }
    if (this.todMode === 'auto' && Math.floor(this.time) % 30 === 0) {
      const t = istTimeOfDay();
      if (t !== this.tod) this.setTod(t);
    }
    if (this.palK < 1) this.palK = Math.min(1, this.palK + dt / 4);
    const base = this.fromPal && this.palK < 1 ? lerpPalette(this.fromPal, this.basePal, this.palK) : this.basePal;
    this.r.setPalette(this.world.keys, animatedPalette(base, this.tod, this.tick));

    const inp = this.input;
    if (inp.take('esc')) {
      if (!closeModal() && this.dialogue.length === 0) this.cb.onPlain();
      else this.closeDialogue();
      return;
    }
    if (modalOpen()) return;
    if (this.dialogue.length) {
      if (inp.take('a')) this.advanceDialogue();
      if (inp.take('b')) this.closeDialogue();
      return;
    }
    if (inp.take('map')) return this.openMap();
    if (inp.take('help')) return this.openHelp();
    if (this.frozen) return;

    const p = this.player;
    const d = inp.dir();
    p.moving = false;
    if (d && ['up', 'down', 'left', 'right'].includes(d)) {
      p.dir = d as Dir;
      const v = SPEED * dt;
      const dx = d === 'left' ? -v : d === 'right' ? v : 0;
      const dy = d === 'up' ? -v : d === 'down' ? v : 0;
      if (dx && !this.blocked(p.x + dx, p.y)) { p.x += dx; p.moving = true; }
      if (dy && !this.blocked(p.x, p.y + dy)) { p.y += dy; p.moving = true; }
      if (!p.moving) p.anim = 0;
    }
    if (p.moving) p.anim += dt * 8;
    else p.anim = 0;

    const x0 = p.x - HB.w / 2, x1 = p.x + HB.w / 2, y0 = p.y - HB.h, y1 = p.y;
    // doors trigger by walking into them
    if (d) {
      for (const z of this.scene.zones) {
        if (z.kind !== 'door' || !this.hit(z, x0, y0, x1, y1)) continue;
        if (z.to === 'town') return this.goTo('town');
        if (z.to.startsWith('panel:')) {
          p.y += 6;
          return this.openTarget(z.to);
        }
        return this.goTo(z.to);
      }
    }
    // location banner near labelled zones
    let near = '';
    for (const z of this.scene.zones) {
      if (!z.label) continue;
      const cx = (z.rect[0] + z.rect[2]) / 2, cy = (z.rect[1] + z.rect[3]) / 2;
      if (Math.hypot(cx - p.x, cy - p.y) < 34) near = z.id;
      if (near === z.id && this.lastBanner !== z.id) this.showBanner(z.label, z.sub || '');
    }
    if (!near && this.lastBanner) this.hideBanner();
    this.lastBanner = near;

    // interact
    if (inp.take('a')) {
      const off = 10;
      const px0 = x0 + (p.dir === 'left' ? -off : p.dir === 'right' ? off : 0);
      const px1 = x1 + (p.dir === 'left' ? -off : p.dir === 'right' ? off : 0);
      const py0 = y0 + (p.dir === 'up' ? -off : p.dir === 'down' ? off : 0) - 4;
      const py1 = y1 + (p.dir === 'up' ? -off : p.dir === 'down' ? off : 0);
      for (const n of this.scene.npcs) {
        if (px1 > n.x && px0 < n.x + 16 && py1 > n.y + 6 && py0 < n.y + 22) return this.say(site.dialogue[n.say] || ['...']);
      }
      for (const z of this.scene.zones) {
        if (z.kind === 'talk' && this.hit(z, px0, py0, px1, py1)) return this.openTarget(z.to);
      }
    }
  }

  openTarget(to: string) {
    const [kind, id] = [to.split(':')[0], to.slice(to.indexOf(':') + 1)];
    if (kind === 'project') {
      const p = projectBySlug(id);
      if (!p) return;
      this.dex.add(p.slug);
      localStorage.setItem('kb_dex', JSON.stringify([...this.dex]));
      this.updateDex();
      showModal(projectDetail(p), { skin: 'game', label: p.name });
    } else if (kind === 'panel') showModal(panelHtml(id), { skin: 'game', label: id });
    else if (kind === 'art') showModal(panelHtml('art:' + id), { skin: 'game', label: 'Artwork' });
    else if (kind === 'say') this.say(site.dialogue[id] || ['...']);
    else if (to === 'snake') this.cb.onSnake();
  }

  updateDex() {
    const el = this.hudEl.querySelector('.dex');
    if (el) el.textContent = `Projectdex ${this.dex.size}/${projects.length}`;
  }

  // ---------------------------------------------------------------- UI
  say(lines: string[]) {
    this.dialogue = [...lines];
    this.renderDialogue();
  }
  renderDialogue() {
    const el = this.dialogueEl;
    if (!this.dialogue.length) {
      el.hidden = true;
      return;
    }
    el.hidden = false;
    const text = this.dialogue[0];
    el.innerHTML = `<p></p><span class="more">${this.dialogue.length > 1 ? '▼' : '■'}</span>`;
    const pEl = el.querySelector('p')!;
    if (this.reduce) pEl.textContent = text;
    else {
      let i = 0;
      const step = () => {
        if (this.dialogue[0] !== text) return;
        i += 2;
        pEl.textContent = text.slice(0, i);
        if (i < text.length) setTimeout(step, 50);
      };
      step();
    }
  }
  advanceDialogue() {
    this.dialogue.shift();
    this.renderDialogue();
  }
  closeDialogue() {
    this.dialogue = [];
    this.renderDialogue();
  }
  showBanner(label: string, sub: string) {
    this.bannerEl.innerHTML = `<b>${esc(label)}</b><span>${esc(sub)}</span>`;
    this.bannerEl.classList.add('on');
  }
  hideBanner() {
    this.bannerEl.classList.remove('on');
  }

  openMap() {
    const html = `<div class="detail"><div class="d-head"><h2>Map</h2><span class="stack">Fast travel</span></div>
      <div class="places">${PLACES.map((p, i) => `<button class="btn" data-place="${i}">${esc(p.label)}</button>`).join('')}</div>
      <p class="role">Projects: ${projects.map((p) => `<button class="link" data-proj="${esc(p.slug)}">${esc(p.name)}</button>`).join(' · ')}</p></div>`;
    showModal(html, { skin: 'game', label: 'Map' });
    document.querySelector('.modal .places')?.addEventListener('click', (e) => {
      const i = (e.target as HTMLElement).closest('button')?.dataset.place;
      if (i == null) return;
      closeModal();
      const pl = PLACES[Number(i)];
      if (pl.scene === 'town') this.transition(() => this.enter('town'));
      else this.goTo(pl.scene);
    });
    document.querySelector('.modal .role')?.addEventListener('click', (e) => {
      const s = (e.target as HTMLElement).closest('button')?.dataset.proj;
      if (s) this.openTarget('project:' + s);
    });
  }
  openHelp() {
    showModal(`<div class="detail"><div class="d-head"><h2>Controls</h2></div><ul class="hl">
      <li>Arrows / WASD: walk</li><li>Z, Space or Enter: talk, read, open (A)</li><li>X or Backspace: close (B)</li>
      <li>M: map and fast travel</li><li>Esc: plain portfolio view</li></ul></div>`, { skin: 'game', label: 'Controls' });
  }
  cycleTime() {
    const order: ('auto' | TimeOfDay)[] = ['auto', 'day', 'golden', 'night'];
    this.todMode = order[(order.indexOf(this.todMode) + 1) % order.length];
    const btn = this.hudEl.querySelector('[data-hud="time"]')!;
    btn.textContent = { auto: '☀ Auto', day: '☀ Day', golden: '◐ Golden', night: '☾ Night' }[this.todMode];
    this.setTod(this.todMode === 'auto' ? istTimeOfDay() : this.todMode);
  }
  setTod(t: TimeOfDay) {
    if (t === this.tod) return;
    this.fromPal = this.basePal;
    this.basePal = this.world.palettes[t];
    this.palK = this.reduce ? 1 : 0;
    this.tod = t;
  }

  // ---------------------------------------------------------------- render
  snapCamera() {
    const s = this.scene, v = this.r.view;
    const cx = s.w <= v.w ? (s.w - v.w) / 2 : Math.max(0, Math.min(s.w - v.w, this.player.x - v.w / 2));
    const cy = s.h <= v.h ? (s.h - v.h) / 2 : Math.max(0, Math.min(s.h - v.h, this.player.y - 10 - v.h / 2));
    this.cam.x = Math.round(cx * this.scale) / this.scale;
    this.cam.y = Math.round(cy * this.scale) / this.scale;
  }

  render() {
    this.snapCamera();
    const pal = this.r.palData;
    const oi = this.world.keys.indexOf('ol');
    this.r.begin(this.cam.x, this.cam.y, [pal[oi * 4] * 0.6, pal[oi * 4 + 1] * 0.6, pal[oi * 4 + 2] * 0.6]);
    this.r.draw(this.sceneTex[this.scene.name], 0, 0);
    type Ent = { y: number; draw: () => void };
    const ents: Ent[] = this.scene.npcs.map((n) => ({
      y: n.y + 19,
      draw: () => {
        const bob = !this.reduce && Math.floor(this.time * 1.2 + n.x) % 4 === 0 ? 1 : 0;
        this.r.draw(this.spriteTex[`${n.sprite}:down:${bob}`] || this.spriteTex[`${n.sprite}:down:0`], n.x, n.y);
      },
    }));
    const p = this.player;
    const frame = p.moving ? Math.floor(p.anim) % 4 : 0;
    ents.push({ y: p.y, draw: () => this.r.draw(this.spriteTex[`hero:${p.dir}:${frame}`], p.x - 8, p.y - 19) });
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.draw());
    this.renderFx();
  }

  // Cheap screen-space ambience (Animation board rows that aren't palette tricks).
  renderFx() {
    const c = this.octx, S = this.scale;
    c.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (this.scene.name !== 'town') return;
    const t = this.reduce ? 0 : this.time;
    const X = (x: number) => (x - this.cam.x) * S, Y = (y: number) => (y - this.cam.y) * S;
    if (this.tod !== 'night') {
      c.fillStyle = this.tod === 'golden' ? 'rgba(90,30,10,0.12)' : 'rgba(16,24,60,0.12)';
      for (const [y, w, h, off] of [[40, 140, 56, 0], [210, 170, 66, 260], [330, 126, 50, 470]]) {
        const x = ((t * 7 + off) % (this.scene.w + 400)) - 200;
        c.beginPath();
        c.ellipse(X(x), Y(y), (w / 2) * S, (h / 2) * S, 0, 0, Math.PI * 2);
        c.fill();
      }
      if (this.tod === 'day') {
        c.fillStyle = '#2b2236';
        for (const [off, yy] of [[0, 360], [90, 376]]) {
          const x = ((t * 16 + off) % (this.scene.w + 120)) - 60;
          const y = yy + Math.sin(t * 2 + off) * 4;
          const wing = Math.floor(t * 6 + off) % 2;
          for (const [dx, dy] of [[0, 0], [1, 1], [2, 1 - wing], [3, 2 - wing], [4, 1 - wing], [5, 1], [6, 0]]) c.fillRect(X(x + dx), Y(y + dy - 2), S, S);
        }
      }
    } else {
      const lx = X(224), ly = Y(344);
      c.fillStyle = 'rgba(255,244,160,0.11)';
      for (const k of [0, Math.PI]) {
        const a = t * ((Math.PI * 2) / 9) + k;
        c.beginPath();
        c.moveTo(lx, ly);
        c.arc(lx, ly, 190 * S, a - 0.09, a + 0.09);
        c.closePath();
        c.fill();
      }
      const ff = [[20, 140], [34, 120], [60, 150], [410, 130], [430, 160], [140, 250], [176, 240], [160, 226], [30, 320], [70, 300], [300, 320], [420, 300], [260, 240], [196, 128]];
      ff.forEach(([x, y], i) => {
        const a = Math.max(0, Math.sin(t * 1.5 + i * 1.7));
        c.fillStyle = `rgba(234,255,138,${(0.9 * a).toFixed(2)})`;
        c.shadowColor = 'rgba(220,255,120,0.8)';
        c.shadowBlur = 8 * a;
        c.fillRect(X(x + Math.sin(t * 0.7 + i) * 3), Y(y + Math.cos(t * 0.5 + i) * 4), S * 2, S * 2);
      });
      c.shadowBlur = 0;
    }
  }
}

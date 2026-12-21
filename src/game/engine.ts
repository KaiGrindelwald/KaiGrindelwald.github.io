import { World, Scene, Zone, Dir } from './assets';
import { Renderer, Tex } from './renderer';
import { Input } from './input';
import { animatedPalette, istTimeOfDay, lerpPalette, TimeOfDay } from './palette';
import { showModal, modalOpen, closeModal } from '../ui/modal';
import { projectDetail } from '../ui/project';
import { panelHtml } from '../ui/panels';
import { showGuide } from '../ui/guide';
import { projectBySlug, projects, site, esc } from '../content';
import { buildMask, maskFree, move, nearestFree, Mask, FreeFn } from './physics';
import { mountTouch } from './touch';
import { openMap } from './map';
import { townProps, Prop, secrets, SECRETS, shiftPalette, SHIFT_SECONDS, SHIFT_MEMO } from './eggs';
import { hasStation, toggleStation, stationOn, onStation, resumeOnGesture, jukeboxHtml, bindJukebox } from '../audio/music';

type Callbacks = { onPlain: () => void; onSnake: () => void };
const SPEED = 72; // scene px / s
const TICK_MS = 150;
const HB = { w: 10, h: 5 }; // player hitbox at the feet
const NPC_FOOT = { x0: 3, x1: 13, y0: 14, y1: 20 }; // NPC feet box inside its 16x20 sprite

/** Something the player can use right now, shown as a prompt over their head. */
type Target = { verb: string; run: () => void };

/** The world-model dream takes over update and render while it runs (see dream.ts). */
export type Overlay = { update(dt: number): void; render(): void; resize?(): void; exit(): void };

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
  afterDialogue: (() => void) | null = null;
  dialogueEl: HTMLElement;
  bannerEl: HTMLElement;
  promptEl: HTMLElement;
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
  masks: Record<string, Mask> = {};
  free!: FreeFn;
  debug = /[?&]debug\b/.test(location.search);
  touch: { isTouch: () => boolean };
  props: Record<string, Prop[]> = {};
  shiftUntil = 0;
  overlayMode: Overlay | null = null;
  target: Target | null = null;
  lastPrompt = '';

  constructor(public root: HTMLElement, public world: World, public cb: Callbacks) {
    root.innerHTML = `
      <canvas class="gl" aria-label="Clock Gate Bay, a pixel-art town. Arrow keys or WASD to walk, Z or Enter to interact, M for the map, / for help, Esc for the plain portfolio."></canvas>
      <canvas class="fx" aria-hidden="true"></canvas>
      <div class="banner" aria-live="polite"></div>
      <div class="prompt" aria-hidden="true" hidden></div>
      <div class="dialogue" role="dialog" aria-live="polite" hidden></div>
      <div class="hud">
        <button type="button" data-hud="map" class="h-wide">Map <kbd>M</kbd></button>
        <button type="button" data-hud="help" class="h-wide" aria-label="How to play">?</button>
        <button type="button" data-hud="sound" class="h-wide" aria-label="Town radio" hidden>♪ Off</button>
        <button type="button" data-hud="time" class="h-wide" aria-label="Time of day">☀ Auto</button>
        <span class="dex h-wide" title="Projects you've opened">Projectdex 0/${projects.length}</span>
        <button type="button" data-hud="menu" class="h-narrow" aria-label="Menu">☰</button>
        <button type="button" data-hud="plain" class="solid"><span class="h-wide">I'M A RECRUITER ▸</span><span class="h-narrow">PLAIN VIEW ▸</span></button>
      </div>
      <div class="fade"></div>`;
    this.r = new Renderer(root.querySelector('canvas.gl')!);
    this.r.transparent = world.transparent;
    this.overlay = root.querySelector('canvas.fx')!;
    this.octx = this.overlay.getContext('2d')!;
    this.dialogueEl = root.querySelector('.dialogue')!;
    this.bannerEl = root.querySelector('.banner')!;
    this.promptEl = root.querySelector('.prompt')!;
    this.fadeEl = root.querySelector('.fade')!;
    this.hudEl = root.querySelector('.hud')!;
    this.basePal = world.palettes[this.tod];
    this.hudEl.addEventListener('click', (e) => this.hud((e.target as HTMLElement).closest('button')?.dataset.hud));
    // tapping the dialogue box advances it (touch players have A too, but the box is the obvious target)
    this.dialogueEl.addEventListener('pointerdown', (e) => { e.preventDefault(); this.input.tap('a'); });
    this.touch = mountTouch(root, this.input);
    for (const [name, s] of Object.entries(world.scenes)) this.sceneTex[name] = this.r.texture(s.idx, s.w, s.h);
    for (const [name, sp] of Object.entries(world.sprites))
      for (const [dir, frames] of Object.entries(sp.frames))
        frames.forEach((f, i) => (this.spriteTex[`${name}:${dir}:${i}`] = this.r.texture(f, sp.w, sp.h)));
    this.props.town = townProps({
      tod: () => this.tod,
      time: () => this.time,
      say: (l, then) => this.say(l, then),
      dialogue: site.dialogue,
      startShift: () => this.startShift(),
      shifting: () => this.shifting(),
    });
    const sound = this.hudEl.querySelector('[data-hud="sound"]') as HTMLElement;
    if (hasStation()) {
      sound.hidden = false;
      onStation((on) => (sound.textContent = on ? '♪ On' : '♪ Off'));
      resumeOnGesture();
    }
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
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
    if (!localStorage.getItem('kb_guide')) {
      localStorage.setItem('kb_guide', '1');
      setTimeout(() => this.running && showGuide(this.touch.isTouch()), 400);
    }
    const loop = (t: number) => {
      if (!this.running) return;
      const dt = Math.max(0, Math.min(0.05, (t - this.last) / 1000)); // rAF time can precede performance.now() at start
      this.last = t;
      if (!document.hidden) this.update(dt);
      if (this.overlayMode) this.overlayMode.render();
      else this.render();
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
    const vv = window.visualViewport;
    const W = this.root.clientWidth || vv?.width || innerWidth;
    const H = this.root.clientHeight || vv?.height || innerHeight;
    // integer zoom so pixels stay square; never smaller than 2, and on narrow phones keep ~180+ game px across
    this.scale = Math.max(2, Math.min(6, Math.floor(Math.min(W / 240, H / 160))));
    if (W < 520) this.scale = Math.max(2, Math.floor(W / 180));
    this.r.resize(W, H, this.scale);
    const dpr = Math.min(devicePixelRatio || 1, 2);
    this.overlay.width = Math.round(W * dpr);
    this.overlay.height = Math.round(H * dpr);
    this.overlay.style.width = W + 'px';
    this.overlay.style.height = H + 'px';
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.overlayMode?.resize?.();
  }

  // ---------------------------------------------------------------- HUD + menus
  hud(b?: string) {
    if (!b) return;
    if (b === 'map') this.openMap();
    if (b === 'help') this.openHelp();
    if (b === 'time') this.cycleTime();
    if (b === 'sound') toggleStation();
    if (b === 'plain') this.cb.onPlain();
    if (b === 'menu') this.openMenu();
  }
  todLabel() {
    return { auto: '☀ Auto', day: '☀ Day', golden: '◐ Golden', night: '☾ Night' }[this.todMode];
  }
  openMenu() {
    const items = [
      ['map', 'Map'], ['help', 'How to play'], ['time', `Time of day: ${this.todLabel()}`],
      ...(hasStation() ? [['sound', `Radio: ${stationOn() ? 'on' : 'off'}`]] : []),
      ['plain', "I'm a recruiter: plain view"],
    ];
    showModal(`<div class="detail"><div class="d-head"><h2>Menu</h2><span class="stack">Projectdex ${this.dex.size}/${projects.length} · secrets ${secrets.size}/${SECRETS.length}</span></div>
      <div class="places">${items.map(([k, l]) => `<button class="btn" type="button" data-m="${k}">${esc(l)}</button>`).join('')}</div></div>`, { skin: 'game', label: 'Menu' });
    document.querySelector('.modal .places')?.addEventListener('click', (e) => {
      const k = (e.target as HTMLElement).closest<HTMLElement>('[data-m]')?.dataset.m;
      if (!k) return;
      if (k === 'time' || k === 'sound') {
        this.hud(k);
        closeModal();
        this.openMenu();
        return;
      }
      closeModal();
      this.hud(k);
    });
  }

  // ---------------------------------------------------------------- scenes
  enter(name: string, at?: { x: number; y: number; dir: Dir }) {
    this.scene = this.world.scenes[name];
    const s = this.scene;
    const m = (this.masks[name] ||= buildMask(s.solid, s.w, s.h));
    const mf = maskFree(m);
    this.free = (x0, y0, x1, y1) => {
      if (!mf(x0, y0, x1, y1)) return false;
      for (const n of s.npcs)
        if (x1 > n.x + NPC_FOOT.x0 && x0 < n.x + NPC_FOOT.x1 && y1 > n.y + NPC_FOOT.y0 && y0 < n.y + NPC_FOOT.y1) return false;
      return true;
    };
    const sp = at || s.spawn;
    Object.assign(this.player, { x: sp.x, y: sp.y, dir: sp.dir, moving: false });
    nearestFree(this.player, HB, this.free);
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

  /** Map travel: into the building behind a door, or to the spot in front of anything else. */
  travel(z: Zone) {
    if (z.kind === 'door' && !z.to.startsWith('panel:')) return this.goTo(z.to);
    this.returnDoor = null;
    this.transition(() => this.enter('town', { x: (z.rect[0] + z.rect[2]) / 2, y: z.rect[3] + 9, dir: 'up' }));
  }

  hit(z: Zone, x0: number, y0: number, x1: number, y1: number) {
    const [a, b, c, d] = z.rect;
    return x1 > a && x0 < c && y1 > b && y0 < d;
  }

  shifting() {
    return this.time < this.shiftUntil;
  }
  startShift() {
    this.shiftUntil = this.time + SHIFT_SECONDS;
    setTimeout(() => {
      if (!this.running) return;
      showModal(SHIFT_MEMO, { skin: 'game', label: 'Internal memo' });
    }, SHIFT_SECONDS * 1000 + 400);
  }

  // ---------------------------------------------------------------- update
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
    let pal = animatedPalette(base, this.tod, this.tick);
    if (this.shifting()) {
      const left = this.shiftUntil - this.time;
      pal = shiftPalette(pal, Math.min(1, (SHIFT_SECONDS - left) / 1.2, left / 1.2));
    }
    this.r.setPalette(this.world.keys, pal);

    const inp = this.input;
    if (this.overlayMode) {
      this.overlayMode.update(dt);
      return;
    }
    if (inp.take('esc')) {
      if (!closeModal() && this.dialogue.length === 0) this.cb.onPlain();
      else this.closeDialogue();
      return;
    }
    if (modalOpen()) return this.setPrompt(null);
    if (this.dialogue.length) {
      this.setPrompt(null);
      if (inp.take('a')) this.advanceDialogue();
      if (inp.take('b')) this.closeDialogue();
      return;
    }
    if (inp.take('debug')) this.debug = !this.debug;
    if (inp.take('map')) return this.openMap();
    if (inp.take('help')) return this.openHelp();
    if (this.frozen) return;

    const p = this.player;
    const d = inp.dir();
    const v = inp.vec();
    p.moving = false;
    if (d) p.dir = d as Dir;
    if (v.x || v.y) {
      const { mx, my } = move(p, HB, v.x * SPEED * dt, v.y * SPEED * dt, this.free);
      p.moving = Math.abs(mx) + Math.abs(my) > 0.01;
    }
    if (p.moving) p.anim += dt * 8 * Math.max(0.5, Math.hypot(v.x, v.y));
    else p.anim = 0;

    const x0 = p.x - HB.w / 2, x1 = p.x + HB.w / 2, y0 = p.y - HB.h, y1 = p.y;
    // doors trigger by walking into them
    if (d) {
      for (const z of this.scene.zones) {
        if (z.kind !== 'door' || !this.hit(z, x0, y0, x1, y1)) continue;
        if (z.to === 'town') return this.goTo('town');
        if (z.to.startsWith('panel:')) {
          this.stepOut(z);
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

    // what's in front of the player: shown as a prompt, used on A
    this.target = this.findTarget();
    this.setPrompt(this.target);
    if (inp.take('a') && this.target) this.target.run();
  }

  findTarget(): Target | null {
    const p = this.player, off = 10;
    const x0 = p.x - HB.w / 2, x1 = p.x + HB.w / 2, y0 = p.y - HB.h, y1 = p.y;
    const px0 = x0 + (p.dir === 'left' ? -off : p.dir === 'right' ? off : 0);
    const px1 = x1 + (p.dir === 'left' ? -off : p.dir === 'right' ? off : 0);
    const py0 = y0 + (p.dir === 'up' ? -off : p.dir === 'down' ? off : 0) - 4;
    const py1 = y1 + (p.dir === 'up' ? -off : p.dir === 'down' ? off : 0);
    for (const n of this.scene.npcs) {
      if (px1 > n.x && px0 < n.x + 16 && py1 > n.y + 6 && py0 < n.y + 22) return { verb: 'Talk', run: () => this.talkTo(n.id, n.say) };
    }
    for (const pr of this.props[this.scene.name] || []) {
      if (!pr.talk || !pr.act || !pr.visible()) continue;
      const [a, b, c, dd] = pr.talk;
      if (px1 > a && px0 < c && py1 > b && py0 < dd) return { verb: pr.verb || 'Look', run: pr.act };
    }
    for (const z of this.scene.zones) {
      if (z.kind === 'talk' && this.hit(z, px0, py0, px1, py1)) return { verb: verbFor(z.to), run: () => this.openTarget(z.to) };
    }
    return null;
  }

  setPrompt(t: Target | null) {
    const el = this.promptEl;
    if (!t) {
      if (!el.hidden) { el.hidden = true; this.lastPrompt = ''; }
      return;
    }
    const label = `${this.touch.isTouch() ? 'A' : 'Z'} · ${t.verb}`;
    if (label !== this.lastPrompt) { el.textContent = label; this.lastPrompt = label; }
    el.hidden = false;
    const S = this.scale;
    // above the head, unless facing up: then the target is above the head, so put the prompt under the feet
    const up = this.player.dir === 'up';
    const y = up ? this.player.y + 3 : this.player.y - 22;
    el.classList.toggle('below', up);
    el.style.transform = `translate(${Math.round((this.player.x - this.cam.x) * S)}px, ${Math.round((y - this.cam.y) * S)}px) translate(-50%, ${up ? '0' : '-100%'})`;
  }

  talkTo(id: string, say: string) {
    const D = site.dialogue;
    if (this.shifting() && (id === 'kid' || id === 'guide')) return this.say(D[id === 'kid' ? 'shift_kid' : 'shift_guide']);
    if (id === 'guide' && secrets.has('hex')) return this.say([...D.guide_town_hex]);
    if (id === 'prof') return this.say(D[say] || ['...'], () => this.offerDream());
    this.say(D[say] || ['...']);
  }

  /** Back the player out of a panel door (v1 pushed them 6 px down without checking for walls). */
  stepOut(z: Zone) {
    const p = this.player;
    const back = { up: [0, 1], down: [0, -1], left: [1, 0], right: [-1, 0] }[p.dir];
    for (let i = 0; i < 16; i++) {
      const x0 = p.x - HB.w / 2, x1 = p.x + HB.w / 2, y0 = p.y - HB.h, y1 = p.y;
      if (!this.hit(z, x0, y0, x1, y1)) break;
      if (!this.free(x0 + back[0], y0 + back[1], x1 + back[0], y1 + back[1])) break;
      p.x += back[0]; p.y += back[1];
    }
    p.x += back[0] * 2; p.y += back[1] * 2;
    nearestFree(p, HB, this.free);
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
    } else if (kind === 'panel' && id === 'worldmodel') this.offerDream();
    else if (kind === 'panel' && id === 'music') {
      showModal(jukeboxHtml(), { skin: 'game', label: 'Radio' });
      bindJukebox(document.querySelector('.modal .sheet') as HTMLElement);
    } else if (kind === 'panel') showModal(panelHtml(id), { skin: 'game', label: id });
    else if (kind === 'art') showModal(panelHtml('art:' + id), { skin: 'game', label: 'Artwork' });
    else if (kind === 'say') this.say(site.dialogue[id] || ['...']);
    else if (to === 'snake') this.cb.onSnake();
  }

  /** The Lab engineer asks before anything downloads; the dream only starts on a yes. */
  offerDream() {
    const seen = localStorage.getItem('kb_dream') === '1';
    showModal(`<div class="detail"><div class="d-head"><h2>${seen ? 'Back into the dream?' : 'Start the world model?'}</h2><span class="stack">Lab · the big screen</span></div>
      <p class="tag">A small world model trained on this town. It predicts every frame from the last one and your moves, on your device. You walk around inside its prediction; walk past the edge of the map and it starts making things up.</p>
      <p class="role">It downloads the model (about 1.2 MB) the first time and runs on your device. Nothing is sent anywhere.</p>
      <div class="links"><button class="btn solid" type="button" data-yes>Yes, start it</button><button class="btn" type="button" data-no>Not now</button></div></div>`, { skin: 'game', label: 'World model' });
    const sheet = document.querySelector('.modal .sheet') as HTMLElement;
    sheet.querySelector('[data-no]')?.addEventListener('click', () => closeModal());
    sheet.querySelector('[data-yes]')?.addEventListener('click', () => {
      localStorage.setItem('kb_dream', '1');
      closeModal();
      this.startDream();
    });
  }

  async startDream() {
    this.setPrompt(null);
    this.say(['Waking the model up...']);
    try {
      const { Dream } = await import('./dream');
      const d = await Dream.create(this, () => { this.overlayMode = null; this.resize(); });
      this.closeDialogue();
      this.overlayMode = d;
    } catch (e) {
      console.error(e);
      this.say(["The model wouldn't start on this device. Your browser may not support WebAssembly SIMD.", 'Everything else in the town still works.']);
    }
  }

  updateDex() {
    const el = this.hudEl.querySelector('.dex');
    if (el) el.textContent = `Projectdex ${this.dex.size}/${projects.length}`;
  }

  // ---------------------------------------------------------------- UI
  say(lines: string[], then?: () => void) {
    this.dialogue = [...lines];
    this.afterDialogue = then || null;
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
    if (!this.dialogue.length) this.finishDialogue();
  }
  closeDialogue() {
    const had = this.dialogue.length > 0;
    this.dialogue = [];
    this.renderDialogue();
    if (had) this.finishDialogue();
  }
  finishDialogue() {
    const f = this.afterDialogue;
    this.afterDialogue = null;
    f?.();
  }
  showBanner(label: string, sub: string) {
    this.bannerEl.innerHTML = `<b>${esc(label)}</b><span>${esc(sub)}</span>`;
    this.bannerEl.classList.add('on');
  }
  hideBanner() {
    this.bannerEl.classList.remove('on');
  }

  openMap() {
    openMap({
      town: this.world.scenes.town,
      sceneName: this.scene.name,
      player: this.player,
      palData: this.r.palData,
      returnDoor: this.returnDoor,
      secrets: { found: secrets.size, total: SECRETS.length },
      travel: (z) => this.travel(z),
      openProject: (s) => this.openTarget('project:' + s),
    });
  }
  openHelp() {
    showGuide(this.touch.isTouch());
  }
  cycleTime() {
    const order: ('auto' | TimeOfDay)[] = ['auto', 'day', 'golden', 'night'];
    this.todMode = order[(order.indexOf(this.todMode) + 1) % order.length];
    const btn = this.hudEl.querySelector('[data-hud="time"]')!;
    btn.textContent = this.todLabel();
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
    const props = (this.props[this.scene.name] || []).filter((pr) => pr.visible());
    for (const pr of props) if (pr.under) this.r.draw(this.spriteTex[`${pr.sprite}:down:${pr.frame?.() || 0}`], pr.x, pr.y);
    const ents: Ent[] = this.scene.npcs.map((n) => ({
      y: n.y + 19,
      draw: () => {
        const bob = !this.reduce && Math.floor(this.time * 1.2 + n.x) % 4 === 0 ? 1 : 0;
        this.r.draw(this.spriteTex[`${n.sprite}:down:${bob}`] || this.spriteTex[`${n.sprite}:down:0`], n.x, n.y);
      },
    }));
    for (const pr of props) {
      if (pr.under) continue;
      const tex = this.spriteTex[`${pr.sprite}:down:${pr.frame?.() || 0}`];
      ents.push({ y: pr.y + tex.h, draw: () => this.r.draw(tex, pr.x, pr.y) });
    }
    const p = this.player;
    const frame = p.moving ? Math.floor(p.anim) % 4 : 0;
    ents.push({ y: p.y, draw: () => this.r.draw(this.spriteTex[`hero:${p.dir}:${frame}`], p.x - 8, p.y - 19) });
    ents.sort((a, b) => a.y - b.y).forEach((e) => e.draw());
    if (this.shifting() && this.scene.name === 'town') {
      // floating objects orbit the player; "spinning" by flipping the sprite
      const t = this.time;
      [['duck', 0], ['floppy', 2.1], ['duck', 4.2]].forEach(([s, ph], i) => {
        const a = t * 0.9 + (ph as number);
        const x = p.x + Math.cos(a) * (30 + i * 6) - 5, y = p.y - 30 + Math.sin(a * 1.3) * 12;
        this.r.draw(this.spriteTex[`${s}:down:0`], x, y, Math.floor(t * 3 + i) % 2 === 0);
      });
    }
    this.renderFx();
  }

  // Collision debug: backtick or ?debug. Solid pixels red, doors cyan, talk zones yellow, hitbox white.
  debugCanvas: Record<string, HTMLCanvasElement> = {};
  renderDebug() {
    const c = this.octx, S = this.scale, s = this.scene;
    let dc = this.debugCanvas[s.name];
    if (!dc) {
      dc = this.debugCanvas[s.name] = document.createElement('canvas');
      dc.width = s.w; dc.height = s.h;
      const g = dc.getContext('2d')!, im = g.createImageData(s.w, s.h);
      for (let i = 0; i < s.solid.length; i++) if (s.solid[i]) im.data.set([255, 40, 60, 110], i * 4);
      g.putImageData(im, 0, 0);
    }
    const X = (x: number) => (x - this.cam.x) * S, Y = (y: number) => (y - this.cam.y) * S;
    c.imageSmoothingEnabled = false;
    c.drawImage(dc, X(0), Y(0), s.w * S, s.h * S);
    c.lineWidth = 1;
    for (const z of s.zones) {
      c.strokeStyle = z.kind === 'door' ? '#00ffff' : '#ffff00';
      const [a, b, cc, d] = z.rect;
      c.strokeRect(X(a), Y(b), (cc - a) * S, (d - b) * S);
    }
    for (const pr of this.props[s.name] || []) {
      if (!pr.talk || !pr.visible()) continue;
      c.strokeStyle = '#ff7fff';
      const [a, b, cc, d] = pr.talk;
      c.strokeRect(X(a), Y(b), (cc - a) * S, (d - b) * S);
    }
    const p = this.player;
    c.strokeStyle = '#ffffff';
    c.strokeRect(X(p.x - HB.w / 2), Y(p.y - HB.h), HB.w * S, HB.h * S);
  }

  // Cheap screen-space ambience (Animation board rows that aren't palette tricks).
  renderFx() {
    const c = this.octx, S = this.scale;
    c.clearRect(0, 0, this.overlay.width, this.overlay.height);
    if (this.debug) this.renderDebug();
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


function verbFor(to: string) {
  if (to.startsWith('project:')) return 'Open project';
  if (to.startsWith('art:')) return 'View';
  if (to === 'snake') return 'Play snake';
  if (to === 'panel:worldmodel') return 'Use';
  if (to === 'panel:music') return 'Jukebox';
  if (to.startsWith('panel:')) return 'Read';
  return 'Look';
}

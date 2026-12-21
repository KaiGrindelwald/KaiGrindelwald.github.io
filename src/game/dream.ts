// The Lab exhibit: walk around inside the world model's prediction of the town.
// The model (worldmodel/) sees one real frame, then every frame after that is its own prediction
// from the previous one and your moves. Walk past the edge of the map and it has never seen what's
// there, so it invents it. "Wake up" re-grounds it on the real town; "Reality" shows the truth.
import type { Game, Overlay } from './engine';
import type { Tex } from './renderer';
import type { Manifest } from './wm';
import { esc } from '../content';

const ACTIONS: [number, number][] = [[0, 0], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
const SPEED = 48; // px/s in the dream; one model step per 8 px

export class Dream implements Overlay {
  worker!: Worker;
  man!: Manifest;
  w = 160;
  h = 112;
  cell = 8;
  fx = 144; fy = 170;          // where the model believes the frame is (top-left, town px)
  dx = 144; dy = 170;          // where the displayed frame is
  off = { x: 0, y: 0 };        // walking offset inside the current cell
  tex!: Tex;
  frame!: Uint8Array;          // palette indices shown
  dreamFrame!: Uint8Array;
  cls2pal!: Uint8Array;
  pal2cls!: Int16Array;
  pending = false;
  reqId = 0;
  steps = 0;
  conf = 1;
  ms = 0;
  reality = false;
  dir: 'up' | 'down' | 'left' | 'right' = 'up';
  anim = 0;
  hud!: HTMLElement;
  scan!: HTMLCanvasElement;
  scale = 3;

  static async create(g: Game, onExit: () => void): Promise<Dream> {
    const d = new Dream(g, onExit);
    await d.init();
    return d;
  }
  constructor(public g: Game, public onExit: () => void) {}

  async init() {
    const base: string = (import.meta as any).env?.BASE_URL || '/';
    this.worker = new Worker(new URL('./dream-worker.ts', import.meta.url), { type: 'module' });
    this.man = await new Promise<Manifest>((res, rej) => {
      const to = setTimeout(() => rej(new Error('timeout')), 30000);
      this.worker.onmessage = (e) => {
        if (e.data.type === 'ready') { clearTimeout(to); res(e.data.manifest); }
        if (e.data.type === 'error') { clearTimeout(to); rej(new Error(e.data.message)); }
      };
      this.worker.postMessage({ type: 'init', manifestUrl: `${base}models/dream.json`, binUrl: `${base}models/dream.bin` });
    });
    this.w = this.man.frame.w; this.h = this.man.frame.h; this.cell = this.man.cell;
    this.cls2pal = Uint8Array.from(this.man.pal_idx);
    this.pal2cls = new Int16Array(256).fill(-1);
    this.man.pal_idx.forEach((p, c) => (this.pal2cls[p] = c));
    this.frame = new Uint8Array(this.w * this.h);
    this.tex = this.g.r.texture(this.frame, this.w, this.h);
    this.worker.onmessage = (e) => this.onFrame(e.data);
    this.buildHud();
    this.g.root.classList.add('dreaming');
    this.resize();
    // start the dream on the town square, from one real frame
    this.fx = this.dx = 144; this.fy = this.dy = 170;
    this.ground();
  }

  inside(x = this.fx, y = this.fy) {
    const t = this.g.world.scenes.town;
    return x >= 0 && y >= 0 && x + this.w <= t.w && y + this.h <= t.h;
  }

  /** The real town at (x, y), as palette indices; outside the map is the outline colour. */
  realCrop(x: number, y: number): Uint8Array {
    const t = this.g.world.scenes.town, out = new Uint8Array(this.w * this.h);
    const void_ = this.g.world.keys.indexOf('ol');
    for (let j = 0; j < this.h; j++)
      for (let i = 0; i < this.w; i++) {
        const sx = x + i, sy = y + j;
        out[j * this.w + i] = sx >= 0 && sy >= 0 && sx < t.w && sy < t.h ? t.idx[sy * t.w + sx] : void_;
      }
    return out;
  }

  /** Encode the real frame here (clamped into the map) and start dreaming from it. */
  ground() {
    const t = this.g.world.scenes.town;
    if (!this.inside()) {
      this.fx = Math.max(0, Math.min(t.w - this.w, this.fx));
      this.fy = Math.max(0, Math.min(t.h - this.h, this.fy));
    }
    this.off = { x: 0, y: 0 };
    const real = this.realCrop(this.fx, this.fy);
    const ids = new Uint8Array(real.length);
    for (let i = 0; i < real.length; i++) ids[i] = Math.max(0, this.pal2cls[real[i]]);
    this.pending = true;
    this.steps = 0;
    this.worker.postMessage({ type: 'encode', ids, h: this.h, w: this.w, id: ++this.reqId, at: [this.fx, this.fy] });
    this.reqAt.set(this.reqId, [this.fx, this.fy]);
  }
  reqAt = new Map<number, [number, number]>();

  onFrame(m: any) {
    if (m.type === 'error') { console.error(m.message); return; }
    if (m.type !== 'frame') return;
    const at = this.reqAt.get(m.id);
    this.reqAt.delete(m.id);
    if (m.id !== this.reqId || !at) return;    // stale (a wake-up superseded it)
    const cls: Uint8Array = m.cls;
    const pal = new Uint8Array(cls.length);
    for (let i = 0; i < cls.length; i++) pal[i] = this.cls2pal[cls[i]];
    this.dreamFrame = pal;
    [this.dx, this.dy] = at;
    this.conf = m.conf;
    this.ms = m.ms;
    this.pending = false;
    this.refresh();
  }

  refresh() {
    this.frame = this.reality ? this.realCrop(this.dx, this.dy) : this.dreamFrame || this.frame;
    this.g.r.update(this.tex, this.frame);
    const outside = !this.inside(this.fx, this.fy);
    const meter = this.hud.querySelector('.meter i') as HTMLElement;
    meter.style.width = `${Math.round((1 - this.conf) * 100)}%`;
    (this.hud.querySelector('[data-note]') as HTMLElement).textContent = this.reality
      ? 'Reality: the actual town, for comparison'
      : outside ? "Past the edge of the map: it's never seen this, so it's inventing it" : `${this.steps} steps since it last saw the real town`;
  }

  step(action: number) {
    const [ax, ay] = ACTIONS[action];
    this.fx += ax * this.cell;
    this.fy += ay * this.cell;
    this.pending = true;
    this.steps++;
    this.reqAt.set(++this.reqId, [this.fx, this.fy]);
    this.worker.postMessage({ type: 'step', action, id: this.reqId });
  }

  update(dt: number) {
    const inp = this.g.input;
    if (inp.take('esc') || inp.take('b')) return this.exit();
    inp.take('a'); inp.take('map'); inp.take('help');
    const v = inp.vec(), d = inp.dir();
    if (d) this.dir = d as any;
    const moving = Math.hypot(v.x, v.y) > 0.2;
    if (moving) {
      this.off.x = Math.max(-this.cell, Math.min(this.cell, this.off.x + v.x * SPEED * dt));
      this.off.y = Math.max(-this.cell, Math.min(this.cell, this.off.y + v.y * SPEED * dt));
      this.anim += dt * 6;
    } else this.anim = 0;
    if (!this.pending && (Math.abs(this.off.x) >= this.cell || Math.abs(this.off.y) >= this.cell)) {
      const ax = Math.round(this.off.x / this.cell), ay = Math.round(this.off.y / this.cell);
      const a = ACTIONS.findIndex(([x, y]) => x === Math.sign(ax) && y === Math.sign(ay));
      this.off.x -= Math.sign(ax) * this.cell;
      this.off.y -= Math.sign(ay) * this.cell;
      if (a > 0) this.step(a);
    }
  }

  render() {
    const g = this.g, r = g.r, S = this.scale;
    // the hero stands at the centre of the model's frame, plus the walk offset inside the current cell
    const px = this.fx + this.w / 2 + this.off.x, py = this.fy + this.h / 2 + 10 + this.off.y;
    const camX = Math.round((px - r.view.w / 2) * S) / S, camY = Math.round((py - 10 - r.view.h / 2) * S) / S;
    r.begin(camX, camY, [8, 9, 12]);
    r.draw(this.tex, this.dx, this.dy);
    const frame = this.anim ? Math.floor(this.anim) % 4 : 0;
    r.draw(g.spriteTex[`hero:${this.dir}:${frame}`], px - 8, py - 19);
    // CRT: scanlines over the frame, dark outside it
    const c = g.octx, W = g.overlay.clientWidth, H = g.overlay.clientHeight;
    c.clearRect(0, 0, W, H);
    const fx = (this.dx - camX) * S, fy = (this.dy - camY) * S, fw = this.w * S, fh = this.h * S;
    c.fillStyle = 'rgba(8,9,12,0.92)';
    c.fillRect(0, 0, W, Math.max(0, fy)); c.fillRect(0, fy + fh, W, H); c.fillRect(0, fy, Math.max(0, fx), fh); c.fillRect(fx + fw, fy, W, fh);
    c.fillStyle = 'rgba(0,0,0,0.16)';
    for (let y = Math.max(0, Math.floor(fy)); y < Math.min(H, fy + fh); y += 3) c.fillRect(Math.max(0, fx), y, Math.min(W, fw), 1);
    if (!this.reality && this.conf < 0.9) {
      c.fillStyle = `rgba(255,95,162,${((0.9 - this.conf) * 0.25).toFixed(3)})`;
      c.fillRect(fx, fy, fw, fh);
    }
  }

  resize() {
    const W = this.g.root.clientWidth || innerWidth, H = this.g.root.clientHeight || innerHeight;
    // fill the screen with the inner 144 x 96 of the frame (the 8 px margin hides the edge while it walks)
    this.scale = Math.max(1, Math.min(W / (this.w - 16), H / (this.h - 16)));
    this.g.r.resize(W, H, this.scale);
  }

  buildHud() {
    const el = document.createElement('div');
    el.className = 'dream-hud';
    const ev = this.man.eval || {};
    const pct = (k: string) => (ev[k] != null ? `${Math.round(ev[k] * 100)}%` : '?');
    el.innerHTML = `<b>DREAM</b>
      <span title="How unsure the model is about this frame">unsure</span><span class="meter"><i></i></span>
      <button type="button" data-wake class="solid">Wake up</button>
      <button type="button" data-real>Reality</button>
      <button type="button" data-exit>Exit (B)</button>
      <span data-note style="flex-basis:100%;text-align:center;font-weight:400"></span>
      ${this.man.train?.minutes && ev['16'] != null ? `<span style="flex-basis:100%;text-align:center;font-weight:400;opacity:.75">${esc(`${(this.man.params / 1000).toFixed(0)}k params · trained ${this.man.train.minutes} min on a ${this.man.train.device === 'cuda' ? 'GPU' : 'laptop-class CPU'} · pixels right: ${pct('1')} after 1 step, ${pct('16')} after 16`)}</span>` : ''}`;
    el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.wake !== undefined) this.ground();
      if (b.dataset.real !== undefined) { this.reality = !this.reality; b.classList.toggle('solid', this.reality); this.refresh(); }
      if (b.dataset.exit !== undefined) this.exit();
    });
    this.g.root.appendChild(el);
    this.hud = el;
  }

  exit() {
    this.worker.terminate();
    this.hud.remove();
    this.g.root.classList.remove('dreaming');
    this.g.octx.clearRect(0, 0, this.g.overlay.width, this.g.overlay.height);
    this.g.r.gl.deleteTexture(this.tex.tex);
    this.onExit();
  }
}

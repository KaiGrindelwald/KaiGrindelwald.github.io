// Cold open: terminal → "ARE YOU A HUMAN?" → steer the Y to spell YES I AM → dither wipe into the town.
// "I'M A RECRUITER ▸" is visible from the first frame and skips straight to the plain view.

type Opts = { onDone: () => void; onRecruiter: () => void; snakeOnly?: boolean };

const TARGET = 'YESIAM';
const GW = 30, GH = 20;

export function runColdOpen(root: HTMLElement, opts: Opts) {
  root.hidden = false;
  root.innerHTML = `
    <div class="cold-inner">
      <button class="recruiter" type="button">I'M A RECRUITER ▸</button>
      <div class="term" aria-live="polite">
        <div class="dim">agyeya@clockgate:~$</div>
        <div class="line">&gt; <span class="typed"></span><span class="cursor">█</span></div>
        <div class="hint">hold → to keep typing</div>
      </div>
      <div class="snake" hidden>
        <div class="progress" aria-live="polite"></div>
        <canvas width="600" height="400" aria-label="Snake: steer the Y with the arrow keys to eat the letters E, S, I, A, M in order"></canvas>
        <div class="hint">arrows / swipe to steer · walls bounce</div>
      </div>
    </div>`;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const term = root.querySelector('.term') as HTMLElement;
  const typed = root.querySelector('.typed') as HTMLElement;
  const hint = term.querySelector('.hint') as HTMLElement;
  const snakeEl = root.querySelector('.snake') as HTMLElement;
  const progress = root.querySelector('.progress') as HTMLElement;
  const canvas = root.querySelector('canvas') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  let phase: 'type' | 'ask' | 'snake' | 'done' = opts.snakeOnly ? 'snake' : 'type';
  let disposed = false;
  const listeners: [EventTarget, string, any][] = [];
  const on = (t: EventTarget, ev: string, fn: any, o?: any) => {
    t.addEventListener(ev, fn, o);
    listeners.push([t, ev, fn]);
  };
  const cleanup = () => {
    disposed = true;
    listeners.forEach(([t, ev, fn]) => t.removeEventListener(ev, fn));
  };
  root.querySelector('.recruiter')!.addEventListener('click', () => {
    cleanup();
    root.hidden = true;
    opts.onRecruiter();
  });

  // ---- phase 1: HELLO WORLD, one key per press of → (or any tap on touch)
  const HELLO = 'HELLO WORLD';
  let n = 0;
  const typeOne = () => {
    if (phase !== 'type') return;
    n++;
    typed.textContent = HELLO.slice(0, n);
    if (n >= HELLO.length) ask();
  };
  on(window, 'keydown', (e: KeyboardEvent) => {
    if (phase === 'type' && (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ' || e.key.length === 1)) {
      e.preventDefault();
      typeOne();
    }
  });
  on(term, 'pointerdown', () => typeOne());

  // ---- phase 2: the question types itself
  function ask() {
    phase = 'ask';
    hint.textContent = '';
    const q = document.createElement('div');
    q.className = 'ask';
    term.appendChild(q);
    const text = 'ARE YOU A HUMAN?';
    let i = 0;
    const step = () => {
      if (disposed) return;
      i++;
      q.textContent = text.slice(0, i);
      if (i < text.length) setTimeout(step, reduce ? 0 : 70);
      else {
        q.classList.add('split');
        setTimeout(() => {
          hint.textContent = 'prove it: steer the Y';
          setTimeout(startSnake, reduce ? 300 : 1100);
        }, 400);
      }
    };
    setTimeout(step, 500);
  }

  // ---- phase 3: snake
  type P = [number, number];
  let body: P[] = [];
  let dir: P = [1, 0];
  let next: P = [1, 0];
  let eaten = 1;
  let food: P = [0, 0];
  let last = 0;
  function place() {
    let p: P;
    do p = [2 + Math.floor(Math.random() * (GW - 4)), 2 + Math.floor(Math.random() * (GH - 4))];
    while (body.some((b) => b[0] === p[0] && b[1] === p[1]) || Math.abs(p[0] - body[0][0]) + Math.abs(p[1] - body[0][1]) < 6);
    food = p;
  }
  function startSnake() {
    phase = 'snake';
    term.hidden = true;
    snakeEl.hidden = false;
    body = [[8, 10]];
    dir = next = [1, 0];
    eaten = 1;
    place();
    drawProgress();
    requestAnimationFrame(loop);
  }
  function drawProgress() {
    const shown = TARGET.slice(0, eaten).split('');
    const parts = ['Y', 'E', 'S', ' ', 'I', ' ', 'A', 'M'];
    let k = 0;
    progress.textContent = parts.map((c) => (c === ' ' ? ' ' : k < shown.length ? shown[k++] : (k++, '_'))).join(' ');
  }
  const setDir = (d: P) => {
    if (d[0] === -dir[0] && d[1] === -dir[1] && body.length > 1) return;
    next = d;
  };
  on(window, 'keydown', (e: KeyboardEvent) => {
    if (phase !== 'snake') return;
    const m: Record<string, P> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
    const d = m[e.key];
    if (d) {
      e.preventDefault();
      setDir(d);
    }
  });
  let sx = 0, sy = 0;
  on(canvas, 'pointerdown', (e: PointerEvent) => {
    sx = e.clientX;
    sy = e.clientY;
  });
  on(canvas, 'pointerup', (e: PointerEvent) => {
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      // tap: steer toward the tapped side relative to the head
      const r = canvas.getBoundingClientRect();
      const hx = r.left + ((body[0][0] + 0.5) / GW) * r.width, hy = r.top + ((body[0][1] + 0.5) / GH) * r.height;
      const tx = e.clientX - hx, ty = e.clientY - hy;
      setDir(Math.abs(tx) > Math.abs(ty) ? [Math.sign(tx), 0] : [0, Math.sign(ty)]);
    } else setDir(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
  });

  function loop(t: number) {
    if (disposed || phase !== 'snake') return;
    if (t - last > 115) {
      last = t;
      dir = next;
      let hx = body[0][0] + dir[0], hy = body[0][1] + dir[1];
      if (hx < 0 || hx >= GW) { dir = [-dir[0], 0]; next = dir; hx = body[0][0] + dir[0]; }
      if (hy < 0 || hy >= GH) { dir = [0, -dir[1]]; next = dir; hy = body[0][1] + dir[1]; }
      body.unshift([hx, hy]);
      if (hx === food[0] && hy === food[1]) {
        eaten++;
        drawProgress();
        if (eaten >= TARGET.length) return finish();
        place();
      } else body.pop();
    }
    draw();
    requestAnimationFrame(loop);
  }
  function draw() {
    const cw = canvas.width / GW, ch = canvas.height / GH;
    ctx.fillStyle = '#1b1f2a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#232838';
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) if ((x + y) % 2 === 0) ctx.fillRect(x * cw, y * ch, cw, ch);
    ctx.font = `${Math.floor(ch * 0.9)}px "Silkscreen", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    body.forEach((b, i) => {
      ctx.fillStyle = i === 0 ? '#f4ecc2' : '#e8a33d';
      ctx.fillRect(b[0] * cw + 1, b[1] * ch + 1, cw - 2, ch - 2);
      ctx.fillStyle = '#1b1f2a';
      ctx.fillText(TARGET[i] || '', b[0] * cw + cw / 2, b[1] * ch + ch / 2 + 1);
    });
    ctx.fillStyle = '#a7c584';
    ctx.fillText(TARGET[eaten], food[0] * cw + cw / 2, food[1] * ch + ch / 2 + 1);
  }
  function finish() {
    phase = 'done';
    draw();
    progress.textContent = 'Y E S   I   A M  ·  human verified';
    localStorage.setItem('kb_seen', '1');
    setTimeout(() => wipe(), reduce ? 200 : 900);
  }
  // ---- phase 4: Bayer dither wipe (the game is already rendering underneath)
  function wipe() {
    cleanup();
    const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
    const c = document.createElement('canvas');
    c.className = 'wipe';
    const W = (c.width = Math.ceil(innerWidth / 16)), H = (c.height = Math.ceil(innerHeight / 16));
    document.body.appendChild(c);
    root.hidden = true;
    opts.onDone();
    const x = c.getContext('2d')!;
    const t0 = performance.now();
    const dur = reduce ? 1 : 900;
    const frame = (t: number) => {
      const k = Math.min(1, (t - t0) / dur);
      x.clearRect(0, 0, W, H);
      x.fillStyle = '#1b1f2a';
      for (let yy = 0; yy < H; yy++)
        for (let xx = 0; xx < W; xx++) if (bayer[yy % 4][xx % 4] / 16 >= k * 1.25 - (xx / W) * 0.25) x.fillRect(xx, yy, 1, 1);
      if (k < 1) requestAnimationFrame(frame);
      else c.remove();
    };
    requestAnimationFrame(frame);
  }

  if (opts.snakeOnly) startSnake();
  return cleanup;
}

// Keyboard + touch input. A = Z / Space / Enter, B = X / Backspace.

export type Btn = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'map' | 'help' | 'esc';

const KEYMAP: Record<string, Btn> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', Space: 'a', Enter: 'a', KeyX: 'b', Backspace: 'b', KeyM: 'map', Slash: 'help', Escape: 'esc',
};

export class Input {
  held = new Set<Btn>();
  pressed = new Set<Btn>();
  order: Btn[] = []; // most recent direction wins
  enabled = true;

  constructor() {
    window.addEventListener('keydown', (e) => {
      const b = KEYMAP[e.code];
      if (!b || !this.enabled) return;
      if (e.target instanceof HTMLElement && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      e.preventDefault();
      if (!this.held.has(b)) this.pressed.add(b);
      this.down(b);
    });
    window.addEventListener('keyup', (e) => {
      const b = KEYMAP[e.code];
      if (b) this.up(b);
    });
    window.addEventListener('blur', () => {
      this.held.clear();
      this.order = [];
    });
  }

  down(b: Btn) {
    this.held.add(b);
    if (['up', 'down', 'left', 'right'].includes(b)) this.order = [...this.order.filter((x) => x !== b), b];
  }
  up(b: Btn) {
    this.held.delete(b);
    this.order = this.order.filter((x) => x !== b);
  }
  tap(b: Btn) {
    this.pressed.add(b);
  }
  dir(): Btn | null {
    return this.order.length ? this.order[this.order.length - 1] : null;
  }
  take(b: Btn) {
    const had = this.pressed.has(b);
    this.pressed.delete(b);
    return had;
  }
  endFrame() {
    this.pressed.clear();
  }

  // On-screen d-pad + A/B for touch devices.
  mountTouch(root: HTMLElement) {
    const pad = document.createElement('div');
    pad.className = 'touch';
    pad.innerHTML = `
      <div class="dpad">
        <button data-b="up" aria-label="Up">▲</button>
        <button data-b="left" aria-label="Left">◀</button>
        <button data-b="right" aria-label="Right">▶</button>
        <button data-b="down" aria-label="Down">▼</button>
      </div>
      <div class="ab">
        <button data-b="b" aria-label="B (back)">B</button>
        <button data-b="a" aria-label="A (interact)">A</button>
      </div>`;
    root.appendChild(pad);
    pad.querySelectorAll<HTMLButtonElement>('button').forEach((el) => {
      const b = el.dataset.b as Btn;
      const on = (e: Event) => {
        e.preventDefault();
        this.pressed.add(b);
        this.down(b);
        el.classList.add('on');
      };
      const off = (e: Event) => {
        e.preventDefault();
        this.up(b);
        el.classList.remove('on');
      };
      el.addEventListener('pointerdown', on);
      el.addEventListener('pointerup', off);
      el.addEventListener('pointercancel', off);
      el.addEventListener('pointerleave', off);
    });
  }
}

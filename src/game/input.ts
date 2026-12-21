// Keyboard + touch input. A = Z / Space / Enter, B = X / Backspace.

export type Btn = 'up' | 'down' | 'left' | 'right' | 'a' | 'b' | 'map' | 'help' | 'esc' | 'debug';

const KEYMAP: Record<string, Btn> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyZ: 'a', Space: 'a', Enter: 'a', KeyX: 'b', Backspace: 'b', KeyM: 'map', Slash: 'help', Escape: 'esc', Backquote: 'debug',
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
      // let open sheets (map, guide, panels) and form fields handle their own keys
      if (e.target instanceof HTMLElement && e.target.closest('.modal, input, textarea, select')) return;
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
      this.analog = null;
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
  /** Analog stick from touch (set by the joystick), in [-1, 1] per axis; null when not touching. */
  analog: { x: number; y: number } | null = null;

  /** Facing direction: the most recently pressed direction that is still held. */
  dir(): Btn | null {
    if (this.analog) {
      const { x, y } = this.analog;
      if (Math.hypot(x, y) < 0.25) return null;
      return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : y < 0 ? 'up' : 'down';
    }
    return this.order.length ? this.order[this.order.length - 1] : null;
  }

  /** Movement vector, length <= 1. With opposite keys held, the more recent one wins. */
  vec(): { x: number; y: number } {
    if (this.analog) {
      const { x, y } = this.analog;
      const m = Math.hypot(x, y);
      if (m < 0.25) return { x: 0, y: 0 };
      return m > 1 ? { x: x / m, y: y / m } : { x, y };
    }
    const last = (a: Btn, b: Btn) => {
      const ia = this.order.lastIndexOf(a), ib = this.order.lastIndexOf(b);
      return ia < 0 && ib < 0 ? 0 : ia > ib ? -1 : 1;
    };
    let x = last('left', 'right'), y = last('up', 'down');
    if (x && y) { x *= Math.SQRT1_2; y *= Math.SQRT1_2; }
    return { x, y };
  }
  take(b: Btn) {
    const had = this.pressed.has(b);
    this.pressed.delete(b);
    return had;
  }
  endFrame() {
    this.pressed.clear();
  }
}

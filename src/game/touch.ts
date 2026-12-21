// Touch controls: a floating joystick (touch anywhere on the left half, drag to walk) plus A/B.
// Shown on any device with a touchscreen, including an iPad with a keyboard: the first key press
// hides them, the next touch brings them back.
import { Input } from './input';

const R = 44; // joystick radius in CSS px

export function mountTouch(root: HTMLElement, input: Input) {
  const el = document.createElement('div');
  el.className = 'touch';
  el.innerHTML = `
    <div class="stick-zone" aria-hidden="true"><div class="stick"><div class="knob"></div></div></div>
    <div class="ab">
      <button type="button" data-b="b" aria-label="B: back">B</button>
      <button type="button" data-b="a" aria-label="A: talk, read, open">A</button>
    </div>`;
  root.appendChild(el);
  const zone = el.querySelector('.stick-zone') as HTMLElement;
  const stick = el.querySelector('.stick') as HTMLElement;
  const knob = el.querySelector('.knob') as HTMLElement;
  let id: number | null = null, ox = 0, oy = 0;

  const rest = () => {
    // resting position: bottom-left, so first-time visitors see where the stick lives
    stick.style.left = '';
    stick.style.top = '';
    stick.classList.remove('live');
    knob.style.transform = '';
  };
  zone.addEventListener('pointerdown', (e) => {
    if (id !== null) return;
    id = e.pointerId;
    zone.setPointerCapture(id);
    const r = zone.getBoundingClientRect();
    ox = e.clientX; oy = e.clientY;
    stick.style.left = `${e.clientX - r.left - R}px`;
    stick.style.top = `${e.clientY - r.top - R}px`;
    stick.classList.add('live');
    input.analog = { x: 0, y: 0 };
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== id) return;
    let dx = e.clientX - ox, dy = e.clientY - oy;
    const m = Math.hypot(dx, dy);
    if (m > R) { dx *= R / m; dy *= R / m; }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.analog = { x: dx / R, y: dy / R };
  });
  const end = (e: PointerEvent) => {
    if (e.pointerId !== id) return;
    id = null;
    input.analog = null;
    rest();
  };
  zone.addEventListener('pointerup', end);
  zone.addEventListener('pointercancel', end);

  el.querySelectorAll<HTMLButtonElement>('.ab button').forEach((b) => {
    const btn = b.dataset.b as 'a' | 'b';
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.tap(btn);
      b.classList.add('on');
    });
    const off = () => b.classList.remove('on');
    b.addEventListener('pointerup', off);
    b.addEventListener('pointercancel', off);
    b.addEventListener('pointerleave', off);
  });

  const show = (on: boolean) => {
    el.hidden = !on;
    root.classList.toggle('touching', on);
  };
  show(matchMedia('(any-pointer: coarse)').matches);
  window.addEventListener('touchstart', () => show(true), { passive: true });
  window.addEventListener('keydown', (e) => {
    if (!e.repeat && !el.hidden && /^(Arrow|Key[WASDZXM]|Space|Enter)/.test(e.code)) show(false);
  });
  return { isTouch: () => !el.hidden };
}

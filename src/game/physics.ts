// Movement and collision against a 1 px solid mask.
// A summed-area table makes "is this rectangle free?" O(1) regardless of hitbox size.

export type Mask = { w: number; h: number; sat: Uint32Array };
export type Box = { w: number; h: number }; // hitbox at the feet: x centred, bottom edge at y
export type Body = { x: number; y: number };

export function buildMask(solid: Uint8Array, w: number, h: number): Mask {
  const W = w + 1;
  const sat = new Uint32Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += solid[y * w + x];
      sat[(y + 1) * W + x + 1] = sat[y * W + x + 1] + row;
    }
  }
  return { w, h, sat };
}

/** Number of solid pixels in [x0,x1) x [y0,y1), with the outside of the scene counted as solid. */
export function solidCount(m: Mask, x0: number, y0: number, x1: number, y1: number): number {
  x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
  if (x0 < 0 || y0 < 0 || x1 > m.w || y1 > m.h) return 1;
  if (x1 <= x0 || y1 <= y0) return 0;
  const W = m.w + 1, s = m.sat;
  return s[y1 * W + x1] - s[y0 * W + x1] - s[y1 * W + x0] + s[y0 * W + x0];
}

export type FreeFn = (x0: number, y0: number, x1: number, y1: number) => boolean;

export function maskFree(m: Mask): FreeFn {
  return (x0, y0, x1, y1) => solidCount(m, x0, y0, x1, y1) === 0;
}

export function bodyFree(free: FreeFn, b: Body, box: Box, x = b.x, y = b.y) {
  return free(x - box.w / 2, y - box.h, x + box.w / 2, y);
}

const STEP = 0.5;   // max px per sub-step, so fast frames can't tunnel through 1 px walls
const NUDGE = 5;    // corner slide reach in px: brushing a corner by up to this much slides you round it

/**
 * Move a body by (dx, dy), axis by axis in small sub-steps.
 * When one axis is blocked and only that axis is being pushed, try sliding sideways round the corner.
 * Returns how far it actually moved.
 */
export function move(b: Body, box: Box, dx: number, dy: number, free: FreeFn): { mx: number; my: number } {
  const x0 = b.x, y0 = b.y;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / STEP));
  const sx = dx / n, sy = dy / n;
  for (let i = 0; i < n; i++) {
    if (sx) stepAxis(b, box, sx, 0, free, sy === 0);
    if (sy) stepAxis(b, box, 0, sy, free, sx === 0);
  }
  return { mx: b.x - x0, my: b.y - y0 };
}

function stepAxis(b: Body, box: Box, sx: number, sy: number, free: FreeFn, canSlide: boolean) {
  if (bodyFree(free, b, box, b.x + sx, b.y + sy)) {
    b.x += sx; b.y += sy;
    return;
  }
  if (!canSlide) return;
  const mag = Math.abs(sx || sy);
  // blocked: look for the nearest opening within NUDGE px on the perpendicular axis
  for (let k = 1; k <= NUDGE; k++) {
    for (const sgn of [-1, 1]) {
      const ox = sy ? sgn * k : 0, oy = sx ? sgn * k : 0;
      if (bodyFree(free, b, box, b.x + ox + sx, b.y + oy + sy)) {
        // shift toward the opening at the same speed; only move if the shift itself is clear
        const px = ox ? Math.sign(ox) * mag : 0, py = oy ? Math.sign(oy) * mag : 0;
        if (bodyFree(free, b, box, b.x + px, b.y + py)) { b.x += px; b.y += py; }
        return;
      }
    }
  }
}

/** Nearest free spot to (x, y) by spiral search; used after a panel door or a bad spawn. */
export function nearestFree(b: Body, box: Box, free: FreeFn, maxR = 24): boolean {
  if (bodyFree(free, b, box)) return true;
  for (let r = 1; r <= maxR; r++)
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (bodyFree(free, b, box, b.x + dx, b.y + dy)) { b.x += dx; b.y += dy; return true; }
      }
  return false;
}

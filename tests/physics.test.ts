import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { buildMask, maskFree, move, solidCount, bodyFree, nearestFree } from '../src/game/physics';

const HB = { w: 10, h: 5 };

function grid(w: number, h: number, solids: [number, number, number, number][]) {
  const g = new Uint8Array(w * h);
  for (const [x0, y0, x1, y1] of solids) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) g[y * w + x] = 1;
  return g;
}

describe('summed-area mask', () => {
  it('matches brute force on random rects', () => {
    const w = 37, h = 23, g = new Uint8Array(w * h).map(() => (Math.random() < 0.3 ? 1 : 0));
    const m = buildMask(g, w, h);
    for (let t = 0; t < 500; t++) {
      const x0 = Math.floor(Math.random() * w), y0 = Math.floor(Math.random() * h);
      const x1 = x0 + Math.floor(Math.random() * (w - x0)) + 1, y1 = y0 + Math.floor(Math.random() * (h - y0)) + 1;
      let n = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) n += g[y * w + x];
      expect(solidCount(m, x0, y0, x1, y1)).toBe(n);
    }
  });
  it('treats outside the scene as solid', () => {
    const m = buildMask(new Uint8Array(100), 10, 10);
    expect(solidCount(m, -1, 0, 5, 5)).toBeGreaterThan(0);
    expect(solidCount(m, 0, 0, 10, 10)).toBe(0);
  });
});

describe('move', () => {
  it('cannot tunnel through a 1 px wall at a huge step', () => {
    const free = maskFree(buildMask(grid(100, 40, [[50, 0, 51, 40]]), 100, 40));
    const b = { x: 20, y: 20 };
    move(b, HB, 200, 0, free);
    expect(b.x + HB.w / 2).toBeLessThanOrEqual(50);
  });
  it('slides along a wall when moving diagonally into it', () => {
    const free = maskFree(buildMask(grid(100, 100, [[60, 0, 100, 100]]), 100, 100));
    const b = { x: 50, y: 50 };
    move(b, HB, 20, 20, free);
    expect(b.x + HB.w / 2).toBeLessThanOrEqual(60);
    expect(b.y).toBeGreaterThan(65);
  });
  it('slides round a corner it only brushes', () => {
    // wall block ending 3 px into the player's path: walking up should nudge right and continue
    const free = maskFree(buildMask(grid(100, 100, [[0, 30, 48, 40]]), 100, 100));
    const b = { x: 50, y: 60 }; // hitbox x 45..55 overlaps the wall's 45..48 edge
    for (let i = 0; i < 60; i++) move(b, HB, 0, -1, free);
    expect(b.y).toBeLessThan(30);
    expect(b.x - HB.w / 2).toBeGreaterThanOrEqual(48);
  });
  it('does not slide round a wall it hits head-on', () => {
    const free = maskFree(buildMask(grid(100, 100, [[20, 30, 80, 40]]), 100, 100));
    const b = { x: 50, y: 60 };
    for (let i = 0; i < 60; i++) move(b, HB, 0, -1, free);
    expect(b.y).toBeCloseTo(45, 5); // feet stop with the hitbox top on the wall's bottom edge
    expect(b.x).toBe(50);
  });
  it('nearestFree pulls a body out of a wall', () => {
    const free = maskFree(buildMask(grid(60, 60, [[20, 20, 40, 40]]), 60, 60));
    const b = { x: 30, y: 30 };
    expect(nearestFree(b, HB, free)).toBe(true);
    expect(bodyFree(free, b, HB)).toBe(true);
  });
});

// ---- the real generated world: every door and talk zone must be reachable from the spawn point
type Z = { id: string; kind: string; rect: [number, number, number, number] };
function decodeSolid(s: string, w: number, h: number) {
  const out = new Uint8Array(w * h);
  s.split('|').forEach((row, y) => {
    let x = 0, v = 0;
    for (const n of row.split(',').map(Number)) { if (v) out.fill(1, y * w + x, y * w + x + n); x += n; v ^= 1; }
  });
  return out;
}
const world = JSON.parse(readFileSync(new URL('../public/assets/world.json', import.meta.url), 'utf8'));

describe('generated world', () => {
  for (const [name, s] of Object.entries<any>(world.scenes)) {
    it(`${name}: spawn is free and every zone is reachable`, () => {
      const solid = decodeSolid(s.solid, s.w, s.h);
      const free = maskFree(buildMask(solid, s.w, s.h));
      const npcFree = (x0: number, y0: number, x1: number, y1: number) =>
        free(x0, y0, x1, y1) && !s.npcs.some((n: any) => x1 > n.x + 3 && x0 < n.x + 13 && y1 > n.y + 14 && y0 < n.y + 20);
      const ok = (x: number, y: number) => npcFree(x - HB.w / 2, y - HB.h, x + HB.w / 2, y);
      expect(ok(s.spawn.x, s.spawn.y)).toBe(true);
      // flood fill over integer foot positions
      const seen = new Uint8Array(s.w * s.h), q: number[] = [s.spawn.y * s.w + s.spawn.x];
      seen[q[0]] = 1;
      while (q.length) {
        const i = q.pop()!, x = i % s.w, y = (i / s.w) | 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, j = ny * s.w + nx;
          if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h || seen[j] || !ok(nx, ny)) continue;
          seen[j] = 1; q.push(j);
        }
      }
      const unreachable = (s.zones as Z[]).filter((z) => {
        // reachable if the hitbox (doors) or the interaction probe, 10 px ahead (talk zones), can overlap the zone
        const reach = z.kind === 'door' ? 0 : 10;
        const [a, b, c, d] = z.rect;
        for (let y = Math.max(0, b - reach); y < Math.min(s.h, d + HB.h + reach); y++)
          for (let x = Math.max(0, a - HB.w - reach); x < Math.min(s.w, c + HB.w + reach); x++) if (seen[y * s.w + x]) return false;
        return true;
      });
      expect(unreachable.map((z) => z.id)).toEqual([]);
    });
  }
});

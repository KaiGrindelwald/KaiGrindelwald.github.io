// The browser's hand-written world-model inference must match PyTorch (fixture from worldmodel/export.py).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { loadWeights, encode, step, decode, Manifest } from '../src/game/wm';

const man: Manifest = JSON.parse(readFileSync(new URL('../public/models/dream.json', import.meta.url), 'utf8'));
const bin = readFileSync(new URL('../public/models/dream.bin', import.meta.url));
const P = loadWeights(man, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength));
const ref = JSON.parse(readFileSync(new URL('./fixtures/wm_ref.json', import.meta.url), 'utf8'));

const maxDiff = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let m = 0;
  for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i]));
  return m;
};

describe('world model inference matches PyTorch', () => {
  const ids = Uint8Array.from(ref.ids);
  const z0 = encode(man, P, ids, ref.h, ref.w);
  it('encoder', () => {
    expect(z0.d.length).toBe(ref.z0.length);
    expect(maxDiff(z0.d, ref.z0)).toBeLessThan(2e-3);
  });
  it('dynamics + decoder', () => {
    let z = z0;
    for (const a of ref.actions) z = step(man, P, z, a);
    expect(maxDiff(z.d, ref.z)).toBeLessThan(5e-3);
    const { cls, conf } = decode(man, P, z);
    let same = 0;
    for (let i = 0; i < cls.length; i++) same += cls[i] === ref.cls[i] ? 1 : 0;
    expect(same / cls.length).toBeGreaterThan(0.999);
    expect(Math.abs(conf - ref.conf)).toBeLessThan(1e-3);
  });
});

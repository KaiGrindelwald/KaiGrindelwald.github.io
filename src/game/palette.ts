// Palette cycling + time of day. Every animation in the Animation board's "palette" rows lives here.

export type TimeOfDay = 'day' | 'golden' | 'night';

export function istTimeOfDay(now = new Date()): TimeOfDay {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const t = h + m / 60;
  if (t >= 7 && t < 16.5) return 'day';
  if (t >= 16.5 && t < 19) return 'golden';
  return 'night';
}

function rot(src: Record<string, string>, out: Record<string, string>, keys: string[], t: number) {
  for (let i = 0; i < keys.length; i++) out[keys[i]] = src[keys[(i + t) % keys.length]];
}

export function animatedPalette(P: Record<string, string>, tod: TimeOfDay, t: number): Record<string, string> {
  const o: Record<string, string> = { ...P };
  const night = tod === 'night';
  rot(P, o, ['sea0', 'sea1', 'sea2', 'sea3'], t >> 1);
  rot(P, o, ['sh0', 'sh1', 'sh2', 'sh3'], t >> 1);
  rot(P, o, ['fm0', 'fm1', 'fm2'], Math.floor(t / 3));
  rot(P, o, ['rp0', 'rp1', 'rp2'], Math.floor(t / 3));
  rot(P, o, ['fs0', 'fs1'], t);
  rot(P, o, ['mq0', 'mq1'], t >> 1);
  rot(P, o, ['nt0', 'nt1'], t >> 2);
  o.bk = t % 8 < 4 ? P.bk : P.ol;
  const glint = t % 9 < 2;
  o.spk = night ? P.sea1 : glint ? (tod === 'golden' ? '#fff0b0' : '#ffffff') : P.sea1;
  if (night) {
    o.lh = t % 6 < 3 ? '#fff6a0' : '#ffd36a';
    o.tv = ['#7fa8ff', '#a8c8ff', '#5f88e8', '#7fa8ff', '#c0d8ff'][(t * 7) % 5];
  }
  return o;
}

// Smooth palette transition (used when the IST clock crosses a boundary or the visitor switches).
export function lerpPalette(a: Record<string, string>, b: Record<string, string>, k: number) {
  const o: Record<string, string> = {};
  for (const key of Object.keys(b)) {
    const x = a[key] || b[key];
    const y = b[key];
    if (x.length > 7 || y.length > 7) {
      o[key] = y;
      continue;
    }
    const c = [1, 3, 5].map((i) => Math.round(parseInt(x.slice(i, i + 2), 16) * (1 - k) + parseInt(y.slice(i, i + 2), 16) * k));
    o[key] = '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  return o;
}

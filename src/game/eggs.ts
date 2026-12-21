// Beach easter eggs. Original stand-in sprites (gen_site.py PROPS) that you can redraw.
//  - Arcane: at night a blue hex crystal washes up near the pier. Take it and a pink-and-cyan tag
//    appears on the pier deck, and the guide notices.
//  - Control Resonant: a red rotary phone rings in the sand during golden hour. Answer it and the
//    town "shifts" for 20 s: red-and-black palette, floating objects, strange NPC lines, then a memo.
import type { TimeOfDay } from './palette';

export type Prop = {
  id: string;
  sprite: string;
  x: number;
  y: number;
  under?: boolean;                         // drawn under characters (decals)
  visible: () => boolean;
  frame?: () => number;
  talk?: [number, number, number, number]; // interaction rect in scene px
  verb?: string;
  act?: () => void;
};

const KEY = 'kb_secrets';
export const SECRETS = ['hex', 'phone'] as const;
export const secrets = new Set<string>(JSON.parse(localStorage.getItem(KEY) || '[]'));
export const markSecret = (id: string) => {
  secrets.add(id);
  localStorage.setItem(KEY, JSON.stringify([...secrets]));
};

export type EggHost = {
  tod: () => TimeOfDay;
  time: () => number;
  say: (lines: string[], then?: () => void) => void;
  dialogue: Record<string, string[]>;
  startShift: () => void;
  shifting: () => boolean;
};

export function townProps(h: EggHost): Prop[] {
  let answeredThisEvening = false;
  let lastTod = h.tod();
  const ringing = () => {
    const t = h.tod();
    if (t !== lastTod) { if (t !== 'golden') answeredThisEvening = false; lastTod = t; }
    return t === 'golden' && !answeredThisEvening && !h.shifting();
  };
  return [
    {
      id: 'tag', sprite: 'tag', x: 213, y: 306, under: true,
      visible: () => secrets.has('hex'),
    },
    {
      id: 'hex', sprite: 'hexcrystal', x: 192, y: 336,
      visible: () => h.tod() === 'night' && !secrets.has('hex'),
      frame: () => (Math.floor(h.time() * 2) % 2),
      talk: [188, 330, 208, 350], verb: 'Pick up',
      act: () => h.say(h.dialogue.crystal, () => markSecret('hex')),
    },
    {
      id: 'phone', sprite: 'phone', x: 380, y: 316,
      visible: () => true,
      frame: () => (ringing() && Math.floor(h.time() * 8) % 4 < 2 ? 1 : 0),
      talk: [376, 310, 398, 332], verb: 'Answer',
      act: () => {
        if (!ringing()) return h.say(h.dialogue.phone_quiet);
        answeredThisEvening = true;
        h.say(h.dialogue.phone, () => { markSecret('phone'); h.startShift(); });
      },
    },
  ];
}

/** Recolour a palette into the shift's red/black ramp by luminance. */
export function shiftPalette(p: Record<string, string>, k: number): Record<string, string> {
  const o: Record<string, string> = {};
  for (const [key, hex] of Object.entries(p)) {
    if (hex.length > 7) { o[key] = hex; continue; }
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    const t = [Math.min(255, 20 + 250 * l), 8 + 30 * l * l, 14 + 34 * l * l];
    const mix = [r, g, b].map((v, i) => Math.round(v * (1 - k) + t[i] * k));
    o[key] = '#' + mix.map((v) => v.toString(16).padStart(2, '0')).join('');
  }
  return o;
}

export const SHIFT_SECONDS = 20;

export const SHIFT_MEMO = `<div class="detail memo"><div class="d-head"><h2>Internal memo</h2><span class="stack">Clock Gate Bay · Shift report</span></div>
  <p class="tag">At approximately the hour the phone rang, Clock Gate Bay experienced a localised shift. Observed: a rubber duck and a floppy disk in sustained flight; one guide insisting the gate had moved; one child unbothered.</p>
  <p class="tag">The shift has resolved. Visitors are advised not to answer the beach phone unless they intend to.</p>
  <p class="role">A nod to Remedy's Control and the upcoming Control Resonant.</p></div>`;

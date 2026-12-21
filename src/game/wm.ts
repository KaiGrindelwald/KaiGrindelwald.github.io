// Hand-written inference for the Lab's world model (worldmodel/model.py), so the exhibit costs ~1 MB
// of weights instead of a 15 MB general-purpose runtime. Plain Float32Array loops, run in a Web Worker.
// Layouts follow PyTorch exactly (CHW tensors, OIHW conv weights, pixel_(un)shuffle channel order);
// tests/wm.test.ts checks this file against PyTorch's own outputs.

export type Tensor = { c: number; h: number; w: number; d: Float32Array };
export type Manifest = {
  k: number; emb: number; c: number; dec_emb: number; cell: number; n_actions: number;
  tensors: Record<string, { shape: number[]; offset: number }>;
  pal_idx: number[]; keys: string[]; params: number; bytes: number;
  frame: { w: number; h: number };
  train: any; eval: any;
};
export type Weights = Record<string, Float32Array>;

export function loadWeights(m: Manifest, buf: ArrayBuffer): Weights {
  const out: Weights = {};
  for (const [name, t] of Object.entries(m.tensors)) {
    const n = t.shape.reduce((a, b) => a * b, 1);
    out[name] = new Float32Array(buf, t.offset, n);
  }
  return out;
}

const tensor = (c: number, h: number, w: number): Tensor => ({ c, h, w, d: new Float32Array(c * h * w) });

// erf-based GELU (PyTorch's default), Abramowitz-Stegun 7.1.26 erf: |error| < 1.5e-7
function gelu(x: number) {
  const z = Math.abs(x) * Math.SQRT1_2;
  const t = 1 / (1 + 0.3275911 * z);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * x * (1 + (x >= 0 ? y : -y));
}
function geluT(x: Tensor): Tensor {
  const o = tensor(x.c, x.h, x.w);
  for (let i = 0; i < x.d.length; i++) o.d[i] = gelu(x.d[i]);
  return o;
}

/** 1x1 or 3x3 (zero-padded, stride 1) convolution. */
export function conv(x: Tensor, W: Float32Array, b: Float32Array, cout: number, k: number): Tensor {
  const { c: cin, h, w } = x, hw = h * w, o = tensor(cout, h, w), X = x.d, O = o.d;
  for (let co = 0; co < cout; co++) O.fill(b[co], co * hw, (co + 1) * hw);
  if (k === 1) {
    for (let co = 0; co < cout; co++) {
      const ob = co * hw;
      for (let ci = 0; ci < cin; ci++) {
        const wv = W[co * cin + ci], ib = ci * hw;
        if (wv === 0) continue;
        for (let i = 0; i < hw; i++) O[ob + i] += wv * X[ib + i];
      }
    }
    return o;
  }
  // 3x3: for each tap, add a shifted, weighted copy of each input plane
  for (let co = 0; co < cout; co++) {
    const ob = co * hw;
    for (let ci = 0; ci < cin; ci++) {
      const ib = ci * hw, wb = (co * cin + ci) * 9;
      for (let ky = 0; ky < 3; ky++) {
        const dy = ky - 1, y0 = Math.max(0, -dy), y1 = Math.min(h, h - dy);
        for (let kx = 0; kx < 3; kx++) {
          const wv = W[wb + ky * 3 + kx];
          if (wv === 0) continue;
          const dx = kx - 1, x0 = Math.max(0, -dx), x1 = Math.min(w, w - dx);
          for (let y = y0; y < y1; y++) {
            const orow = ob + y * w, irow = ib + (y + dy) * w + dx;
            for (let xx = x0; xx < x1; xx++) O[orow + xx] += wv * X[irow + xx];
          }
        }
      }
    }
  }
  return o;
}

function add(a: Tensor, b: Tensor): Tensor {
  const o = tensor(a.c, a.h, a.w);
  for (let i = 0; i < a.d.length; i++) o.d[i] = a.d[i] + b.d[i];
  return o;
}

function res(x: Tensor, P: Weights, name: string): Tensor {
  const c = x.c;
  const a = conv(geluT(x), P[`${name}.a.weight`], P[`${name}.a.bias`], c, 3);
  const b = conv(geluT(a), P[`${name}.b.weight`], P[`${name}.b.bias`], c, 3);
  return add(x, b);
}

/** torch.nn.functional.pixel_unshuffle for one image: (C, H, W) -> (C*r*r, H/r, W/r). */
export function pixelUnshuffle(x: Tensor, r: number): Tensor {
  const h = x.h / r, w = x.w / r, o = tensor(x.c * r * r, h, w);
  for (let c = 0; c < x.c; c++)
    for (let i = 0; i < r; i++)
      for (let j = 0; j < r; j++) {
        const oc = (c * r + i) * r + j;
        for (let y = 0; y < h; y++)
          for (let xx = 0; xx < w; xx++) o.d[(oc * h + y) * w + xx] = x.d[(c * x.h + y * r + i) * x.w + xx * r + j];
      }
  return o;
}

/** torch.nn.functional.pixel_shuffle for one image: (C*r*r, H, W) -> (C, H*r, W*r). */
export function pixelShuffle(x: Tensor, r: number): Tensor {
  const c = x.c / (r * r), H = x.h * r, W = x.w * r, o = tensor(c, H, W);
  for (let cc = 0; cc < c; cc++)
    for (let i = 0; i < r; i++)
      for (let j = 0; j < r; j++) {
        const ic = (cc * r + i) * r + j;
        for (let y = 0; y < x.h; y++)
          for (let xx = 0; xx < x.w; xx++) o.d[(cc * H + y * r + i) * W + xx * r + j] = x.d[(ic * x.h + y) * x.w + xx];
      }
  return o;
}

export function encode(m: Manifest, P: Weights, ids: Uint8Array, h: number, w: number): Tensor {
  const E = m.emb, e = tensor(E, h, w), emb = P['embed.weight'];
  for (let i = 0; i < h * w; i++) {
    const row = ids[i] * E;
    for (let k = 0; k < E; k++) e.d[k * h * w + i] = emb[row + k];
  }
  let z = conv(pixelUnshuffle(e, m.cell), P['enc_in.weight'], P['enc_in.bias'], m.c, 1);
  z = res(z, P, 'enc.0');
  return res(z, P, 'enc.1');
}

export function step(m: Manifest, P: Weights, z: Tensor, action: number): Tensor {
  const hw = z.h * z.w, x = tensor(z.c + m.n_actions, z.h, z.w);
  x.d.set(z.d, 0);
  x.d.fill(1, (z.c + action) * hw, (z.c + action + 1) * hw);
  let y = conv(x, P['dyn_in.weight'], P['dyn_in.bias'], m.c, 3);
  y = res(y, P, 'dyn.0');
  y = res(y, P, 'dyn.1');
  return add(z, y);
}

/** Decode to class ids (argmax) plus mean confidence (max softmax probability, sampled every 4th pixel). */
export function decode(m: Manifest, P: Weights, z: Tensor): { cls: Uint8Array; conf: number } {
  const d = res(z, P, 'dec.0');
  const f = geluT(pixelShuffle(conv(d, P['dec_out.weight'], P['dec_out.bias'], m.dec_emb * m.cell * m.cell, 1), m.cell));
  const hw = f.h * f.w, K = m.k, E = m.dec_emb, W = P['pix.weight'], B = P['pix.bias'];
  const cls = new Uint8Array(hw), logit = new Float32Array(K), feat = new Float32Array(E);
  let confSum = 0, confN = 0;
  for (let i = 0; i < hw; i++) {
    for (let e = 0; e < E; e++) feat[e] = f.d[e * hw + i];
    let best = 0, bv = -Infinity;
    for (let k = 0; k < K; k++) {
      let s = B[k];
      const wb = k * E;
      for (let e = 0; e < E; e++) s += W[wb + e] * feat[e];
      logit[k] = s;
      if (s > bv) { bv = s; best = k; }
    }
    cls[i] = best;
    if ((i & 3) === 0) {
      let sum = 0;
      for (let k = 0; k < K; k++) sum += Math.exp(logit[k] - bv);
      confSum += 1 / sum;
      confN++;
    }
  }
  return { cls, conf: confSum / confN };
}

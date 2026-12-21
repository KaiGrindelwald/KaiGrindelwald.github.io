// Runs the world model off the main thread. Messages:
//   {type:'init', manifestUrl, binUrl}          -> {type:'ready', manifest}
//   {type:'encode', ids, h, w, id}              -> {type:'frame', id, cls, conf}  (decode of the encoded frame)
//   {type:'step', action, id}                   -> {type:'frame', id, cls, conf, ms}
import { loadWeights, encode, step, decode, Manifest, Weights, Tensor } from './wm';

let man: Manifest, P: Weights, z: Tensor | null = null;

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data;
  try {
    if (msg.type === 'init') {
      const [mres, bres] = await Promise.all([fetch(msg.manifestUrl), fetch(msg.binUrl)]);
      if (!mres.ok || !bres.ok) throw new Error('model download failed');
      man = await mres.json();
      P = loadWeights(man, await bres.arrayBuffer());
      (self as any).postMessage({ type: 'ready', manifest: man });
    } else if (msg.type === 'encode') {
      const t = performance.now();
      z = encode(man, P, msg.ids, msg.h, msg.w);
      const { cls, conf } = decode(man, P, z);
      (self as any).postMessage({ type: 'frame', id: msg.id, cls, conf, ms: performance.now() - t }, [cls.buffer]);
    } else if (msg.type === 'step' && z) {
      const t = performance.now();
      z = step(man, P, z, msg.action);
      const { cls, conf } = decode(man, P, z);
      (self as any).postMessage({ type: 'frame', id: msg.id, cls, conf, ms: performance.now() - t }, [cls.buffer]);
    }
  } catch (err) {
    (self as any).postMessage({ type: 'error', message: String(err) });
  }
};

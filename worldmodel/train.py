"""Train the Clock Gate Bay world model on frames rendered from the town itself.

    python worldmodel/train.py --minutes 40            # CPU is fine; a Colab T4 is much faster
    python worldmodel/export.py                        # -> public/models/dream.onnx + dream.json

Data: every training sample is a random camera window inside the town plus a random walk of
T actions; each action moves the window one 8 px cell. Windows never leave the map, so walking
off the map in the browser is out of distribution on purpose: that is where the dream hallucinates.
"""
import argparse
import json
import os
import sys
import time

import numpy as np
import torch
import torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "..", "scripts"))
from model import ACTIONS, CELL, N_ACTIONS, WorldModel  # noqa: E402


def town_classes():
    """Town as an array of compact class ids, plus class -> palette-key table."""
    import gen_site as S
    img = S.town()[0]
    keys = sorted({k for row in img.p for k in row}, key=lambda k: S.IDX[k])
    cls = {k: i for i, k in enumerate(keys)}
    arr = np.array([[cls[k] for k in row] for row in img.p], dtype=np.int64)
    return arr, keys, [S.IDX[k] for k in keys]


def sample(arr, rng, b, h, w, t):
    """b windows of h x w, each followed by t random 8 px moves that stay inside the map."""
    H, W = arr.shape
    frames = np.empty((b, t + 1, h, w), np.int64)
    acts = np.zeros((b, t), np.int64)
    for i in range(b):
        x, y = rng.integers(0, W - w + 1), rng.integers(0, H - h + 1)
        frames[i, 0] = arr[y:y + h, x:x + w]
        for j in range(t):
            while True:
                a = rng.integers(0, N_ACTIONS) if rng.random() > 0.1 else 0
                nx, ny = x + ACTIONS[a][0] * CELL, y + ACTIONS[a][1] * CELL
                if 0 <= nx <= W - w and 0 <= ny <= H - h:
                    break
            x, y = nx, ny
            acts[i, j] = a
            frames[i, j + 1] = arr[y:y + h, x:x + w]
    return torch.from_numpy(frames), torch.from_numpy(acts)


def rollout_loss(m, frames, acts, n_pix=1536):
    """Cross-entropy on a random subset of pixels per frame: an unbiased estimate of the full-frame
    loss at a fraction of the cost (the full 119-way classifier at every pixel dominated a CPU step)."""
    b, t1, h, w = frames.shape
    flat = frames.flatten(2)

    def ce(z, j):
        idx = torch.randint(0, h * w, (b, n_pix), device=frames.device)
        logits = m.decode_at(z, idx)
        return F.cross_entropy(logits.reshape(-1, logits.shape[-1]), torch.gather(flat[:, j], 1, idx).reshape(-1))

    z = m.encode(frames[:, 0])
    loss = ce(z, 0)
    for j in range(t1 - 1):
        z = m.step(z, F.one_hot(acts[:, j], N_ACTIONS).float())
        loss = loss + ce(z, j + 1)
        # keep the dreamed latent close to what the encoder would see, so long rollouts stay on-manifold
        loss = loss + 0.1 * F.mse_loss(z, m.encode(frames[:, j + 1]).detach())
    return loss / t1


@torch.no_grad()
def evaluate(m, arr, steps=(0, 1, 4, 16), n=64, h=160, w=240, seed=123):
    """Pixel accuracy of the dream after k steps, at the browser's full 240x160 frame."""
    rng = np.random.default_rng(seed)
    frames, acts = sample(arr, rng, n, h, w, max(steps))
    dev = next(m.parameters()).device
    frames, acts = frames.to(dev), acts.to(dev)
    z = m.encode(frames[:, 0])
    out = {}
    for j in range(max(steps) + 1):
        if j:
            z = m.step(z, F.one_hot(acts[:, j - 1], N_ACTIONS).float())
        if j in steps:
            out[j] = (m.decode(z).argmax(1) == frames[:, j]).float().mean().item()
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--minutes", type=float, default=40)
    ap.add_argument("--batch", type=int, default=24)
    ap.add_argument("--crop", type=int, nargs=2, default=(96, 128))  # h, w (fully convolutional: runs at 160x240 later)
    ap.add_argument("--rollout", type=int, default=4)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--out", default=os.path.join(HERE, "ckpt.pt"))
    ap.add_argument("--resume", help="continue from a checkpoint (weights only; the schedule restarts)")
    args = ap.parse_args()
    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    arr, keys, pal_idx = town_classes()
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    m = WorldModel(len(keys)).to(dev)
    prev_minutes = 0.0
    if args.resume:
        ck = torch.load(args.resume, map_location=dev)
        m.load_state_dict(ck["model"])
        prev_minutes = ck.get("train", {}).get("minutes", 0.0)
        print(f"resumed from {args.resume} ({prev_minutes} min)", flush=True)
    print(f"classes {len(keys)}, params {sum(p.numel() for p in m.parameters()) / 1e3:.0f}k, threads {torch.get_num_threads()}", flush=True)
    opt = torch.optim.AdamW(m.parameters(), lr=args.lr, weight_decay=1e-4)
    t0, step, budget = time.time(), 0, args.minutes * 60
    log = []
    while time.time() - t0 < budget:
        frac = (time.time() - t0) / budget
        for g in opt.param_groups:          # warmup then cosine, by wall clock
            g["lr"] = args.lr * min(1.0, step / 200) * 0.5 * (1 + np.cos(np.pi * frac))
        frames, acts = sample(arr, rng, args.batch, *args.crop, args.rollout)
        frames, acts = frames.to(dev), acts.to(dev)
        loss = rollout_loss(m, frames, acts)
        opt.zero_grad()
        loss.backward()
        torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0)
        opt.step()
        step += 1
        if step % 50 == 0:
            print(f"step {step} {time.time() - t0:.0f}s loss {loss.item():.4f}", flush=True)
        if step % 500 == 0:
            m.eval(); acc = evaluate(m, arr); m.train()
            log.append({"step": step, "sec": round(time.time() - t0), "acc": acc})
            print("eval", acc, flush=True)
            torch.save({"model": {k: v.cpu() for k, v in m.state_dict().items()}, "keys": keys, "pal_idx": pal_idx, "step": step}, args.out)
    m.eval()
    acc = evaluate(m, arr)
    log.append({"step": step, "sec": round(time.time() - t0), "acc": acc})
    print("final eval", acc, flush=True)
    torch.save({"model": {k: v.cpu() for k, v in m.state_dict().items()}, "keys": keys, "pal_idx": pal_idx, "step": step,
                "train": {"minutes": round(prev_minutes + (time.time() - t0) / 60, 1), "steps": step, "batch": args.batch,
                          "crop": list(args.crop), "rollout": args.rollout, "device": "cpu" if not torch.cuda.is_available() else "cuda"},
                "eval": acc}, args.out)
    json.dump(log, open(os.path.join(HERE, "train_log.json"), "w"), indent=1)


if __name__ == "__main__":
    main()

"""Export the trained world model for the browser.

    python worldmodel/export.py [--ckpt worldmodel/ckpt.pt]

Writes public/models/dream.bin (float32 weights, little endian, 4-byte aligned) and
public/models/dream.json (manifest: tensor offsets, colour table, training and eval numbers), plus
tests/fixtures/wm_ref.json: a small PyTorch reference run that tests/wm.test.ts replays in TypeScript.
"""
import argparse
import json
import os
import sys

import numpy as np
import torch
import torch.nn.functional as F

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
sys.path.insert(0, HERE)
from model import CELL, N_ACTIONS, WorldModel  # noqa: E402
from train import town_classes  # noqa: E402

FRAME = {"w": 160, "h": 112}   # the dream's frame in the browser (20 x 14 latent cells)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", default=os.path.join(HERE, "ckpt.pt"))
    args = ap.parse_args()
    ck = torch.load(args.ckpt, map_location="cpu")
    keys, pal_idx = ck["keys"], ck["pal_idx"]
    m = WorldModel(len(keys))
    m.load_state_dict(ck["model"])
    m.eval()

    out_dir = os.path.join(ROOT, "public", "models")
    os.makedirs(out_dir, exist_ok=True)
    tensors, blobs, off = {}, [], 0
    for name, t in m.state_dict().items():
        a = t.detach().numpy().astype("<f4")
        tensors[name] = {"shape": list(a.shape), "offset": off}
        blobs.append(a.tobytes())
        off += a.nbytes
    with open(os.path.join(out_dir, "dream.bin"), "wb") as f:
        for b in blobs:
            f.write(b)
    manifest = {
        "k": len(keys), "emb": m.embed.embedding_dim, "c": m.enc_in.out_channels, "dec_emb": m.pix.in_channels,
        "cell": CELL, "n_actions": N_ACTIONS, "tensors": tensors, "keys": keys, "pal_idx": pal_idx,
        "frame": FRAME, "bytes": off, "params": sum(p.numel() for p in m.parameters()),
        "train": ck.get("train", {"steps": ck.get("step")}), "eval": ck.get("eval", {}),
    }
    json.dump(manifest, open(os.path.join(out_dir, "dream.json"), "w"))
    print(f"wrote {off / 1e6:.2f} MB of weights, {manifest['params']} params")

    # reference run for the TypeScript parity test: a real 32x48 crop, two steps
    arr = town_classes()[0]
    ids = torch.from_numpy(arr[200:232, 200:248].copy())[None]
    acts = [3, 5]
    with torch.no_grad():
        z0 = m.encode(ids)
        z = z0
        for a in acts:
            z = m.step(z, F.one_hot(torch.tensor([a]), N_ACTIONS).float())
        logits = m.decode(z)
        cls = logits.argmax(1)[0]
        conf = F.softmax(logits, 1).max(1).values[0].flatten()[::4].mean().item()
    ref = {"h": 32, "w": 48, "ids": ids[0].flatten().tolist(), "actions": acts,
           "z0": z0[0].flatten().tolist(), "z": z[0].flatten().tolist(), "cls": cls.flatten().tolist(), "conf": conf}
    os.makedirs(os.path.join(ROOT, "tests", "fixtures"), exist_ok=True)
    json.dump(ref, open(os.path.join(ROOT, "tests", "fixtures", "wm_ref.json"), "w"))
    print("eval", manifest["eval"])


if __name__ == "__main__":
    main()

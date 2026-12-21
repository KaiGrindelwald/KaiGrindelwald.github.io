# The Lab's world model

A small action-conditioned world model of Clock Gate Bay that runs in the visitor's browser.

- Frames are palette indices, not RGB. The model predicts one of 119 town colours per pixel, so its mistakes look like wrong colours, not blur, and the dream is drawn through the game's live palette (water still shimmers, time of day still applies).
- `model.py`: encoder (frame -> 8x8-cell latent grid), dynamics (latent + one of 9 moves -> next latent), decoder (latent -> per-pixel colour logits). 284k parameters, 1.14 MB as float32.
- `train.py`: samples random camera windows inside the town and random walks of 8 px moves, trains on multi-step rollouts (loss on decoded frames plus a latent-consistency term). Windows never leave the map, so walking off the map in the browser is out of distribution on purpose: that's where it hallucinates.
- `export.py`: writes `public/models/dream.bin` + `dream.json` and a PyTorch reference run (`tests/fixtures/wm_ref.json`).
- Browser: `src/game/wm.ts` is a hand-written inference engine (convs, GELU, pixel (un)shuffle) run in a Web Worker (`dream-worker.ts`), about 1 MB to download instead of a 15 MB general runtime. `tests/wm.test.ts` checks it against PyTorch's own outputs.

## Retrain

```bash
pip install torch numpy pillow
python worldmodel/train.py --minutes 40          # CPU works; continue with --resume worldmodel/ckpt.pt
python worldmodel/export.py
npm test                                         # parity test must still pass
```

On a Colab T4, open `worldmodel/train_colab.ipynb`: same scripts, bigger batches, many more steps. Bigger models (`WorldModel(k, c=64)`) are sharper but cost more per step in the browser; keep a phone in mind.

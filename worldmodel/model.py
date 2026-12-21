"""A small action-conditioned world model of Clock Gate Bay.

Frames are not RGB. Every frame is a grid of palette indices (the same indices the game's renderer
draws through its palette texture), so the model predicts one of K colours per pixel. Its mistakes
show up as wrong colours rather than blur, and the dream is drawn through the live palette, so
water still shimmers and time of day still applies.

    encoder   frame (H x W class ids) -> latent grid (H/8 x W/8 x C)
    dynamics  latent + action (one of 9: still or 8 directions, each = an 8 px camera step) -> next latent
    decoder   latent -> per-pixel logits over K colours

The dream runs entirely in latent space: encode once, then step the dynamics and decode each frame.
"""
import torch
import torch.nn as nn
import torch.nn.functional as F

CELL = 8          # latent cell = 8x8 pixels = one camera step
N_ACTIONS = 9     # 0 = still, then N, NE, E, SE, S, SW, W, NW
ACTIONS = [(0, 0), (0, -1), (1, -1), (1, 0), (1, 1), (0, 1), (-1, 1), (-1, 0), (-1, -1)]


class Res(nn.Module):
    def __init__(s, c):
        super().__init__()
        s.a = nn.Conv2d(c, c, 3, padding=1)
        s.b = nn.Conv2d(c, c, 3, padding=1)

    def forward(s, x):
        return x + s.b(F.gelu(s.a(F.gelu(x))))


class WorldModel(nn.Module):
    def __init__(s, k, emb=8, c=48, dec_emb=8):
        super().__init__()
        s.k = k
        s.embed = nn.Embedding(k, emb)
        s.enc_in = nn.Conv2d(emb * CELL * CELL, c, 1)
        s.enc = nn.Sequential(Res(c), Res(c))
        s.dyn_in = nn.Conv2d(c + N_ACTIONS, c, 3, padding=1)
        s.dyn = nn.Sequential(Res(c), Res(c))
        s.dec = nn.Sequential(Res(c))
        s.dec_out = nn.Conv2d(c, dec_emb * CELL * CELL, 1)
        s.pix = nn.Conv2d(dec_emb, k, 1)

    def encode(s, ids):                     # ids: (B, H, W) long
        e = s.embed(ids).permute(0, 3, 1, 2)            # B, emb, H, W
        e = F.pixel_unshuffle(e, CELL)                   # B, emb*64, H/8, W/8
        return s.enc(s.enc_in(e))

    def step(s, z, a_onehot):               # a_onehot: (B, 9)
        b, _, h, w = z.shape
        a = a_onehot[:, :, None, None].expand(b, N_ACTIONS, h, w)
        return z + s.dyn(s.dyn_in(torch.cat([z, a], 1)))

    def features(s, z):                     # -> per-pixel features (B, dec_emb, H, W)
        return F.gelu(F.pixel_shuffle(s.dec_out(s.dec(z)), CELL))

    def decode(s, z):                       # -> logits (B, K, H, W)
        return s.pix(s.features(z))

    def decode_at(s, z, idx):               # logits only at sampled flat pixel indices idx: (B, N) -> (B, N, K)
        f = s.features(z).flatten(2)                     # B, E, H*W
        f = torch.gather(f, 2, idx[:, None, :].expand(-1, f.shape[1], -1)).transpose(1, 2)
        return F.linear(f, s.pix.weight[:, :, 0, 0], s.pix.bias)

"""Leaf cards from photographed plant texture sets: the alpha mask split into its separate pieces (connected
components on a coarse grid), each piece cut out with its own bounding box."""
import numpy as np
from PIL import Image


def load_rgba(diff, alpha, size=None):
    c = Image.open(diff).convert('RGB')
    a = Image.open(alpha).convert('L')
    if size:
        c = c.resize(size, Image.LANCZOS)
        a = a.resize(size, Image.LANCZOS)
    rgba = np.dstack([np.asarray(c), np.asarray(a)]).astype(np.uint8)
    return rgba


def pieces(rgba, grid=160, thresh=40, min_cells=6):
    """bounding boxes (x0, y0, x1, y1) in pixels of the alpha's connected pieces, biggest first"""
    h, w = rgba.shape[:2]
    gh, gw = grid, grid
    # coarse occupancy: a cell is on if any pixel in it is over the threshold
    cy, cx = -(-h // gh), -(-w // gw)
    a = np.zeros((gh * cy, gw * cx), np.float32)
    a[:h, :w] = rgba[..., 3]
    m = (a.reshape(gh, cy, gw, cx).max(axis=(1, 3)) > thresh)
    lab = np.zeros(m.shape, np.int32)
    n = 0
    boxes = []
    for y in range(gh):
        for x in range(gw):
            if not m[y, x] or lab[y, x]:
                continue
            n += 1
            st = [(y, x)]
            lab[y, x] = n
            ys, xs = [], []
            while st:
                py, px = st.pop()
                ys.append(py); xs.append(px)
                for qy in (py - 1, py, py + 1):
                    for qx in (px - 1, px, px + 1):
                        if 0 <= qy < gh and 0 <= qx < gw and m[qy, qx] and not lab[qy, qx]:
                            lab[qy, qx] = n
                            st.append((qy, qx))
            if len(ys) >= min_cells:
                boxes.append((len(ys), (min(xs) * cx, min(ys) * cy, min(w, (max(xs) + 1) * cx), min(h, (max(ys) + 1) * cy))))
    boxes.sort(key=lambda b: -b[0])
    return [b for _, b in boxes]


def cut(rgba, box, pad=2):
    x0, y0, x1, y1 = box
    h, w = rgba.shape[:2]
    return rgba[max(0, y0 - pad):min(h, y1 + pad), max(0, x0 - pad):min(w, x1 + pad)].copy()


def bleed(rgba, it=8):
    """spread the colour of opaque texels into the transparent ones (no dark fringes when mipmapped)"""
    rgb = rgba[..., :3].astype(np.float32)
    a = (rgba[..., 3] > 8).astype(np.float32)
    acc, wt = rgb * a[..., None], a.copy()
    for _ in range(it):
        s = np.zeros_like(acc); sw = np.zeros_like(wt)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            s += np.roll(np.roll(acc, dy, 0), dx, 1); sw += np.roll(np.roll(wt, dy, 0), dx, 1)
        fill = (wt == 0) & (sw > 0)
        acc[fill] = s[fill] / sw[fill][:, None]
        wt[fill] = 1
    out = rgba.copy()
    hole = a == 0
    out[..., :3][hole] = np.clip(acc[hole], 0, 255).astype(np.uint8)
    return out

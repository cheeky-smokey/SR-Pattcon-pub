"""
Tab5 stand fit check: interference with the official Tab5 model + NP-F550 battery,
and a 6-view preview image (Tab5_stand_preview.png).

usage:
  python3 check_fit.py <path to M5_Hardware/Products/C145_Tab5/Structures/Tab5.stl>

needs: pip install trimesh manifold3d pillow numpy scipy
"""
import math
import os
import sys

import numpy as np
import trimesh
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import tab5_stand as ts  # noqa: E402

a = math.radians(ts.TILT)
UV = (math.sin(a), math.cos(a))
NV = (math.cos(a), -math.sin(a))


def place(m):
    """Tab5 model coords (x, y = height from 0.89, z = 0 front .. -12 back) -> stand coords."""
    v = m.vertices.copy()
    x, u, n = v[:, 0], v[:, 1] - 0.89, -v[:, 2]
    out = np.c_[x, n * NV[0] + u * UV[0], ts.ZF + n * NV[1] + u * UV[1]]
    return trimesh.Trimesh(out, m.faces.copy(), process=False)


def load_tab5(path):
    m = trimesh.load(path)
    # the official STL also contains exploded copies; keep the assembled one (y >= 0)
    parts = [b for b in m.split(only_watertight=False) if b.bounds[0][1] > -1]
    return place(trimesh.util.concatenate(parts))


def render(objs, elev, azim, W=900, H=700):
    e, z = math.radians(elev), math.radians(azim)
    fwd = np.array([math.cos(e) * math.sin(z), -math.cos(e) * math.cos(z), math.sin(e)])
    right = np.cross([0, 0, 1], fwd)
    right /= np.linalg.norm(right)
    up = np.cross(fwd, right)
    allv = np.vstack([m.vertices for m, _ in objs])
    c = allv.mean(0)

    def proj(v):
        return np.c_[(v - c) @ right, (v - c) @ up, (v - c) @ fwd]

    pv = proj(allv)
    s = 0.9 * min(W / np.ptp(pv[:, 0]), H / np.ptp(pv[:, 1]))
    zb = np.full((H, W), -1e9)
    img = np.ones((H, W, 3))
    L = np.array([0.3, -0.5, 0.8])
    L /= np.linalg.norm(L)
    for m, col in objs:
        q = proj(m.vertices)
        q[:, 0] = q[:, 0] * s + W / 2
        q[:, 1] = H / 2 - q[:, 1] * s
        sh = 0.25 + 0.55 * np.abs(m.face_normals @ L) + 0.2 * np.abs(m.face_normals @ fwd)
        for f, shade in zip(m.faces, sh):
            t = q[f]
            x0, x1 = int(max(0, t[:, 0].min())), int(min(W - 1, t[:, 0].max()) + 1)
            y0, y1 = int(max(0, t[:, 1].min())), int(min(H - 1, t[:, 1].max()) + 1)
            if x1 <= x0 or y1 <= y0:
                continue
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = t
            d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
            if abs(d) < 1e-9:
                continue
            w1 = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d
            w2 = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d
            w3 = 1 - w1 - w2
            msk = (w1 >= -1e-6) & (w2 >= -1e-6) & (w3 >= -1e-6)
            Z = w1 * az + w2 * bz + w3 * cz
            sub = zb[y0:y1, x0:x1]
            upd = msk & (Z > sub)
            sub[upd] = Z[upd]
            img[y0:y1, x0:x1][upd] = np.clip(np.array(col) * shade, 0, 1)
    return Image.fromarray((img * 255).astype(np.uint8))


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    stand = trimesh.load(os.path.join(HERE, "Tab5_stand.stl"))
    tab = load_tab5(sys.argv[1])
    bat = place(trimesh.creation.box(bounds=[[81.2, 10.4, -26.7], [119.4, 80.8, -6.0]]))
    scr = place(trimesh.creation.box(bounds=[[1.5, 2.4, -0.6], [126.5, 79.4, 0.0]]))

    print("stand watertight:", stand.is_watertight, " bodies:", len(stand.split(only_watertight=False)))
    ov_tab = sum(trimesh.boolean.intersection([stand, p], engine="manifold").volume
                 for p in tab.split(only_watertight=False))
    ov_bat = trimesh.boolean.intersection([stand, bat], engine="manifold").volume
    print(f"overlap Tab5: {ov_tab:.3f} mm3   battery: {ov_bat:.3f} mm3   (0 = OK)")

    DK, WH, BK, SC, GR = (.32, .33, .36), (1, .98, .93), (.18, .18, .18), (.15, .25, .5), (.55, .57, .62)
    asm = [(stand, DK), (tab, WH), (scr, SC), (bat, BK)]
    views = [render([(stand, GR)], 28, -35), render([(stand, GR)], 32, 145), render(asm, 12, -35),
             render(asm, 15, 150), render(asm, 0, 90), render([(stand, GR)], -40, -30)]
    w, h = views[0].size
    sheet = Image.new("RGB", (w * 3, h * 2), "white")
    for i, im in enumerate(views):
        sheet.paste(im, ((i % 3) * w, (i // 3) * h))
    sheet.save(os.path.join(HERE, "Tab5_stand_preview.png"))
    print("wrote Tab5_stand_preview.png")


if __name__ == "__main__":
    main()

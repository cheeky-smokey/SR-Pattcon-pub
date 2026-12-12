"""
Fit check of the SR-Pattcon-IF frame (rev.2, board fixed from the back) against a simplified
IF board model (board, A089 + pins, XH J2, AE-LCNV4 x2, DROK 200548, C1 / F1 laid flat,
M2 x 5 screws from below, M3 bolts) and a preview image (SR-Pattcon-IF_frame_preview.png).

checks: 1) overlap at the final position  2) insertion path -- every part swept up from
below the frame (the board goes in from the bottom)  3) M2 screw heads do not go below the
corner pads (the lowest plane of the frame)  4) the corner pads of an identical frame stacked
on top fit the top notches. XH is checked with a 5.75 mm high body (JST side entry).

usage:  python3 check_fit.py [1.2]                (board thickness, default 1.2)
needs:  pip install cadquery trimesh manifold3d pillow numpy
"""
import math
import os
import sys

import numpy as np
import trimesh
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
# usage: python3 check_fit.py [board thickness, default 1.2] [tab5]
ARGS = sys.argv[1:]
T = next((a for a in ARGS if a.replace(".", "", 1).isdigit()), "1.2")
os.environ["SRF_VARIANT"] = "tab5" if "tab5" in [a.lower() for a in ARGS] else "core2"
sys.argv = [sys.argv[0]]
import importlib.util  # noqa: E402

spec = importlib.util.spec_from_file_location("frm", os.path.join(HERE, "sr_if_frame.py"))
frm = importlib.util.module_from_spec(spec)
frm.__name__ = "frm"
spec.loader.exec_module(frm)
PCB_T = float(T)
HEAD_H = 0.8      # M2 ultra-low head screw
PCB_TOP = frm.PCB_TOP
PCB_BOT = PCB_TOP - PCB_T
frame = trimesh.load(os.path.join(HERE, frm.NAME + ".stl"))
print(frm.NAME)


def kbox(x0, x1, y0, y1, z0, z1):
    """box from KiCad board coords (x, y) and model z."""
    (ax, ay), (bx, by) = frm.B(x0, y0), frm.B(x1, y1)
    return trimesh.creation.box(bounds=[[min(ax, bx), min(ay, by), z0], [max(ax, bx), max(ay, by), z1]])


def cyl(x, y, r, z0, z1):
    cx, cy = frm.B(x, y)
    c = trimesh.creation.cylinder(radius=r, height=z1 - z0, sections=32)
    c.apply_translation([cx, cy, (z0 + z1) / 2])
    return c


# board (50 x 50, 2 mm chamfers) with holes
outline = np.array([(102, 50), (148, 50), (150, 52), (150, 98), (148, 100), (102, 100), (100, 98), (100, 52)])
pts = np.array([frm.B(x, y) for x, y in outline])
import shapely.geometry as sg  # noqa: E402

poly = sg.Polygon(pts)
for (s, x, y) in [("M3", 103, 53), ("M3", 147, 53), ("M3", 147, 97), ("M3", 103, 97),
                  ("M2", 107, 53), ("M2", 143, 53), ("M2", 143, 97), ("M2", 107, 97)]:
    poly = poly.difference(sg.Point(frm.B(x, y)).buffer(1.6 if s == "M3" else 1.1, 32))
board = trimesh.creation.extrude_polygon(poly, PCB_T)
board.apply_translation([0, 0, PCB_BOT])

top = PCB_TOP
parts = {
    "A089 body":      kbox(103.46, 108.54, 55.95, 94.05, top, top + frm.A089_H),
    "A089 pins":      kbox(104.41, 107.59, 56.9, 93.1, top - frm.A089_PIN, PCB_BOT),
    "XH J2 body":     kbox(113.55, 135.95, 48.0, 59.9, top, top + 5.75),   # JST XH side entry
    "XH pins (cut)":  kbox(115.6, 133.9, 57.0, 57.8, PCB_BOT - 1.5, PCB_BOT),
    "U1 AE-LCNV4":    kbox(110.9, 123.1, 61.4, 76.6, top, top + 5.5),
    "U2 AE-LCNV4":    kbox(125.9, 138.1, 61.4, 76.6, top, top + 5.5),
    "U3 DROK200548":  kbox(111.0, 130.5, 78.6, 94.6, top, top + 8.1),
    "C1 laid":        kbox(132.6, 144.2, 78.4, 84.7, top, top + 6.3),
    "F1 laid":        kbox(132.7, 144.3, 87.9, 94.2, top, top + 7.4),
    "pins U1/U2 (cut)": kbox(111.0, 138.0, 62.0, 76.0, PCB_BOT - 1.5, PCB_BOT),
    "pins U3/C1/F1 (cut)": kbox(128.5, 132.5, 80.0, 94.5, PCB_BOT - 1.5, PCB_BOT),
}
screws = {}
for i, (x, y) in enumerate([(107, 53), (143, 53), (143, 97), (107, 97)]):
    screws["M2 head %d" % i] = cyl(x, y, 1.9, PCB_BOT - HEAD_H, PCB_BOT)     # low head, from below
    screws["M2 x4 shank %d" % i] = cyl(x, y, 0.75, PCB_BOT, PCB_BOT + 4.0)   # core dia of the thread
for i, (x, y) in enumerate([(103, 53), (147, 53), (147, 97), (103, 97)]):
    screws["M3 bolt %d" % i] = cyl(x, y, 1.5, -5, frm.FRAME_H + 5)


def overlap(a, b):
    try:
        return trimesh.boolean.intersection([a, b], engine="manifold").volume
    except Exception:
        return float("nan")


print("board %.1f mm: top %.2f  bottom %.2f  A089 top %.2f (frame %.1f)  A089 pin tips %.2f"
      % (PCB_T, PCB_TOP, PCB_BOT, PCB_TOP + frm.A089_H, frm.FRAME_H, PCB_TOP - frm.A089_PIN))
bad = 0
for name, m in [("board", board)] + list(parts.items()) + list(screws.items()):
    v = overlap(frame, m)
    flag = "OK" if v < 0.01 else "** HIT **"
    bad += v >= 0.01
    print("  %-22s overlap %8.3f mm3  %s" % (name, v, flag))

# insertion path: sweep the board and every part on it up from below the frame
def swept(m):
    b = m.bounds
    return trimesh.creation.box(bounds=[[b[0][0], b[0][1], -20.0], [b[1][0], b[1][1], b[1][2]]])


board_sweep = trimesh.creation.extrude_polygon(poly, 20.0 + PCB_TOP)
board_sweep.apply_translation([0, 0, -20.0])
print("  insertion path (swept from below):")
for name, m in [("board", board_sweep)] + [(k, swept(v)) for k, v in parts.items()]:
    v = overlap(frame, m)
    flag = "OK" if v < 0.01 else "** HIT **"
    bad += v >= 0.01
    print("    %-20s overlap %8.3f mm3  %s" % (name, v, flag))
head_bot = PCB_BOT - HEAD_H
LOW = -frm.PAD_H if frm.PADS else 0.0         # lowest plane of the frame (pad bottom / bottom face)
print("  M2 head (%.1f mm) bottom %.2f mm (main bottom face 0, lowest plane %.1f)  %s"
      % (HEAD_H, head_bot, LOW, "OK" if head_bot >= LOW
         else "NOTE: %.1f mm below the lowest plane (into the unit below)" % (LOW - head_bot)))
print("  (pan head 1.6 mm would reach %.2f mm)" % (PCB_BOT - 1.6))

# height / mating. The frame is used UPSIDE DOWN: its top face sits on the M132, whose male
# header (plastic 2.5 mm, measured; pins 5.0 mm above its board) meets the A089 top (rev.6:
# A089 top .. frame top 2.5 mm, found by fitting); the A089 pins stick out of the bottom face into the female socket of the
# M5 core (its mouth 3.5 mm inside the core).
M132_PCB = frm.FRAME_H - (frm.CORE_GAP - 2.5)  # M132 board face (rev.6: level with the frame top)
M132_HDR = M132_PCB - 2.5                     # M132 male header plastic
M132_TIP = M132_PCB - 5.0                     # M132 male pin tips
print("  toward the M132 (frame top %.1f; M132 board at %.1f, header plastic at %.1f):"
      % (frm.FRAME_H, M132_PCB, M132_HDR))
for name in ["A089 body", "XH J2 body", "U1 AE-LCNV4", "U2 AE-LCNV4", "U3 DROK200548", "C1 laid", "F1 laid"]:
    top_z = parts[name].bounds[1][2]
    lim = M132_HDR if name == "A089 body" else M132_PCB
    over = top_z - lim
    print("    %-16s top %5.2f  %s" % (name, top_z, "OK (%.1f clear)" % max(0.0, -over) if over <= 1e-6 else "** %.2f over **" % over))
    bad += over > 1e-6
if frm.TAB5:
    print("  M5-Bus: M132 pins into the A089 %.1f mm; A089 pins %.1f mm out of the bottom face (into the Tab5)"
          % (PCB_TOP + frm.A089_H - M132_TIP, frm.A089_PIN - PCB_TOP))
else:
    print("  M5-Bus: M132 pins into the A089 %.1f mm; A089 pins %.1f mm out of the bottom face -> %.1f mm into the core"
          % (PCB_TOP + frm.A089_H - M132_TIP, frm.A089_PIN - PCB_TOP, frm.A089_PIN - PCB_TOP - 3.5))

# stacking: the corner pads of an identical frame placed on top must sit in the top notches
if frm.PADS:
    slab = trimesh.creation.box(bounds=[[-1, -1, -5], [frm.OUT + 1, frm.OUT + 1, 0]])
    pads = trimesh.boolean.intersection([frame, slab], engine="manifold")
    pads_up = pads.copy()
    pads_up.apply_translation([0, 0, frm.FRAME_H])
    v = overlap(frame, pads_up)
    print("  stacked frame: pads (%.1f mm) in the top notches  overlap %.3f mm3  %s"
          % (frm.PAD_H, v, "OK" if v < 0.01 else "** HIT **"))
    bad += v >= 0.01
else:
    print("  no bottom pads (Tab5): stacking check skipped")
print("RESULT:", "all clear" if not bad else "%d problem(s)" % bad)


# ---------------- preview ----------------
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
    s = 0.88 * min(W / np.ptp(pv[:, 0]), H / np.ptp(pv[:, 1]))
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


GR, GN, BK, WH, YE, SI = (.62, .64, .68), (.15, .55, .3), (.12, .12, .12), (.95, .95, .92), (.85, .7, .2), (.75, .75, .78)
comp = [(board, GN), (parts["A089 body"], BK), (parts["XH J2 body"], WH), (parts["U1 AE-LCNV4"], (.2, .3, .7)),
        (parts["U2 AE-LCNV4"], (.2, .3, .7)), (parts["U3 DROK200548"], (.1, .25, .55)), (parts["C1 laid"], (.15, .15, .4)),
        (parts["F1 laid"], YE)] + [(m, SI) for k, m in screws.items() if "head" in k]
views = [render([(frame, GR)], 35, -30), render([(frame, GR)], -35, -30), render([(frame, GR)] + comp, 35, -30),
         render([(frame, GR)] + comp, -40, -30), render([(frame, GR)] + comp + [(parts["A089 pins"], YE)], 0, -90),
         render([(frame, GR)] + comp, 90, 0)]
w, h = views[0].size
sheet = Image.new("RGB", (w * 3, h * 2), "white")
for i, im in enumerate(views):
    sheet.paste(im, ((i % 3) * w, (i // 3) * h))
sheet.save(os.path.join(HERE, frm.NAME + "_preview.png"))
print("wrote " + frm.NAME + "_preview.png")

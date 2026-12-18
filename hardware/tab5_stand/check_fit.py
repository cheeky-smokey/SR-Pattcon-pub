"""
Tab5 stand fit check: interference with the official Tab5 model + NP-F550 battery,
keyholes, cable clamps, screw heads / hex-key access and left-right symmetry of the side
supports (rev.4), and a 6-view preview image (Tab5_stand_preview.png).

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
    if ts.ROT180:   # Tab5 turned by 180 deg in its own plane, as mounted
        x, u = ts.TAB_W - x, ts.TAB_H - u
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


def ts_export(wp):
    import tempfile
    import cadquery as cq
    f = tempfile.NamedTemporaryFile(suffix=".stl", delete=False).name
    cq.exporters.export(wp, f, tolerance=0.02)
    return f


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
    print(f"overlap Tab5: {ov_tab:.3f} mm3   battery: {ov_bat:.3f} mm3   (0 = OK, < 0.5 = the back face just touching the pillars)")

    def ov(a_, b_):
        return trimesh.boolean.intersection([a_, b_], engine="manifold").volume

    def cyl(r, z0, z1, x, y):
        c = trimesh.creation.cylinder(radius=r, height=z1 - z0, sections=48)
        c.apply_translation([x, y, (z0 + z1) / 2])
        return c

    # rev.3 keyholes: pan-head screw (shank 3 x 1.2, head 6 x 1.0..1.2) at the slot end, the entry
    # and swept along the slot; the head must also sit over the web (retention)
    hd_top = ts.UNDER_HEAD + 1.2
    bad = 0
    for hx in ts.HOOK_X:
        screw = trimesh.util.concatenate([cyl(1.5, 0, ts.UNDER_HEAD, hx, ts.HOOK_Y),
                                          cyl(ts.HEAD_D / 2, ts.UNDER_HEAD, hd_top, hx, ts.HOOK_Y)])
        drop = cyl(ts.HEAD_D / 2, -5, hd_top, hx, ts.ENTRY_Y)
        sweep = trimesh.creation.box(bounds=[[hx - 1.5, ts.HOOK_Y, 0], [hx + 1.5, ts.ENTRY_Y, ts.UNDER_HEAD]])
        sweep_h = trimesh.creation.box(bounds=[[hx - ts.HEAD_D / 2, ts.HOOK_Y, ts.UNDER_HEAD],
                                               [hx + ts.HEAD_D / 2, ts.ENTRY_Y, hd_top]])
        web = trimesh.creation.box(bounds=[[hx - ts.HEAD_D / 2, ts.HOOK_Y - 1, 0.2],
                                           [hx + ts.HEAD_D / 2, ts.HOOK_Y + 1, ts.UNDER_HEAD - 0.01]])
        v = [ov(stand, m) for m in (screw, drop, sweep, sweep_h)]
        w = ov(stand, web)
        print(f"  keyhole x={hx:5.1f}: screw {v[0]:.3f}  drop-in {v[1]:.3f}  slide {v[2]:.3f}/{v[3]:.3f} mm3"
              f"  (0 = OK)  web under the head {w:.1f} mm3 (> 0 = holds)")
        bad += any(x > 0.01 for x in v) or w < 1
    print(f"  screws at y = {ts.HOOK_Y:.2f} ({ts.HOOK_DY} mm in front of the toe), entry y = {ts.ENTRY_Y:.2f};"
          f" web {ts.KEY_WEB} mm under a {ts.UNDER_HEAD} mm shank, head channel {ts.BASE_T - ts.KEY_WEB} mm")

    # rev.3 cable clamps: 6 mm cable in the notch, cover on the strut, pilot holes fully in the strut
    covers = []
    for x0 in (ts.X0, ts.X1 - ts.PLATE_W):
        cv = trimesh.Trimesh(**trimesh.exchange.stl.load_stl(
            trimesh.util.wrap_as_stream(trimesh.exchange.stl.export_stl(
                trimesh.load(ts_export(ts.cover_at(x0)))))))
        covers.append(cv)
        dep = ts.COVER_T + ts.NOTCH_D - ts.CABLE_D / 2
        cc = (ts.CLAMP_C[0] - ts.SM[0] * dep, ts.CLAMP_C[1] - ts.SM[1] * dep)
        cable = trimesh.creation.cylinder(radius=ts.CABLE_D / 2, height=40, sections=48)
        cable.apply_transform(trimesh.transformations.rotation_matrix(math.pi / 2, [0, 1, 0]))
        cable.apply_translation([x0 + ts.PLATE_W / 2, cc[0], cc[1]])
        sq = ov(cable, cv)
        # cover top flush with the strut face: a thin slab just above the face must not touch the cover
        R = np.eye(4)
        R[:3, :3] = np.c_[[1, 0, 0], [0, ts.SD[0], ts.SD[1]], [0, ts.SM[0], ts.SM[1]]]
        flush = trimesh.creation.box(extents=[ts.PLATE_W - 1, ts.COVER_L - 1, 0.3], transform=R)
        flush.apply_translation([x0 + ts.PLATE_W / 2, ts.CLAMP_C[0] + 0.2 * ts.SM[0], ts.CLAMP_C[1] + 0.2 * ts.SM[1]])
        print(f"  clamp x={x0:5.1f}: cover {ts.COVER_L:.1f} mm long, above the strut face {ov(cv, flush):.3f} mm3 (0 = flush)")
        print(f"  clamp x={x0:5.1f}: cable/stand {ov(cable, stand):.3f} mm3 (0 = OK)  cover/stand {ov(cv, stand):.3f}"
              f" (0 = OK)  cable squeeze by the cover {sq:.1f} mm3 (> 0 = clamped)")
        for s_ in (-1, 1):
            p = np.array([x0 + ts.PLATE_W / 2,
                          ts.CLAMP_C[0] + s_ * ts.CLAMP_PITCH / 2 * ts.SD[0] - ts.COVER_T * ts.SM[0],
                          ts.CLAMP_C[1] + s_ * ts.CLAMP_PITCH / 2 * ts.SD[1] - ts.COVER_T * ts.SM[1]])
            d = -np.array([0, ts.SM[0], ts.SM[1]])
            ring = trimesh.creation.cylinder(radius=2.3, height=ts.PILOT_L - 0.5, sections=48)
            ring.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], d))
            ring.apply_translation(p + d * (ts.PILOT_L / 2 + 0.25))
            hole = trimesh.creation.cylinder(radius=ts.PILOT_D / 2, height=ts.PILOT_L - 0.5, sections=48)
            hole.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], d))
            hole.apply_translation(p + d * (ts.PILOT_L / 2 + 0.25))
            wall = ov(ring, stand) / (ring.volume - hole.volume)
            print(f"    pilot hole {s_:+d}: wall around it {wall * 100:.0f} % (100 = fully inside the strut)")
            bad += wall < 0.99
    # rev.4: slim side supports
    def p3(x, n, u):
        return np.array([x, n * NV[0] + u * UV[0], ts.ZF + n * NV[1] + u * UV[1]])

    nvec = np.array([0, NV[0], NV[1]])

    def along_n(r, l, x, n0, u):
        c = trimesh.creation.cylinder(radius=r, height=l, sections=48)
        c.apply_transform(trimesh.geometry.align_vectors([0, 0, 1], nvec))
        c.apply_translation(p3(x, n0, u) + nvec * l / 2)
        return c

    for sx in ts.SCREW_X:
        for su in ts.SCREW_U:
            head = along_n(2.75, 3.0, sx, ts.NB + 0.05, su)            # M3 cap head 5.5 x 3 on the back face
            key = along_n(1.6, 16.0, sx, ts.NB + 3.05, su)            # 2.5 mm hex key, 16 mm behind the head
            vh, vk = ov(stand, head), ov(stand, key)
            print(f"  screw x={sx:5.1f} u={su:4.1f}: head on the back face {vh:.3f}  hex key 16 mm {vk:.3f} mm3 (0 = OK)")
            bad += vh > 0.01 or vk > 0.01
    # left and right supports have the same shape (no step on one side only)
    top = ts.BASE_T + 0.01
    lbox = trimesh.creation.box(bounds=[[ts.X0 - 1, -50, top], [ts.X0 + ts.PLATE_W + 0.5, 200, 200]])
    rbox = trimesh.creation.box(bounds=[[ts.X1 - ts.PLATE_W - 0.5, -50, top], [ts.X1 + 1, 200, 200]])
    left = trimesh.boolean.intersection([stand, lbox], engine="manifold")
    right = trimesh.boolean.intersection([stand, rbox], engine="manifold")
    M = np.eye(4)
    M[0, 0], M[0, 3] = -1, ts.X0 + ts.X1
    rm = right.copy()
    rm.apply_transform(M)
    diff = left.volume + right.volume - 2 * ov(left, rm)
    print(f"  side supports: left {left.volume / 1000:.2f} cm3, right {right.volume / 1000:.2f} cm3,"
          f" left vs mirrored right {diff:.2f} mm3 (0 = same shape)")
    bad += diff > 1.0
    print("RESULT:", "all clear" if not bad else f"{bad} problem(s)")

    DK, WH, BK, SC, GR = (.32, .33, .36), (1, .98, .93), (.18, .18, .18), (.15, .25, .5), (.55, .57, .62)
    asm = [(stand, DK), (tab, WH), (scr, SC), (bat, BK)] + [(cv, (.75, .45, .2)) for cv in covers]
    views = [render([(stand, GR)] + [(cv, (.75, .45, .2)) for cv in covers], 28, -35),
             render([(stand, GR)] + [(cv, (.75, .45, .2)) for cv in covers], 32, 145), render(asm, 12, -35),
             render(asm, 15, 150), render(asm, 0, 90), render([(stand, GR)], -40, -30)]
    w, h = views[0].size
    sheet = Image.new("RGB", (w * 3, h * 2), "white")
    for i, im in enumerate(views):
        sheet.paste(im, ((i % 3) * w, (i // 3) * h))
    sheet.save(os.path.join(HERE, "Tab5_stand_preview.png"))
    print("wrote Tab5_stand_preview.png")


if __name__ == "__main__":
    main()

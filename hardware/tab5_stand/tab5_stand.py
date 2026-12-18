"""
M5Stack Tab5 (Kit / NP-F550 battery) desk stand  rev.4 -- parametric CadQuery model
SR-Pattcon project

rev.4 : slim side supports with no steps.
        - each side support is a pillar (8 mm wide, 6 mm thick) behind the Tab5 plus one
          straight brace of constant section (14 mm) down to the base, all joints blended
          by fillets. The solid wedge, its access window and the rear foot are gone.
        - side plates 10 -> 8 mm wide: the left plate no longer reaches the battery, so the
          step cut along the battery is gone and both sides are the same.
        - pillar 9 -> 6 mm thick (= SEAT): no counterbores (they broke through the pillar
          tops); the screw heads sit on the back face. Screw length is unchanged
          (original + 6 mm, M3 x 10 if unsure).
        - cable clamp moved onto the new brace; the cover is 8 mm wide (reprint it).

rev.3 : - base plate extended to the front with two keyholes that hook onto the two
          pan-head screws on the knitting machine (45 mm apart; head 6 mm dia x 1 mm,
          shank 3 mm dia, 1.2 mm under the head, 2.4 mm high). Put the heads into the
          round holes and push the stand back by 7 mm.
        - the Tab5 is mounted turned by 180 deg (ROT180): no speaker vents, no pocket behind
          the speaker, no battery-lock button relief, no Ext port pocket / microSD relief
          (now at the top edge); the battery keep-out is turned too
        - cable clamp (6 mm cable) on the diagonal strut of both side plates: a U notch
          across the strut and a cover (Tab5_stand_clamp.stl, print 2) that runs along the
          whole straight part of the strut in a 3.5 mm recess, flush with the strut face,
          held by 2 x M3 countersunk screws (M3 x 12, pilot holes 2.6 mm in the strut).

rev.2 : no front lip. Side plates run up to the Tab5 top edge and the Tab5 is
        fixed with 4 x M3 screws through its back corner holes
        (Tab5 x=4/124, y=4.9/76.9).
        Screw length = original corner screw length + 6 mm (seat thickness).

Coordinates : X = width (same as Tab5 x, 0..128), Y = depth (+ = rear), Z = up
Tab5 frame  : u = up along the screen, n = normal toward the back of Tab5
Tab5 data   : M5Stack official Tab5.stl (M5_Hardware/Products/C145_Tab5)

Print: as modeled (base on the bed), no supports, PLA/PETG, 0.2 mm, 15-20 % infill
"""
import math
import cadquery as cq

# ---------------- parameters ----------------
TILT      = 20.0     # deg from vertical (70 deg from the desk)
TAB_W     = 128.0    # Tab5 width
TAB_H     = 80.0     # Tab5 height
TAB_T     = 12.0     # Tab5 thickness (without battery)
CORNER_R  = 4.0      # Tab5 corner radius (front view)
ZF        = 16.0     # height of Tab5 front-bottom corner above the desk
DEPTH_R   = 65.0     # rear end of the base (from the Tab5 front-bottom corner)
BASE_T    = 3.0      # base plate thickness
PLATE_W   = 8.0      # side support width (X). <= 8.1: the left one stays clear of the battery
PILLAR_T  = 6.0      # pillar thickness behind the Tab5 (n) = SEAT: screw heads on the back face
BRACE_U   = 50.0     # brace top face meets the pillar back at this height on the Tab5 (u)
BRACE_Y   = 56.0     # brace top face meets the base top at this depth (Y)
BRACE_T   = 13.5     # brace thickness, perpendicular to its faces (cable notch + clamp screws)
R_JOINT   = 10.0     # fillet: pillar back -> brace top (convex)
R_FOOT    = 5.0      # fillet: brace top -> base top (concave)
R_WIN     = 3.0      # fillets in the opening between pillar, brace and base
X0, X1    = 0.0, 128.0   # stand width = Tab5 width

# M3 screws (Tab5 corner holes)
SCREW_X   = (4.0, 124.0)
SCREW_U   = (4.9 - 0.89, 76.9 - 0.89)   # Tab5 y 4.9 / 76.9  -> u
M3_HOLE   = 3.4
M3_CB_D   = 6.4      # counterbore for cap head
SEAT      = 6.0      # plate thickness under the screw head

# Tab5 features on the bottom edge (x in Tab5 coords)
ROT180    = True    # rev.3: the Tab5 is mounted turned by 180 deg (power jack clear of the stand):
                     # its bottom-edge features (Ext port, microSD, speaker) are at the top
EXT_X     = (17.0, 36.0)    # 2.54-10P Ext port (+ small hole)
SD_X      = (41.0, 57.0)    # microSD slot
# battery NP-F550 on the back (Tab5 coords) + clearance
BAT_X     = (81.2 - 0.5, 119.4 + 0.5)
BAT_U0    = 10.4 - 0.89 - 1.0
BAT_N     = (12.0 - 0.2, 26.7 + 1.0)

a  = math.radians(TILT)
UV = (math.sin(a), math.cos(a))       # (y, z) of u
NV = (math.cos(a), -math.sin(a))      # (y, z) of n
U3 = cq.Vector(0, UV[0], UV[1])
N3 = cq.Vector(0, NV[0], NV[1])


def P(n, u):
    """(y, z) of a point given in the Tab5 frame (front-bottom corner = origin)."""
    return (n * NV[0] + u * UV[0], ZF + n * NV[1] + u * UV[1])


def P3(x, n, u):
    y, z = P(n, u)
    return cq.Vector(x, y, z)


def prism(pts, x0, x1):
    """Extrude a YZ polygon along X from x0 to x1."""
    return (cq.Workplane("YZ", origin=(x0, 0, 0))
            .polyline(pts).close().extrude(x1 - x0))


def z_at_ground(n):
    return P(n, -(ZF + n * NV[1]) / UV[1])


TOE = z_at_ground(0.0)                # front face (= screen plane) meets the desk
YB = P(TAB_T + 0.5, 0)[0]             # rear face of the front block
NB = TAB_T + PILLAR_T                 # rear face of the pillars (n)

# ---------------- solids ----------------
# 1) front block : inclined shelf (perpendicular to the screen), flush front
block = prism([(TOE[0], 0.0), P(0, 0), P(TAB_T + 0.5, 0), (YB, 0.0)], X0, X1)

# 2) side supports : pillar + one straight brace, the outline and the opening filleted
def _unit(v):
    L = math.hypot(v[0], v[1])
    return (v[0] / L, v[1] / L)


def _isect(p, d, q, e):
    """intersection of the lines p + t d and q + s e"""
    det = d[0] * (-e[1]) - d[1] * (-e[0])
    rx, ry = q[0] - p[0], q[1] - p[1]
    t = (rx * (-e[1]) - ry * (-e[0])) / det
    return (p[0] + t * d[0], p[1] + t * d[1])


def _corner(p0, p, p1, r):
    """tangent points and arc midpoint of a fillet of radius r at p (works convex and concave)"""
    va, vb = _unit((p0[0] - p[0], p0[1] - p[1])), _unit((p1[0] - p[0], p1[1] - p[1]))
    phi = math.acos(max(-1.0, min(1.0, va[0] * vb[0] + va[1] * vb[1])))
    t = r / math.tan(phi / 2)
    bis = _unit((va[0] + vb[0], va[1] + vb[1]))
    m = r / math.sin(phi / 2) - r
    return ((p[0] + va[0] * t, p[1] + va[1] * t), (p[0] + bis[0] * m, p[1] + bis[1] * m),
            (p[0] + vb[0] * t, p[1] + vb[1] * t), t)


def rounded_prism(pts, x0, x1):
    """YZ polygon [(y, z, r)], each corner filleted with radius r (0 = sharp), extruded along X."""
    n = len(pts)
    seg = []
    for i in range(n):
        p0, p, p1 = pts[i - 1][:2], pts[i][:2], pts[(i + 1) % n][:2]
        r = pts[i][2]
        if r > 0:
            t1, mid, t2, _ = _corner(p0, p, p1, r)
            seg.append((t1, mid, t2))
        else:
            seg.append((p, None, p))
    w = cq.Workplane("YZ", origin=(x0, 0, 0)).moveTo(*seg[0][2])
    for i in range(1, n + 1):
        t1, mid, t2 = seg[i % n]
        w = w.lineTo(*t1)
        if mid is not None:
            w = w.threePointArc(mid, t2)
    return w.close().extrude(x1 - x0)


J = P(NB, BRACE_U)                              # brace top face on the pillar back
R_PT = (BRACE_Y, BASE_T)                        # brace top face on the base top
SD = _unit((R_PT[0] - J[0], R_PT[1] - J[1]))    # along the brace (down to the rear)
SM = (-SD[1], SD[0])                            # outward normal of the brace top face
_foot = _corner(J, R_PT, (R_PT[0] + 10, BASE_T), R_FOOT)
FOOT_END = _foot[2][0]                          # where the foot fillet ends on the base top
assert FOOT_END < DEPTH_R - 5.0, "brace foot runs into the rounded base corner"
Y_E = FOOT_END + 1.0

plate_pts = [(P(TAB_T, 0)[0], 0.0, 0), (*P(TAB_T, 0), 0), (*P(TAB_T, TAB_H + 2), 0),
             (*P(NB, TAB_H + 2), 0), (*J, R_JOINT), (*R_PT, R_FOOT),
             (Y_E, BASE_T, 0), (Y_E, 0.0, 0)]

# opening between the pillar back, the brace underside and the base top
_q = (J[0] - BRACE_T * SM[0], J[1] - BRACE_T * SM[1])        # a point on the brace underside
W1 = _isect(P(NB, 0), UV, (0.0, BASE_T), (1.0, 0.0))           # pillar back x base top
W2 = _isect(P(NB, 0), UV, _q, SD)                              # pillar back x brace underside
W3 = _isect(_q, SD, (0.0, BASE_T), (1.0, 0.0))                 # brace underside x base top
win_pts = [(*W1, R_WIN), (*W2, R_WIN), (*W3, R_WIN)]


def side_plate(x0, x1):
    s = rounded_prism(plate_pts, x0, x1)
    return s.cut(rounded_prism(win_pts, x0 - 1, x1 + 1))


plates = side_plate(X0, X0 + PLATE_W).union(side_plate(X1 - PLATE_W, X1))

# trim pillar tops to the Tab5 outline (rounded corners)
tplane = cq.Plane(origin=P3(0, -60, 0), xDir=(-1, 0, 0), normal=N3)
outline = (cq.Workplane(tplane)
           .center(-TAB_W / 2, (TAB_H - 100) / 2)
           .sketch().rect(TAB_W, TAB_H + 100).vertices().fillet(CORNER_R).finalize()
           .extrude(200))
plates = plates.intersect(outline)

# 3) base plate
base = (cq.Workplane("XY")
        .box(X1 - X0, DEPTH_R - TOE[0], BASE_T, centered=False)
        .translate((X0, TOE[0], 0))
        .edges("|Z").edges(">Y").fillet(5.0))

stand = block.union(plates).union(base)

# ---------------- cuts ----------------
BIG = 200.0
# Tab5 body keep-out (back face sits directly on the pillars)
stand = stand.cut(prism([P(-5, 0), P(TAB_T, 0), P(TAB_T, BIG), P(-5, BIG)], -5, TAB_W + 5))
# NP-F550 battery keep-out
if ROT180:   # battery turned by 180 deg: X mirrored, it reaches down to the shelf
    _bx = (TAB_W - BAT_X[1], TAB_W - BAT_X[0])
    _bu = (-1.0, TAB_H - (BAT_U0 + 1.0) + 1.0)
    stand = stand.cut(prism([P(BAT_N[0], _bu[0]), P(BAT_N[1], _bu[0]),
                             P(BAT_N[1], _bu[1]), P(BAT_N[0], _bu[1])], *_bx))
else:
    stand = stand.cut(prism([P(BAT_N[0], BAT_U0), P(BAT_N[1], BAT_U0),
                             P(BAT_N[1], BIG), P(BAT_N[0], BIG)], *BAT_X))
# (rev.4: no access windows -- the opening between pillar and brace leaves the lower screws free)

# M3 screw holes (rev.4: no counterbores -- the pillar is SEAT thick, the heads sit on its back face)
for sx in SCREW_X:
    for su in SCREW_U:
        h = cq.Solid.makeCylinder(M3_HOLE / 2, NB - TAB_T + 2, P3(sx, TAB_T - 1, su), N3)
        stand = stand.cut(cq.Workplane().add(h))

# pocket open to the rear (Ext port cable), 2 mm front wall
for xr in (() if ROT180 else (EXT_X,)):
    stand = stand.cut(prism([z_at_ground(2.0), P(2.0, 1.0), (BIG, P(2.0, 1.0)[1]), (BIG, 0)], *xr)
                      .cut(cq.Workplane("XY").box(1000, 1000, BASE_T, centered=(True, True, False))))

# (rev.3: no speaker vents in the front wall -- the Tab5 is mounted turned by 180 deg,
#  so the speaker is at the top)

# microSD relief in the shelf (not with ROT180: the slot is at the top)
if not ROT180:
    stand = stand.cut(prism([P(5.0, -2.5), P(TAB_T + 1, -2.5),
                             P(TAB_T + 1, 1.0), P(5.0, 1.0)], *SD_X))

# rubber-foot recesses (10 mm dia, 1.2 mm deep)
for (fx, fy) in ((X0 + 8, TOE[0] + 7), (X1 - 8, TOE[0] + 7),
                 (X0 + 8, DEPTH_R - 8), (X1 - 8, DEPTH_R - 8)):
    stand = stand.cut(cq.Workplane("XY").circle(5.25).extrude(1.2).translate((fx, fy, -0.01)))

# ---------------- rev.3: hook onto the two pan-head screws of the knitting machine ----------------
HOOK_X       = (33.0, 78.0)  # screw X (45 mm apart). Left screw 33 mm from the left end (estimated from the photo)
HOOK_DY      = 7.0           # screw centers in front of the toe (estimated from the photo)
HEAD_D, HEAD_T, UNDER_HEAD = 6.0, 1.0, 1.2   # pan head 6 mm dia x 1 mm, shank 3 mm dia x 1.2 mm under the head
KEY_SLOT_W   = 3.6           # slot for the 3 mm shank
KEY_HOLE_D   = 7.0           # entry hole for the 6 mm head
KEY_POCKET_W = 7.0           # head channel above the web
KEY_WEB      = 1.0           # web under the head (< UNDER_HEAD 1.2)
KEY_L        = 7.0           # entry hole .. slot end (in use the screw sits at the slot end)
EXT_L        = HOOK_DY + KEY_POCKET_W / 2 + 2.0   # 12.5: base plate in front of the toe

ext = (cq.Workplane("XY").box(X1 - X0, EXT_L + 1.0, BASE_T, centered=False)
       .translate((X0, TOE[0] - EXT_L, 0))
       .edges("|Z").edges("<Y").fillet(3.0))
stand = stand.union(ext)


def slot_xy(xc, y_end, y_entry, w, z0, z1):
    """Rounded slot from y_end to y_entry (both centers) with width w, z0..z1."""
    length = abs(y_entry - y_end) + w
    return (cq.Workplane("XY", origin=(0, 0, z0)).center(xc, (y_end + y_entry) / 2)
            .slot2D(length, w, angle=90).extrude(z1 - z0))


HOOK_Y = TOE[0] - HOOK_DY           # slot end (screw position in use)
ENTRY_Y = HOOK_Y + KEY_L            # entry hole (toward the rear)
for hx in HOOK_X:
    stand = stand.cut(slot_xy(hx, HOOK_Y, ENTRY_Y, KEY_SLOT_W, -1.0, KEY_WEB + 0.01))
    stand = stand.cut(slot_xy(hx, HOOK_Y, ENTRY_Y, KEY_POCKET_W, KEY_WEB, BASE_T))
    stand = stand.cut(cq.Workplane("XY").circle(KEY_HOLE_D / 2).extrude(BASE_T + 1)
                      .translate((hx, ENTRY_Y, -1.0)))

# ---------------- rev.3: cable clamp on the diagonal strut of both side plates ----------------
# The cover runs along the whole straight part of the strut and sits in a recess, flush with
# the strut face, so it looks like part of the strut. Countersunk M3 screws.
CABLE_D     = 6.0            # cable diameter
NOTCH_W     = CABLE_D + 0.2  # U notch width
NOTCH_D     = 4.6            # U notch depth below the recess floor (= cover bottom)
COVER_GROOVE = 1.0           # groove in the cover: channel 4.6 + 1.0 = 5.6 (0.4 mm squeeze on the cable)
COVER_T     = 3.5            # cover thickness = recess depth (cover top flush with the strut face)
COVER_GAP   = 0.3            # clearance at each end of the recess
CLAMP_PITCH = 30.0           # M3 countersunk screws +-15 mm from the notch (rev.3: 22)
PILOT_D, PILOT_L = 2.6, 9.0  # M3 into plastic (M3 x 12: 8.5 mm in the brace)
COVER_HOLE, CSK_D = 3.4, 6.4 # through hole, countersink (90 deg) for M3 flat head

_R = R_PT
_L = math.hypot(_R[0] - J[0], _R[1] - J[1])


# straight part of the brace top face between the fillets at J and at the foot
FLAT0 = _corner(P(NB, TAB_H), J, R_PT, R_JOINT)[3]       # from J
FLAT1 = _L - _foot[3]
COVER_L = FLAT1 - FLAT0 - 2 * COVER_GAP
CLAMP_T = (FLAT0 + FLAT1) / 2 / _L                       # notch at the middle of the straight part
CLAMP_C = (J[0] + CLAMP_T * (_R[0] - J[0]), J[1] + CLAMP_T * (_R[1] - J[1]))   # on the strut face


def strut_plane(x, depth=0.0):
    o = (CLAMP_C[0] - depth * SM[0], CLAMP_C[1] - depth * SM[1])
    return cq.Plane(origin=(x, o[0], o[1]), xDir=(0, SD[0], SD[1]), normal=(1, 0, 0))


r = NOTCH_W / 2
for x0, x1 in ((X0, X0 + PLATE_W), (X1 - PLATE_W, X1)):
    # recess for the cover over the straight part, the full plate width
    stand = stand.cut(cq.Workplane(strut_plane(x0 - 1, COVER_T))
                      .center((FLAT0 + FLAT1) / 2 - CLAMP_T * _L, 5.0)
                      .rect(FLAT1 - FLAT0, 10.0).extrude(PLATE_W + 2))
    # U notch below the recess floor
    pl = strut_plane(x0 - 1, COVER_T)
    hgt = 8.0 + NOTCH_D - r
    u = (cq.Workplane(pl).center(0, (8.0 - (NOTCH_D - r)) / 2).rect(NOTCH_W, hgt).extrude(PLATE_W + 2)
         .union(cq.Workplane(pl).center(0, -(NOTCH_D - r)).circle(r).extrude(PLATE_W + 2)))
    stand = stand.cut(u)
    xm = (x0 + x1) / 2
    for s in (-1, 1):
        p = cq.Vector(xm, CLAMP_C[0] + s * CLAMP_PITCH / 2 * SD[0] - (COVER_T - 0.01) * SM[0],
                      CLAMP_C[1] + s * CLAMP_PITCH / 2 * SD[1] - (COVER_T - 0.01) * SM[1])
        h = cq.Solid.makeCylinder(PILOT_D / 2, PILOT_L, p, cq.Vector(0, -SM[0], -SM[1]))
        stand = stand.cut(cq.Workplane().add(h))

# cover (modeled as mounted: bottom = groove side, top = flush with the strut face)
# X = along the strut, Y = across (plate width), Z = thickness
cover = (cq.Workplane("XY").box(COVER_L, PLATE_W, COVER_T, centered=(True, True, False))
         .cut(cq.Workplane("XY").box(NOTCH_W, PLATE_W + 2, COVER_GROOVE, centered=(True, True, False)))
         .faces(">Z").workplane().pushPoints([(-CLAMP_PITCH / 2, 0), (CLAMP_PITCH / 2, 0)])
         .cskHole(COVER_HOLE, CSK_D, 90))
COVER_OFF = (FLAT0 + FLAT1) / 2 - CLAMP_T * _L           # cover center from the notch (0 here)


def cover_at(x0):
    """The cover placed in the recess of the side plate x0..x0+PLATE_W (preview / check only)."""
    pl = cq.Plane(origin=(x0 + PLATE_W / 2, CLAMP_C[0] - COVER_T * SM[0], CLAMP_C[1] - COVER_T * SM[1]),
                  xDir=(0, SD[0], SD[1]), normal=(0, SM[0], SM[1]))
    loc = cq.Location(pl)
    return cq.Workplane().add(cover.val().moved(loc))


if __name__ == "__main__":
    import os
    out = os.path.dirname(os.path.abspath(__file__))
    cq.exporters.export(stand, os.path.join(out, "Tab5_stand.step"))
    cq.exporters.export(stand, os.path.join(out, "Tab5_stand.stl"), tolerance=0.02, angularTolerance=0.1)
    # cover for printing: flat top on the bed, groove up
    cover_print = cover.rotate((0, 0, 0), (1, 0, 0), 180).translate((0, 0, COVER_T))
    cq.exporters.export(cover_print, os.path.join(out, "Tab5_stand_clamp.step"))
    cq.exporters.export(cover_print, os.path.join(out, "Tab5_stand_clamp.stl"), tolerance=0.02, angularTolerance=0.1)
    bb = stand.val().BoundingBox()
    print("bbox", round(bb.xlen, 1), round(bb.ylen, 1), round(bb.zlen, 1),
          "vol cm3", round(stand.val().Volume() / 1000, 1), "valid", stand.val().isValid())

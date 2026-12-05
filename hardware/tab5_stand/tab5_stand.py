"""
M5Stack Tab5 (Kit / NP-F550 battery) desk stand  rev.2 -- parametric CadQuery model
SR-Pattcon project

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
REAR_Z    = 16.0     # height of the rear corner of the side plates
BASE_T    = 3.0      # base plate thickness
PLATE_W   = 10.0     # side plate width (X)
PILLAR_T  = 9.0      # side plate (pillar) thickness behind the Tab5 (n)
X0, X1    = 0.0, 128.0   # stand width = Tab5 width

# M3 screws (Tab5 corner holes)
SCREW_X   = (4.0, 124.0)
SCREW_U   = (4.9 - 0.89, 76.9 - 0.89)   # Tab5 y 4.9 / 76.9  -> u
M3_HOLE   = 3.4
M3_CB_D   = 6.4      # counterbore for cap head
SEAT      = 6.0      # plate thickness under the screw head

# Tab5 features on the bottom edge (x in Tab5 coords)
EXT_X     = (17.0, 36.0)    # 2.54-10P Ext port (+ small hole)
SD_X      = (41.0, 57.0)    # microSD slot
SPK_X     = (89.5, 112.5)   # speaker grille
# battery NP-F550 on the back (Tab5 coords) + clearance
BAT_X     = (81.2 - 0.5, 119.4 + 0.5)
BAT_U0    = 10.4 - 0.89 - 1.0
BAT_N     = (12.0 - 0.2, 26.7 + 1.0)
# red battery-lock button on the +X edge
BTN_U     = (38.0, 64.0)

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
NW = TAB_T + SEAT                     # front of the lower access window (n)

# ---------------- solids ----------------
# 1) front block : inclined shelf (perpendicular to the screen), flush front
block = prism([(TOE[0], 0.0), P(0, 0), P(TAB_T + 0.5, 0), (YB, 0.0)], X0, X1)

# 2) side plates : full-height pillars + wedge
J = P(NB, 40.0)
plate_pts = [(P(TAB_T, 0)[0], 0.0), P(TAB_T, 0), P(TAB_T, TAB_H + 2),
             P(NB, TAB_H + 2), J, (DEPTH_R, REAR_Z), (DEPTH_R, 0.0)]


def side_plate(x0, x1):
    s = prism(plate_pts, x0, x1)
    s = s.edges("|X").edges(cq.selectors.NearestToPointSelector((0, J[0] + 1, J[1] - 1))).fillet(12.0)
    s = s.edges("|X").edges(cq.selectors.NearestToPointSelector((0, DEPTH_R, REAR_Z))).fillet(6.0)
    return s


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
stand = stand.cut(prism([P(BAT_N[0], BAT_U0), P(BAT_N[1], BAT_U0),
                         P(BAT_N[1], BIG), P(BAT_N[0], BIG)], *BAT_X))
# battery-lock button relief (outer part of the +X pillar)
stand = stand.cut(prism([P(TAB_T - 1, BTN_U[0]), P(TAB_T + 4.0, BTN_U[0]),
                         P(TAB_T + 4.0, BTN_U[1]), P(TAB_T - 1, BTN_U[1])],
                        TAB_W - 3.5, TAB_W + 1))

# lower screw access windows through both side plates (45 deg roof, printable)
w1 = (P(NW, (BASE_T - ZF + NW * math.sin(a)) / math.cos(a))[0], BASE_T)
w2 = P(NW, 20.0)
w4 = (w2[0] + (w2[1] - BASE_T), BASE_T)
for x0, x1 in ((X0 - 1, X0 + PLATE_W + 1), (X1 - PLATE_W - 1, X1 + 1)):
    stand = stand.cut(prism([w1, w2, w4], x0, x1))

# M3 screw holes (+ counterbore for the upper pair, seat = SEAT mm)
for sx in SCREW_X:
    for su in SCREW_U:
        h = cq.Solid.makeCylinder(M3_HOLE / 2, 40, P3(sx, TAB_T - 1, su), N3)
        stand = stand.cut(cq.Workplane().add(h))
        cb = cq.Solid.makeCylinder(M3_CB_D / 2, 30 if su > 40 else 12, P3(sx, TAB_T + SEAT, su), N3)
        stand = stand.cut(cq.Workplane().add(cb))

# pockets open to the rear (Ext port cable / speaker), 2 mm front wall
for xr in (EXT_X, SPK_X):
    stand = stand.cut(prism([z_at_ground(2.0), P(2.0, 1.0), (BIG, P(2.0, 1.0)[1]), (BIG, 0)], *xr)
                      .cut(cq.Workplane("XY").box(1000, 1000, BASE_T, centered=(True, True, False))))

# speaker vents through the front wall
for xc in (93.0, 97.5, 102.0, 106.5, 111.0):
    stand = stand.cut(cq.Workplane("XY").box(2.4, 15, 6.5, centered=(True, False, False))
                      .translate((xc, TOE[0] - 3, BASE_T + 1.5)))

# microSD relief in the shelf
stand = stand.cut(prism([P(5.0, -2.5), P(TAB_T + 1, -2.5),
                         P(TAB_T + 1, 1.0), P(5.0, 1.0)], *SD_X))

# rubber-foot recesses (10 mm dia, 1.2 mm deep)
for (fx, fy) in ((X0 + 8, TOE[0] + 7), (X1 - 8, TOE[0] + 7),
                 (X0 + 8, DEPTH_R - 8), (X1 - 8, DEPTH_R - 8)):
    stand = stand.cut(cq.Workplane("XY").circle(5.25).extrude(1.2).translate((fx, fy, -0.01)))

if __name__ == "__main__":
    import os
    out = os.path.dirname(os.path.abspath(__file__))
    cq.exporters.export(stand, os.path.join(out, "Tab5_stand.step"))
    cq.exporters.export(stand, os.path.join(out, "Tab5_stand.stl"), tolerance=0.02, angularTolerance=0.1)
    bb = stand.val().BoundingBox()
    print("bbox", round(bb.xlen, 1), round(bb.ylen, 1), round(bb.zlen, 1),
          "vol cm3", round(stand.val().Volume() / 1000, 1), "valid", stand.val().isValid())

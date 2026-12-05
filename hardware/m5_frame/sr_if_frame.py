"""
M5Stack module frame for the SR-Pattcon interface board (SR-Pattcon-IF rev.C)
-- parametric CadQuery model --  rev.5: height 13.1 mm, board top = frame bottom, fixed from the back (like A119)

rev.5 (measured): the board top (component side) is level with the frame bottom face (boss
       undersides 1.0 -> 0.0 mm; the board sits outside, held at the corners by the 1 mm pads);
       frame height 11.0 -> 13.1 mm = A089 female 9.6 + 3.5 mm above the A089 (CORE_GAP) for
       the M132 board 1.0 + its male header plastic 2.5 (measured); XH opening 6.0 mm from the bottom;
       top notches 1.0 -> 1.5 mm deep, boss tops follow (1.5 mm below the frame top)

rev.4 (after fitting rev.3): frame height 13.2 -> 11.0 mm -- 13.2 mm could not be put
       between the M5 core and the M132; boss underside 1.6 -> 1.0 mm (the 1.2 mm board's
       bottom is 0.2 mm below the frame bottom face, within the 1 mm corner pads);
       boss tops 1.0 mm below the frame top, level with the notch floor (notch 1.0 deep)

rev.3 (after printing rev.2): boss underside (= board top) at 1.6 mm from the frame bottom,
       XH opening enlarged, 1 mm locating pads on the bottom at the 4 corners (as A119),
       matching notches on the top corners (the pads of the unit above fit in);
       pads and notches are on the INSIDE of the frame (inner part of the wall),
       the notch is open toward the inside (a step), keeping a 1.3 mm outer lip

Stack:   Core2 / CoreS3 (top)  ->  this frame + IF board  ->  M5STACK-M132 Base DIN (bottom)
         The frame is used UPSIDE DOWN in the stack: its top face (corner notches) sits on the
         M132, whose 1 mm board comes 1 mm inside (= the boss tops) and whose male pins (header
         plastic 2.5 mm, pins 5 mm above its board) go 2.5 mm into the A089; the A089 pins stick
         out 6.4 mm from the bottom face (corner pads, board back) into the female socket of
         the M5 core (mouth 3.5 mm inside the core): 2.9 mm.

Height : 13.1 mm, measured from the main bottom face; the corner pads add 1 mm below it.
         The board top is level with the main bottom face, so the M5-Bus socket A089
         (Bus Socket DIP 13.2, plastic 9.6 mm, pins 6.4 mm -- M5Stack product figure) ends at
         9.6 mm, 3.5 mm below the frame top (room for the M132 board and header), and its pins
         stick out 6.4 mm below the main bottom face (into the M5 core).
Fixing : as the A119 Module Proto Frame -- the board goes in from the bottom and is pulled
         up against 4 tab bosses on the top / bottom walls (M2 positions 36 x 44 mm,
         pilot 1.6 mm) with 4 x M2 x 4 ultra-low head (0.8 mm) screws from the back.
         Board pocket 50.4 x 50.4 mm (A119), outer 54 x 54 R5.
Board  : 50 x 50 mm, 2 mm corner chamfers, holes M3 x4 (corners) / M2 x4 (KiCad coords,
         origin top-left = (100, 50)). The board top is level with the frame bottom face, so a
         1.0 mm board is flush with the pad bottoms (a 1.2 mm board 0.2 mm below them).
         PCB_T below is used by check_fit.py.

Model coordinates: X = board x - 98, Y = 102 - board y (Y up = toward the XH edge),
Z = up, frame outer = 0..54.

Print: UPSIDE DOWN (frame top face on the bed), no supports, PLA/PETG, 0.2 mm.
Stack: long M3 bolts through the corners (original length + 13 mm).
"""
import cadquery as cq

# ---------------- parameters ----------------
PCB_T     = 1.2      # board thickness (as ordered) -- for check_fit.py only
A089_H    = 9.6      # A089 plastic height (M5Stack product figure: 9.6 / pins 6.4)
A089_PIN  = 6.4      # A089 pin length below the plastic
BOSS_Z    = 0.0      # boss underside (= board top / component side) above the main bottom face
CORE_GAP  = 3.5      # A089 top .. frame top: M132 board 1.0 (inside the frame) + its male header plastic 2.5
FRAME_H   = BOSS_Z + A089_H + CORE_GAP      # 13.1: frame height (main bottom face .. top face)
PAD_H     = 1.0      # corner locating pads below the main bottom face
PAD_W     = 0.5      # pad width: the inner 0.5 mm of the wall (inside of the frame)
NOTCH_W   = 0.5      # top notch width from the pocket face (same as the pad: no side clearance)
PAD_LX    = 10.9     # pad length along the top / bottom walls from the corner (A119)
PAD_LY    = 7.3      # pad length along the left / right walls from the corner (A119)
OUT       = 54.0     # outer size
OUT_R     = 5.0      # outer corner radius (A119)
POCKET    = 50.4     # board pocket (A119): 0.2 mm around the board
POCKET_R  = 2.5      # pocket corner radius (clears the 2 mm board chamfers)
TAB_W     = 4.4      # tab boss width
M2_PILOT  = 1.6      # pilot hole for M2 self-tapping screw (A119)
GROOVE_CLR = 0.5     # notch: extra depth over the pad (notch depth = 1.5, rev.5)
BOSS_GAP  = PAD_H + GROOVE_CLR   # 1.5: gap between the boss tops and the frame top (= notch floor)
GROOVE_LCLR = 0.2    # notch: extra length over the pad
XH_OPEN_H = 6.0      # XH opening height above the board top (XH side-entry body ~5.75); open to the bottom
XH_MARGIN = 1.0      # XH opening margin on each side

PCB_TOP = BOSS_Z                            # 0.0
PCB_BOT = PCB_TOP - PCB_T
WALL = (OUT - POCKET) / 2                   # 1.8
IN0, IN1 = WALL, OUT - WALL


def B(x, y):
    """KiCad board coords -> model XY."""
    return (x - 98.0, 102.0 - y)


M3_POS = [B(103, 53), B(147, 53), B(147, 97), B(103, 97)]
M2_POS = [B(107, 53), B(143, 53), B(143, 97), B(107, 97)]
# XH J2 (S8B-XH-A, side entry, opening at the top edge): body x 113.55..135.95
XH_X = (113.55 - 98.0 - XH_MARGIN, 135.95 - 98.0 + XH_MARGIN)

# ---------------- body ----------------
outer = (cq.Workplane("XY").sketch().rect(OUT, OUT).vertices().fillet(OUT_R).finalize()
         .extrude(FRAME_H).translate((OUT / 2, OUT / 2, 0)))
pocket = (cq.Workplane("XY").sketch().rect(POCKET, POCKET).vertices().fillet(POCKET_R).finalize()
          .extrude(FRAME_H + 2).translate((OUT / 2, OUT / 2, -1)))
frame = outer.cut(pocket)

# tab bosses: from the top / bottom wall to the M2 hole, board top (0.0) .. TAB_TOP (12.1)
TAB_TOP = FRAME_H - BOSS_GAP                # 11.6: boss tops level with the notch floor
TAB_H = TAB_TOP - PCB_TOP
for (bx, by) in M2_POS:
    toward = 1 if by < OUT / 2 else -1                 # direction from the wall into the frame
    wall_y = IN0 - 0.2 if toward > 0 else IN1 + 0.2
    tab = (cq.Workplane("XY").box(TAB_W, abs(by - wall_y), TAB_H, centered=(True, False, False))
           .translate((bx, min(by, wall_y), PCB_TOP))
           .union(cq.Workplane("XY").circle(TAB_W / 2).extrude(TAB_H).translate((bx, by, PCB_TOP))))
    frame = frame.union(tab)

# ---------------- cuts ----------------
pilot_depth = TAB_H - 0.8
for (bx, by) in M2_POS:
    frame = frame.cut(cq.Workplane("XY").circle(M2_PILOT / 2).extrude(pilot_depth + 1)
                      .translate((bx, by, PCB_TOP - 1)))

# XH connector notch in the top wall, open to the bottom (the board goes in from below)
XH_OPEN_TOP = PCB_TOP + XH_OPEN_H                   # 6.0 from the bottom (= above the board top)
frame = frame.cut(cq.Workplane("XY").box(XH_X[1] - XH_X[0], WALL + 2, XH_OPEN_TOP + 1,
                                         centered=False).translate((XH_X[0], IN1 - 1, -1)))


# vent slits: right wall (X = 54) and bottom wall (Y = 0), next to the DC-DC / C1 / F1
SLIT_W, SLIT_Z = 1.2, (PCB_TOP + 1.0, FRAME_H - 1.6)
for i in range(9):
    c = 15.0 + 3.0 * i
    frame = frame.cut(cq.Workplane("XY").box(WALL + 2, SLIT_W, SLIT_Z[1] - SLIT_Z[0], centered=False)
                      .translate((IN1 - 1, c - SLIT_W / 2, SLIT_Z[0])))
    frame = frame.cut(cq.Workplane("XY").box(SLIT_W, WALL + 2, SLIT_Z[1] - SLIT_Z[0], centered=False)
                      .translate((c - SLIT_W / 2, -1, SLIT_Z[0])))

# top corner grooves for the pads of the unit above (+ inner thickening behind them)
def corner_region(ring, lx, ly, z0, h):
    out = None
    for (cx, cy) in ((0, 0), (OUT, 0), (0, OUT), (OUT, OUT)):
        x0 = 0 if cx == 0 else OUT - lx
        y0 = 0 if cy == 0 else OUT - ly
        part = ring.intersect(cq.Workplane("XY").box(lx, ly, h, centered=False).translate((x0, y0, z0)))
        out = part if out is None else out.union(part)
    return out


def rr_ring(size_o, r_o, size_i, r_i, z0, h):
    o = (cq.Workplane("XY").sketch().rect(size_o, size_o).vertices().fillet(r_o).finalize()
         .extrude(h).translate((OUT / 2, OUT / 2, z0)))
    i = (cq.Workplane("XY").sketch().rect(size_i, size_i).vertices().fillet(r_i).finalize()
         .extrude(h + 2).translate((OUT / 2, OUT / 2, z0 - 1)))
    return o.cut(i)


def pocket_offset(d):
    """pocket outline grown outward by d (concentric corners): (size, radius)"""
    return POCKET + 2 * d, POCKET_R + d


# bottom: pads on the inner part of the wall (from the pocket face PAD_W outward), 1 mm high
po, pr = pocket_offset(PAD_W)
pads = corner_region(rr_ring(po, pr, POCKET, POCKET_R, -PAD_H, PAD_H), PAD_LX, PAD_LY, -PAD_H, PAD_H)
frame = frame.union(pads)

# top: notch (step open to the inside) for the pads of the unit above; outer lip 1.3 mm
GD = PAD_H + GROOVE_CLR                                   # 1.5 deep (floor = boss tops)
go, gr = pocket_offset(NOTCH_W)                           # 1.3 mm from the outer edge
gi, gir = pocket_offset(-1.0)                             # open into the pocket
notch = corner_region(rr_ring(go, gr, gi, gir, FRAME_H - GD, GD + 1),
                      PAD_LX + GROOVE_LCLR, PAD_LY + GROOVE_LCLR, FRAME_H - GD, GD + 1)
frame = frame.cut(notch)

if __name__ == "__main__":
    import os
    out = os.path.dirname(os.path.abspath(__file__))
    name = "SR-Pattcon-IF_frame"
    cq.exporters.export(frame, os.path.join(out, name + ".stl"), tolerance=0.01, angularTolerance=0.1)
    cq.exporters.export(frame, os.path.join(out, name + ".step"))
    bb = frame.val().BoundingBox()
    print("bbox", round(bb.xlen, 2), round(bb.ylen, 2), round(bb.zlen, 2),
          "PCB_TOP", round(PCB_TOP, 2), "valid", frame.val().isValid(),
          "vol cm3", round(frame.val().Volume() / 1000, 2))

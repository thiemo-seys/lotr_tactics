import importlib
import math
import os
import sys

from mathutils import Matrix, Quaternion

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from clips import fit, robed
from kit import (
    EYES,
    V,
    bone,
    box,
    ellipse,
    finish,
    frame,
    loft,
    material,
    mirror,
    nearest_on_polyline,
    part,
    path_rings,
    reset,
    strand,
    team_material,
    trim_material,
    tube,
)
from rig import Rig, hold, joint

legolas = importlib.import_module('legolas')
ringwraith = importlib.import_module('ringwraith')

ROBE = 0x5B4A5D
UNDERROBE = 0xB2AA9D
SILVER = 0xCBCCC8
HAIR = 0x2B2321
SKIN = 0xE2BFA1
LIPS = 0xC99A88
SHOES = 0x40363A
SOLE = 0x272125
STAFF_WOOD = 0xD4C7AC
LIGHT = 0xEFEEE6

M = legolas.M


def make_materials():
    M.update(
        team=team_material(),
        robe=material('robe', ROBE, roughness=0.9),
        underrobe=material('underrobe', UNDERROBE, roughness=0.9),
        silver=material('silver', SILVER, roughness=0.45, metallic=0.1),
        hair=material('hair', HAIR, roughness=0.75),
        skin=material('skin', SKIN, roughness=0.85),
        lips=material('lips', LIPS, roughness=0.8),
        eyes=material('eyes', EYES, roughness=0.6),
        shoes=material('shoes', SHOES, roughness=0.9),
        sole=material('sole', SOLE, roughness=0.95),
        wood=material('wood', STAFF_WOOD, roughness=0.7),
        light=material('light', LIGHT, roughness=0.6, emission=LIGHT, emission_strength=1.0),
        trim=trim_material(),
    )
    M['bodice'] = M['robe']


bend = legolas.bend
Shell = legolas.Shell
heading = legolas.heading


SHOE = [
    (0.0, [(0.046, -0.012), (0.038, 0.058), (0.012, -0.16)]),
    (0.014, [(0.047, -0.01), (0.039, 0.06), (0.013, -0.158)]),
    (0.042, [(0.045, 0.0), (0.037, 0.056), (0.014, -0.118)]),
    (0.07, [(0.041, 0.008), (0.034, 0.05), (0.013, -0.072)]),
]
SHOE_BANDS = [1, 0, 0]
FEET = [(V(-0.085, -0.115, 0), -8), (V(0.09, -0.13, 0), 10)]
HIP_Z, KNEE_Z, ANKLE_Z = 0.72, 0.4, 0.07


def shoes():
    for k, (at, yaw) in enumerate(FEET):
        s = 'r' if at.x < 0 else 'l'
        turn = Matrix.Rotation(math.radians(yaw), 3, 'Z')
        outlines = [(z, [side, heel, (-heel[0], heel[1]), (-side[0], side[1]), (-toe[0], toe[1]), toe])
                    for z, (side, heel, toe) in SHOE]
        rings = [[at + turn @ V(x, y, z) for x, y in ring] for z, ring in outlines]
        verts, faces, bands = loft(rings)
        faces.append(tuple(range(18, 24)))
        face_mats = [SHOE_BANDS[b] for b in bands] + [0]
        with bone(f'foot_{s}'):
            part(f'shoe-{k}', verts, faces, [M['shoes'], M['sole']], face_mats, inside=at + V(0, 0, 0.03))
        ankle = at + turn @ V(0, 0.01, ANKLE_Z)
        hip = V(at.x, 0.0, HIP_Z)
        joint(f'hip_{s}', hip)
        joint(f'knee_{s}', hip.lerp(ankle, (HIP_Z - KNEE_Z) / (HIP_Z - ANKLE_Z)) + V(0, -0.03, 0))
        joint(f'ankle_{s}', ankle)
        joint(f'toe_{s}', at + turn @ V(0, -0.15, 0.02))


N_ROBE = 17
EDGE = 4.0
HEM = (0.0, 0.262, 0.228, 0.024, 0.03, 30)
HEM_BAND = (0.04, 0.258, 0.224, 0.023, 0.029, 29.6)
SHIN = (0.22, 0.234, 0.2, 0.018, 0.022, 28)
KNEES = (0.42, 0.2, 0.166, 0.01, 0.015, 26)
KNEES_INSIDE = (0.33, 0.2, 0.166, 0.012, 0.0, 26.5)
THIGHS = (0.6, 0.166, 0.131, 0.005, 0.009, 22)
WAIST = (0.83, 0.13, 0.095, 0.0, 0.0, 18)
HEM_RISE = 0.012
ROBE_TOP, ROBE_FOOT = V(0, 0.01, 0.42), V(0, 0.024, 0.0)


def edged(level, rises=None):
    z, rx, ry, cy, fold, opening = level
    ring = ringwraith.cloak_ring(*level, n=N_ROBE, rises=rises)
    k = 1 - ringwraith.FOLD_VALLEY * fold / ry
    lift = rises[0] if rises else 0.0
    inner = [V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z + lift)
             for a in (math.radians(-90 + opening + EDGE), math.radians(270 - opening - EDGE))]
    return [ring[0], inner[0]] + ring[1:-1] + [inner[1], ring[-1]]


def robe_mats(bands, hem_bands=()):
    columns = N_ROBE + 1
    return [1 if k % columns in (0, columns - 1) or b in hem_bands else 0 for k, b in enumerate(bands)]


def robe():
    rises = [HEM_RISE if i % 2 == 0 else 0.0 for i in range(N_ROBE)]
    centred = ringwraith.around(V(0, 0, 0))
    behind = ringwraith.around(V(0, 0.1, 0))
    lower = [edged(HEM, rises), edged(HEM_BAND, rises), edged(SHIN), edged(KNEES)]
    upper = [edged(level) for level in (KNEES_INSIDE, KNEES, THIGHS, WAIST)]
    panel_low = [ringwraith.robe_ring(*level) for level in (HEM, HEM_BAND, SHIN, KNEES)]
    panel_high = [ringwraith.robe_ring(*level) for level in (KNEES_INSIDE, KNEES, THIGHS, WAIST)]
    with bone('robe'):
        verts, faces, bands = loft(lower, closed=False)
        part('robe-hem', verts, faces, [M['robe'], M['silver']], robe_mats(bands, (0,)), inside=centred)
        verts, faces, bands = loft(panel_low, closed=False)
        part('panel-hem', verts, faces, [M['underrobe'], M['silver']], [1 if b == 0 else 0 for b in bands],
             inside=behind)
    joint('robe_top', ROBE_TOP)
    joint('robe_foot', ROBE_FOOT)
    with bone('hips'):
        verts, faces, bands = loft(upper, closed=False)
        part('skirt', verts, faces, [M['robe'], M['silver']], robe_mats(bands), inside=centred)
        verts, faces, _ = loft(panel_high, closed=False)
        part('panel', verts, faces, M['underrobe'], inside=behind)
        girdle(Shell(verts, faces, V(0, 0, 0.7)))
    joint('pelvis', V(0, 0, 0.72))
    joint('waist', V(0, 0.0, 0.83))


GIRDLE = [(0.8, 0.143, 0.107, 0.0), (0.856, 0.137, 0.101, 0.0)]
GIRDLE_CLASP = V(0, -0.108, 0.829)
TAILS = [((0.012, 0.8), (0.03, 0.6), 0.011), ((-0.008, 0.8), (-0.02, 0.56), 0.011)]


def girdle(panel):
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in GIRDLE]
    verts, faces, _ = loft(rings)
    part('girdle', verts, faces, M['silver'], inside=lambda c: V(0, 0, c.z))
    for k, ((x0, z0), (x1, z1), w) in enumerate(TAILS):
        rows = []
        for t in (0.0, 0.5, 1.0):
            x, z = x0 + t * (x1 - x0), z0 + t * (z1 - z0)
            rows.append([panel.front(x - w, z, 0.004), panel.front(x + w, z, 0.004)])
        verts = rows[0] + rows[1] + rows[2] + [panel.front(x1, z1 - 0.03, 0.004)]
        faces = [(0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 6)]
        part(f'girdle-tail-{k}', verts, faces, M['silver'], outward=V(0, -1, 0))
    box('girdle-clasp', GIRDLE_CLASP, [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.012, 0.032, 0.028), M['trim'], 0.7)


CHEST = [
    (0.8, 0.124, 0.09, 0.0),
    (0.995, 0.172, 0.114, -0.006),
    (1.09, 0.182, 0.1, 0.004),
    (1.16, 0.066, 0.06, 0.008),
]


def chest():
    rings = [ellipse(0, cy, z, rx, ry, 12, 15) for z, rx, ry, cy in CHEST]
    verts, faces, _ = loft(rings)
    with bone('spine'):
        part('chest', verts, faces, M['bodice'], inside=lambda c: V(0, 0, c.z))


MANTLE = [
    (1.15, 1.215, 0.09, 0.084, 0.012, 0.0, 14),
    (1.09, 1.118, 0.236, 0.146, 0.008, 0.0, 22),
    (0.97, 0.95, 0.262, 0.174, 0.018, 0.016, 28),
    (0.735, 0.70, 0.272, 0.205, 0.03, 0.04, 32),
    (0.52, 0.39, 0.29, 0.236, 0.044, 0.056, 36),
]
MANTLE_SCALLOP = 0.02
CLASP = V(0, -0.084, 1.142)
CLASP_SIZE = (0.032, 0.036, 0.016)


def mantle():
    with bone('spine'):
        return mantle_and_clasp()


def mantle_edged(level, ring):
    front, back, rx, ry, cy, fold, opening = level
    k = 1 - ringwraith.FOLD_VALLEY * fold / ry
    inner = []
    for a in (math.radians(-90 + opening + EDGE), math.radians(270 - opening - EDGE)):
        z = front + (back - front) * (1 + math.sin(a)) / 2
        inner.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return [ring[0], inner[0]] + ring[1:-1] + [inner[1], ring[-1]]


def mantle_and_clasp():
    rings = [ringwraith.mantle_ring(*level) for level in MANTLE]
    rings[-1] = [p - V(0, 0, MANTLE_SCALLOP if i % 2 else 0.0) for i, p in enumerate(rings[-1])]
    rings = [mantle_edged(level, ring) for level, ring in zip(MANTLE, rings)]
    verts, faces, _ = loft(rings, closed=False)
    columns = ringwraith.N_MANTLE + 1
    face_mats = [1 if k % columns in (0, columns - 1) else 0 for k in range(len(faces))]
    part('mantle', verts, faces, [M['team'], M['silver']], face_mats, inside=lambda c: V(0, 0.01, c.z))
    brooch()
    return Shell(verts, faces, V(0, 0.01, 0.9))


def brooch():
    w, h, rise = CLASP_SIZE
    out = V(0, -1, 0.15).normalized()
    outer = [CLASP + V(0, 0, h), CLASP + V(w, 0, 0), CLASP - V(0, 0, h), CLASP - V(w, 0, 0)]
    inner = [CLASP.lerp(p, 0.5) + 0.6 * rise * out for p in outer]
    verts = outer + inner + [CLASP + rise * out]
    faces = [(i, (i + 1) % 4, 4 + (i + 1) % 4, 4 + i) for i in range(4)] + [(4 + i, 4 + (i + 1) % 4, 8) for i in range(4)]
    part('clasp', verts, faces, M['trim'], inside=CLASP - 0.01 * out)


HEAD = [
    (1.185, [(0, -0.106), (0.019, -0.099), (0.036, -0.074), (0.052, -0.036), (0.059, 0.016), (0.045, 0.048),
             (0, 0.058)]),
    (1.208, [(0, -0.126), (0.02, -0.12), (0.042, -0.1), (0.062, -0.052), (0.073, 0.024), (0.058, 0.066), (0, 0.08)]),
    (1.232, [(0, -0.123), (0.023, -0.118), (0.05, -0.099), (0.072, -0.048), (0.085, 0.032), (0.066, 0.08),
             (0, 0.094)]),
    (1.258, [(0, -0.131), (0.027, -0.121), (0.059, -0.1), (0.082, -0.045), (0.093, 0.04), (0.074, 0.09), (0, 0.105)]),
    (1.292, [(0, -0.135), (0.031, -0.122), (0.071, -0.099), (0.094, -0.041), (0.101, 0.046), (0.08, 0.097),
             (0, 0.113)]),
    (1.324, [(0, -0.137), (0.034, -0.126), (0.08, -0.102), (0.104, -0.037), (0.107, 0.05), (0.082, 0.101),
             (0, 0.117)]),
    (1.358, [(0, -0.136), (0.037, -0.118), (0.08, -0.1), (0.105, -0.033), (0.108, 0.052), (0.084, 0.104),
             (0, 0.12)]),
    (1.394, [(0, -0.137), (0.041, -0.13), (0.081, -0.106), (0.106, -0.031), (0.108, 0.054), (0.084, 0.106),
             (0, 0.121)]),
    (1.448, [(0, -0.123), (0.041, -0.115), (0.077, -0.092), (0.099, -0.027), (0.101, 0.05), (0.08, 0.098),
             (0, 0.114)]),
]
SKULL_TOP = V(0, 0.002, 1.49)
HEAD_CENTRE = V(0, 0.0, 1.34)
NECK = V(0, 0.008, 1.15)
CROWN = V(0, 0.004, 1.502)
JAW = {0, 1, 2, 3, 8, 9, 10, 11}
FACE = {0, 1, 2, 9, 10, 11}
SKIN_COLUMNS = [JAW] * 3 + [FACE] * 5

EYE = [(0.022, 1.359), (0.048, 1.37), (0.08, 1.364), (0.05, 1.349)]
BROW = [(0.016, 1.393, 0.013), (0.054, 1.4, 0.014), (0.098, 1.395, 0.01)]
BROW_LIFT = (0.009, 0.003)
LIP = [(-0.017, 1.251), (0.017, 1.251), (0.012, 1.242), (-0.012, 1.242)]
EAR = [V(0.1, -0.004, 1.308), V(0.116, 0.014, 1.298), V(0.128, 0.05, 1.35), V(0.166, 0.064, 1.456),
       V(0.12, 0.016, 1.394), V(0.102, -0.012, 1.365), V(0.11, 0.024, 1.34), V(0.098, 0.042, 1.342)]
EAR_FACES = [(0, 1, 6), (1, 2, 6), (2, 3, 6), (3, 4, 6), (4, 5, 6), (1, 2, 7), (2, 3, 7)]


def head(helm=None, ear_tip=None):
    with bone('head'):
        skull, shell = skull_shell()
        nose()
        eyes(shell)
        brows(shell)
        lips(shell)
        ears(ear_tip)
        tube('neck', V(0, 0.01, 1.10), V(0, -0.004, 1.26), [(0, 0.05), (1, 0.046)], M['skin'])
        cap = hair_cap(shell)
        temple_strands(shell)
        outer = Shell(skull[0] + cap[0], skull[1] + [tuple(i + len(skull[0]) for i in f) for f in cap[1]],
                      HEAD_CENTRE)
        (helm or circlet)(outer)
    joint('neck', NECK)
    joint('crown', CROWN)


def skull_shell():
    rings = [legolas.head_ring(z, half) for z, half in HEAD]
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    face_mats = [0 if k % n in SKIN_COLUMNS[b] else 1 for k, b in enumerate(bands)]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(SKULL_TOP)
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    face_mats += [1] * n
    part('skull', verts, faces, [M['skin'], M['hair']], face_mats, inside=V(0, 0.0, 1.32))
    return (verts, faces), Shell(verts, faces, HEAD_CENTRE)


def nose():
    top, bridge, tip, under = V(0, -0.139, 1.374), V(0, -0.152, 1.33), V(0, -0.168, 1.29), V(0, -0.146, 1.279)
    wing, cheek = V(0.019, -0.137, 1.283), V(0.013, -0.139, 1.338)
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.32))


def eyes(shell):
    for s in (-1, 1):
        corners = [shell.front(s * x, z) for x, z in EYE]
        part(f'eye-{s}', corners, [(0, 1, 2, 3)], M['eyes'], outward=V(0, -1, 0))


def brows(shell):
    for s in (-1, 1):
        top = [shell.front(s * x, z + h / 2, BROW_LIFT[0]) for x, z, h in BROW]
        low = [shell.front(s * x, z - h / 2, BROW_LIFT[1]) for x, z, h in BROW]
        part(f'brow-{s}', top + low[::-1], [(0, 1, 4, 5), (1, 2, 3, 4)], M['hair'], outward=V(0, -1, 0.3))


def lips(shell):
    part('lips', [shell.front(x, z, 0.002) for x, z in LIP], [(0, 1, 2, 3)], M['lips'], outward=V(0, -1, 0))


def ears(tip=None):
    shape = EAR[:3] + [tip or EAR[3]] + EAR[4:]
    for s in (-1, 1):
        verts = [V(s * p.x, p.y, p.z) for p in shape]
        part(f'ear-{s}', verts, EAR_FACES, M['skin'], inside=V(0, 0.01, 1.34))


HAIRLINE = [(0, 40), (22, 37), (44, 28), (62, 8), (80, -44), (118, -40), (152, -32), (180, -28)]
CAP_LEVELS = [(0.0, 0.007), (0.42, 0.013), (0.76, 0.015)]
CAP_RIDGE, CAP_TIPS = 0.005, 7
PARTING = 0.006


def hair_cap(shell):
    edge = legolas.around_head(HAIRLINE)
    rings = []
    for share, lift in CAP_LEVELS:
        ring = []
        for k, (phi, low) in enumerate(edge):
            el = low + share * (90 - low)
            if share == 0 and k % 2 and abs(phi) > 100:
                el -= CAP_TIPS
            ridge = CAP_RIDGE if share and k % 2 else 0.0
            parting = PARTING if share and k == 0 else 0.0
            ring.append(shell.out(phi, el, lift + ridge - parting))
        rings.append(ring)
    n = len(edge)
    verts, faces, _ = loft(rings)
    last = (len(rings) - 1) * n
    verts.append(shell.out(0, 90, CAP_LEVELS[-1][1]))
    faces += [(last + i, last + (i + 1) % n, len(verts) - 1) for i in range(n)]
    part('hair-cap', verts, faces, M['hair'], inside=HEAD_CENTRE)
    return verts, faces


TEMPLE_STRANDS = [((44, 30), (96, -40), 0.018), ((58, 16), (104, -52), 0.02)]


def temple_strands(shell):
    for s in (-1, 1):
        for k, ((phi0, el0), (phi1, el1), width) in enumerate(TEMPLE_STRANDS):
            root = shell.out(s * phi0, el0, 0.01)
            tip = shell.out(s * phi1, el1, 0.018)
            out = heading(s * (phi0 + phi1) / 2, (el0 + el1) / 2)
            strand(f'strand-{s}-{k}', root, tip, width, out, M['hair'], bulge=0.006, ridge=0.006)


CIRCLET = [(0, 32, 41), (22.5, 31, 39.5), (45, 28.5, 36.5), (67.5, 25.5, 33.5), (90, 23, 31), (112.5, 21, 29),
           (135, 20, 28), (157.5, 19.5, 27.5), (180, 19.5, 27.5)]
CIRCLET_LIFT = 0.007


def circlet(outer):
    phis = [phi for phi, _, _ in CIRCLET] + [-phi for phi, _, _ in reversed(CIRCLET[1:-1])]
    lows = [low for _, low, _ in CIRCLET] + [low for _, low, _ in reversed(CIRCLET[1:-1])]
    highs = [high for _, _, high in CIRCLET] + [high for _, _, high in reversed(CIRCLET[1:-1])]
    rings = [[outer.out(phi, el, CIRCLET_LIFT) for phi, el in zip(phis, row)] for row in (lows, highs)]
    verts, faces, _ = loft(rings)
    part('circlet', verts, faces, M['silver'], inside=HEAD_CENTRE)
    base = outer.out(0, CIRCLET[0][1] - 6, CIRCLET_LIFT + 0.006)
    tip = outer.out(0, CIRCLET[0][2] + 20, CIRCLET_LIFT + 0.006)
    legolas.leaf('circlet-leaf', base, tip, heading(0, 34), 0.023, M['silver'], lift=0.002, rib=0.009, fold=0.2)


FALL_ROWS = [
    (1.32, [(0.104, 0.045), (0.082, 0.09), (0.044, 0.116), (0.0, 0.126)]),
    (1.18, [(0.128, 0.066), (0.1, 0.104), (0.054, 0.13), (0.0, 0.14)]),
]
FALL_LOW = [(1.05, 0.122), (0.93, 0.114), (0.82, 0.1), (0.75, 0.084)]
FALL_LIFT = 0.012
FALL_ENDS = [0.0, 0.026, -0.008, 0.03]
HAIR_CLASP_Z = 1.0
BACK_STRANDS = [(-0.05, 1.16, -0.064, 0.8, 0.02), (0.012, 1.17, 0.02, 0.78, 0.022), (0.07, 1.15, 0.08, 0.84, 0.02)]


def hair_fall(back):
    rows = []
    for z, half in FALL_ROWS:
        left = [V(x, y, z) for x, y in half]
        rows.append(left + [mirror(p) for p in reversed(left[:-1])])
    for k, (z, half) in enumerate(FALL_LOW):
        last = k == len(FALL_LOW) - 1
        row = []
        for i, u in enumerate((1, 0.62, 0.3, 0, -0.3, -0.62, -1)):
            ridge = 0.006 if i % 2 else 0.0
            drop = FALL_ENDS[min(i, 6 - i)] if last else 0.0
            p = back.above(V(u * half, 0, z - drop), V(0, 1, 0), FALL_LIFT + ridge + 0.01 * (1 - u * u))
            row.append(p)
        rows.append(row)
    verts, faces, _ = loft(rows, closed=False)
    with bone('spine', follows=lambda p: 'head' if p.z > 1.25 else None):
        part('hair-fall', verts, faces, M['hair'], inside=lambda c: V(0, 0, c.z))
    hair_shell = Shell(verts, faces, V(0, 0, 1.0))
    with bone('spine'):
        for k, (x0, z0, x1, z1, width) in enumerate(BACK_STRANDS):
            root = hair_shell.above(V(x0, 0, z0), V(0, 1, 0), 0.004)
            tip = hair_shell.above(V(x1, 0, z1), V(0, 1, 0), 0.004)
            strand(f'back-strand-{k}', root, tip, width, V(0, 1, 0), M['hair'], bulge=0.008, ridge=0.006)
    centre = hair_shell.above(V(0, 0, HAIR_CLASP_Z), V(0, 1, 0), 0.002)
    below = hair_shell.above(V(0, 0, HAIR_CLASP_Z - 0.05), V(0, 1, 0), 0.002)
    down = (below - centre).normalized()
    out = down.cross(V(1, 0, 0)).normalized()
    if out.y < 0:
        out = -out
    up = V(1, 0, 0).cross(out)
    with bone('spine'):
        box('hair-clasp', centre + 0.008 * out, [out, V(1, 0, 0), up], (0.01, 0.064, 0.018), M['trim'], 0.8)


UPPER_ARM, FOREARM = 0.27, 0.245
R_SHOULDER, L_SHOULDER = V(-0.17, 0.0, 1.075), V(0.17, 0.0, 1.075)
SLEEVE_FOLD = 0.1
N_SLEEVE = 8
DRAPE = V(0.01, 0.03, -0.2)
DRAPE_RADII = [0.064, 0.074, 0.104, 0.11]
SLEEVE_BAND = 0.03


def folded(rings, points):
    return [[c + (1 + SLEEVE_FOLD * (i % 2)) * (p - c) for i, p in enumerate(ring)] for ring, c in zip(rings, points)]


def right_arm(hand=None):
    open_at = V(-0.36, -0.12, 1.29)
    along = V(-0.1, 0.05, 1.0).normalized()
    wrist = open_at - 0.065 * along
    elbow = bend(R_SHOULDER, wrist, UPPER_ARM, FOREARM, (R_SHOULDER + wrist) / 2 + V(-0.25, 0.1, -0.3))
    hang = elbow + DRAPE
    points = [R_SHOULDER, elbow, hang - SLEEVE_BAND * DRAPE.normalized(), hang]
    rings = folded(ringwraith.limb_rings(points, DRAPE_RADII, n=N_SLEEVE, phase=22.5), points)
    verts, faces, bands = loft(rings)
    with bone('upper_arm_r'):
        part('sleeve-right', verts, faces, [M['robe'], M['silver']], [1 if b == 2 else 0 for b in bands],
             inside=nearest_on_polyline(points))
    with bone('forearm_r'):
        tube('forearm-right', elbow, wrist, [(-0.1, 0.052), (0.8, 0.045), (0.8, 0.048), (0.94, 0.047)],
             [M['underrobe'], M['silver']], [0, 0, 1])
    palm = V(0, -1, 0.1)
    fingers = wrist + 0.155 * along
    with bone('hand_r'):
        (hand or open_hand)(wrist, along, palm, elbow)
    joint('shoulder_r', R_SHOULDER)
    joint('elbow_r', elbow)
    joint('wrist_r', wrist)
    joint('fist_r', fingers)
    hold('r', wrist, fingers, fingers + palm)


PALM = [(0.0, 0.03, 0.016), (0.045, 0.04, 0.018), (0.086, 0.043, 0.013)]
FINGERS = [(0.031, 0.066, 7.0), (0.011, 0.072, 2.0), (-0.011, 0.069, -3.0), (-0.03, 0.056, -9.0)]
FINGER_RADII = [0.0105, 0.0099, 0.0093, 0.0]
FINGER_CURL = 12.0
THUMB = [(0.022, 0.03, 0.004), (0.05, 0.058, -0.004), (0.072, 0.073, -0.012)]


def open_hand(wrist, along, palm, _elbow):
    palm = (palm - palm.dot(along) * along).normalized()
    across = along.cross(palm)
    rings = []
    for t, w, h in PALM:
        c = wrist + t * along
        rings.append([c + w * across + h * palm, c - w * across + h * palm, c - w * across - h * palm,
                      c + w * across - h * palm])
    verts, faces, _ = loft(rings)
    faces.append((8, 9, 10, 11))
    part('palm-right', verts, faces, M['skin'], inside=nearest_on_polyline([wrist, wrist + 0.1 * along]))
    knuckles = wrist + PALM[-1][0] * along
    for k, (offset, length, splay) in enumerate(FINGERS):
        way = Quaternion(palm, math.radians(-splay)) @ along
        curl = Quaternion(across, math.radians(-FINGER_CURL)) @ way
        root = knuckles - 0.008 * along + offset * across
        joint_at = root + 0.5 * length * way
        near = joint_at + 0.44 * length * curl
        points = [root, joint_at, near, near + 0.06 * length * curl]
        ringwraith.limb(f'finger-{k}', points, FINGER_RADII, M['skin'], n=4, phase=45)
    points = [wrist + t * along + a * across + p * palm for t, a, p in THUMB]
    points.append(points[-1] + 0.012 * (points[-1] - points[-2]).normalized())
    ringwraith.limb('thumb-right', points, [0.0125, 0.011, 0.0095, 0.0], M['skin'], n=4, phase=45)


STAFF_GRIP = V(0.335, -0.16, 0.93)
STAFF_UP = V(0.05, 0.012, 1.0).normalized()
LEFT_CUFF = [0.066, 0.072, 0.08, 0.114, 0.12]
CUFF_DROP = 0.09
ELBOW_OVERLAP = 0.03


def left_arm():
    fist = STAFF_GRIP
    elbow_guess = (L_SHOULDER + fist) / 2 + V(0.12, 0.2, -0.3)
    wrist = fist - 0.05 * (fist - elbow_guess).normalized()
    elbow = bend(L_SHOULDER, wrist, UPPER_ARM, FOREARM, elbow_guess)
    ahead = (wrist - elbow).normalized()
    cuff = wrist - 0.01 * ahead
    middle = elbow.lerp(cuff, 0.5)
    points = [L_SHOULDER, elbow, middle, cuff - SLEEVE_BAND * ahead, cuff]
    rings = folded(ringwraith.limb_rings(points, LEFT_CUFF, n=N_SLEEVE, phase=22.5), points)
    for k in (3, 4):
        rings[k] = [p + V(0, 0, -CUFF_DROP * max(0.0, (cuff.z - p.z) / 0.12)) for p in rings[k]]
    upper = [rings[0], [p + ELBOW_OVERLAP / (elbow - L_SHOULDER).length * (p - q) for p, q in zip(rings[1], rings[0])]]
    lower = [[p + ELBOW_OVERLAP / (middle - elbow).length * (p - q) for p, q in zip(rings[1], rings[2])]] + rings[2:]
    with bone('upper_arm_l'):
        verts, faces, _ = loft(upper)
        part('sleeve-left', verts, faces, M['robe'], inside=nearest_on_polyline(points[:2]))
    with bone('forearm_l'):
        verts, faces, bands = loft(lower)
        part('cuff-left', verts, faces, [M['robe'], M['silver']], [1 if b == 2 else 0 for b in bands],
             inside=nearest_on_polyline(points[1:]))
        tube('inner-sleeve-left', middle, wrist + 0.012 * ahead, [(0, 0.05), (1, 0.04)], M['underrobe'])
    with bone('hand_l'):
        legolas.hand('left', fist, STAFF_UP, wrist - elbow, V(-1, 0, 0))
    joint('shoulder_l', L_SHOULDER)
    joint('elbow_l', elbow)
    joint('wrist_l', wrist)
    joint('fist_l', fist)


SHAFT = 0.70
PETAL = [(0.05, 0.042, 0.048), (0.1, 0.046, 0.038), (0.15, 0.016, 0.0)]
RIB = 0.012
BUDS = (0.02, 0.085, 0.017, 0.5)
CRYSTAL = [(-0.075, 0.0), (0.0, 0.038), (0.05, 0.031), (0.13, 0.0)]


def staff():
    with bone('hand_l'):
        top = staff_parts()
    hold('l', STAFF_GRIP, top, top + V(0, -0.1, 0))


def staff_parts():
    up = STAFF_UP
    foot = STAFF_GRIP - (STAFF_GRIP.z / up.z) * up
    top = STAFF_GRIP + SHAFT * up
    points = [top, STAFF_GRIP, foot]
    rings = path_rings(points, [0.016, 0.021, 0.017], n=6, level_end=True)
    verts, faces, _ = loft(rings)
    faces.append(tuple(range(12, 18)))
    part('staff', verts, faces, M['wood'], inside=nearest_on_polyline(points))
    tube('staff-band', top - 0.08 * up, top - 0.026 * up, [(0, 0.0215), (0.5, 0.024), (1, 0.0215)], M['trim'], n=6,
         phase=30)
    tube('ferrule', foot + 0.003 * up, foot + 0.08 * up, [(0, 0.02), (1, 0.0225)], M['trim'], n=6, phase=30)

    cup = top + 0.055 * up
    tube('cup', top - 0.015 * up, cup, [(0, 0.019), (0.45, 0.024), (1, 0.036)], M['silver'], n=6)
    u, v = frame(up)
    for k in range(4):
        a = math.radians(45 + 90 * k)
        out = math.cos(a) * u + math.sin(a) * v
        petal(f'leaf-{k}', cup + 0.024 * out - 0.012 * up, out)
        a = math.radians(90 * k)
        out = math.cos(a) * u + math.sin(a) * v
        at, length, width, splay = BUDS
        base = cup + at * out - 0.006 * up
        tip = base + length * (up + splay * out).normalized()
        legolas.leaf(f'bud-{k}', base, tip, (out - splay * up).normalized(), width, M['silver'], lift=0.0, rib=0.005,
                     fold=0.3)

    c = cup + 0.06 * up
    rings = [[c + t * up + r * (math.cos(a) * u + math.sin(a) * v) for a in (math.tau * i / 6 for i in range(6))]
             for t, r in CRYSTAL[1:3]]
    verts, faces, _ = loft(rings)
    verts += [c + CRYSTAL[0][0] * up, c + CRYSTAL[-1][0] * up]
    faces += [(i, (i + 1) % 6, 12) for i in range(6)] + [(6 + i, 6 + (i + 1) % 6, 13) for i in range(6)]
    part('light', verts, faces, M['light'], inside=c)
    return c + CRYSTAL[-1][0] * up


def petal(name, base, out):
    up = STAFF_UP
    side = up.cross(out).normalized()
    (h1, o1, w1), (h2, o2, w2), (h3, o3, _) = PETAL
    a1, a2 = base + h1 * up + o1 * out, base + h2 * up + o2 * out
    verts = [base, a1 + w1 * side, a1 + RIB * out, a1 - w1 * side, a2 + w2 * side, a2 + RIB * out,
             a2 - w2 * side, base + h3 * up + o3 * out]
    faces = [(0, 1, 2), (0, 2, 3), (1, 4, 5, 2), (2, 5, 6, 3), (4, 7, 5), (5, 7, 6)]
    part(name, verts, faces, M['silver'], outward=out)


CLIPS = robed(fit({
    'move': ('run', {'heavy': 0.1, 'stride': 0.42, 'lift': 0.32, 'lean': 6.0}),
    'attack': ('bolt', {}),
    'cast': ('plant', {}),
    'stun': ('dazed', {'low': 0.5}),
    'death': ('knees', {}),
}, pole='l', free=('cast',)))


def build(sword=None, helm=None, ear_tip=None, hand=None, mail=None, tabard=None):
    reset()
    make_materials()
    if mail is not None:
        M['underrobe'] = M['bodice'] = mail()
    shoes()
    robe()
    chest()
    back = mantle()
    head(helm, ear_tip)
    hair_fall(back)
    right_arm(hand)
    left_arm()
    staff()
    if tabard is not None:
        tabard()
    if sword is not None:
        sword()
    return Rig(bones={'robe': ('root', 'robe_top', 'robe_foot')}, clips=CLIPS)


def main():
    finish('elrond', rig=build())


if __name__ == '__main__':
    main()

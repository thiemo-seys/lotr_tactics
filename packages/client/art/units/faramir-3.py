import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from character.book.balin import hung
from character.book.faramir import CLOAK_SWING, steward
from kit import (
    BOOK_BUDGET,
    V,
    bone,
    cone,
    finish,
    flat,
    loft,
    material,
    mirror,
    on_surface,
    part,
    strand,
    tube,
)
from rig import hold, joint

faramir = importlib.import_module('faramir')
M = faramir.M

SABLE = 0x2B2B30
SILVER = 0xC4C8CC
MITHRIL = 0xE3E5E7
ROD = 0xEDEAE2


def make_materials():
    M.update(
        sable=material('sable', SABLE, roughness=0.9),
        silver=material('silver', SILVER, roughness=0.5, metallic=0.1),
        mithril=material('mithril', MITHRIL, roughness=0.45, metallic=0.1),
        rod=material('rod', ROD, roughness=0.6),
    )


STEWARD = faramir.Stance(0, 0, 0, {
    'right': (V(-0.082, 0.0, 0.675), V(-0.13, 0.03, 0.09), -14),
    'left': (V(0.082, 0.0, 0.675), V(0.13, -0.03, 0.09), 10),
})

SURCOAT = [
    (0.735, 0.172, 0.132, -0.004, 4, 0.0),
    (0.64, 0.206, 0.16, -0.006, 5, 0.006),
    (0.51, 0.232, 0.192, -0.01, 7, 0.014),
    (0.41, 0.246, 0.212, -0.012, 9, 0.02),
    (0.37, 0.25, 0.22, -0.012, 10, 0.022),
]
SURCOAT_BANDS = [0, 0, 0, 1]

TREE_TRUNK = [(-0.2, 0.0), (0.2, 0.0), (0.05, 0.12), (0.045, 0.44), (-0.045, 0.44), (-0.05, 0.12)]
TREE_HUB = (0.0, 0.66)


def _boughs(centres=(-4, 45, 90, 135, 184), half=10, notch=0.78):
    points = []
    for k, c in enumerate(centres):
        points += [(c - half, 1.0), (c + half, 1.0)]
        if k < len(centres) - 1:
            points.append(((c + centres[k + 1]) / 2, notch))
    return [(0.5 * r * math.cos(math.radians(a)), 0.66 + 0.34 * r * math.sin(math.radians(a))) for a, r in points]


TREE_CROWN = _boughs()
TREE_POINTS = TREE_TRUNK + [TREE_HUB] + TREE_CROWN
_OUTLINE = list(range(7, 7 + len(TREE_CROWN))) + [4, 3]
TREE_FACES = [(0, 1, 2, 5), (5, 2, 3, 4)] + [(6, a, b) for a, b in zip(_OUTLINE, _OUTLINE[1:] + _OUTLINE[:1])]
TREE_AT, TREE_SIZE = (0.0, 0.768), (0.09, 0.098)

LONG_CLOAK = [
    (0.94, 0.94, 0.272, 0.18, 0.02, 24, 0.0),
    (0.74, 0.76, 0.292, 0.208, 0.018, 18, 0.02),
    (0.52, 0.56, 0.318, 0.246, 0.02, 12, 0.034),
    (0.25, 0.3, 0.346, 0.286, 0.028, 7, 0.05),
]
N_LONG = 13
CLOAK_FOLD, CLOAK_FOOT = V(0, 0.16, 0.7), V(0, 0.31, 0.25)
QUIVER_MOUTH, QUIVER_FOOT = V(-0.06, 0.15, 1.0), V(0.0, 0.05, 0.36)

HOOD = [
    (V(0, 0.19, 1.105), V(0.14, 0.07, 1.075), 2.0),
    (V(0, 0.25, 1.065), V(0.15, 0.08, 1.065), 2.0),
    (V(0, 0.3, 1.095), V(0.165, 0.1, 1.08), 2.0),
    (V(0, 0.318, 1.044), V(0.19, 0.13, 1.05), 1.7),
    (V(0, 0.318, 0.95), V(0.215, 0.19, 0.948), 1.6),
    (V(0, 0.29, 0.852), V(0.14, 0.235, 0.866), 1.5),
]
HOOD_PEAK = V(0, 0.265, 0.74)
HOOD_LINED = 2
HOOD_SEAM = 0.016


def garb():
    make_materials()
    with bone('hips'):
        faramir.skirt('surcoat', SURCOAT, [M['sable'], M['silver']], SURCOAT_BANDS)
        faramir.belt()
    with bone('spine'):
        faramir.chest(M['sable'])
        tree()
        hood()
    faramir.cloak()
    with bone('spine', follows=lambda p: 'cape' if p.z < CLOAK_FOLD.z else None):
        long_cloak()
    z, _, _, cy = faramir.INSIDE_BELT
    for name, at in (('pelvis', V(0, 0, 0.64)), ('waist', V(0, cy, z)), ('cape_top', CLOAK_FOLD), ('cape_hem', CLOAK_FOOT),
                     ('quiver_mouth', QUIVER_MOUTH), ('quiver_foot', QUIVER_FOOT)):
        joint(name, at)


def slung_garb():
    garb()
    rod(SLUNG_FOOT, SLUNG_UP)


def tree():
    lo, hi = faramir.chest_rings()[:2]
    i = int((270 - faramir.CHEST_PHASE) / (360 / faramir.N_CHEST))
    a, b, c, d = lo[i], lo[i + 1], hi[i + 1], hi[i]
    normal = (b - a).cross(d - a).normalized()
    if normal.y > 0:
        normal = -normal
    plate = [(a, b, c), (a, c, d)]
    (tx, tz), (tw, th) = TREE_AT, TREE_SIZE
    placed = []
    for u, v in TREE_POINTS:
        x, z = tx + tw * u, tz + th * v
        placed.append(V(x, on_surface(plate, x, z), z))
    flat('tree', placed, TREE_FACES, M['mithril'], normal, 0.003)


def long_cloak():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(LONG_CLOAK):
        ring = []
        for i in range(N_LONG):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_LONG - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(LONG_CLOAK) - 1:
                z -= 0.012 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)
    part('long-cloak', verts, faces, M['team'], inside=lambda c: V(0, 0, c.z))


def hood():
    rings = []
    for k, (centre, end, q) in enumerate(HOOD):
        ring = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            p = V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w)
            if i == 3 and k > HOOD_LINED:
                p.y += HOOD_SEAM
            ring.append(p)
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(HOOD_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood', verts, faces, [M['team'], M['lining']], face_mats, inside=V(0, 0.16, 0.98))


NOSE = [V(0, -0.15, 1.252), V(0, -0.165, 1.222), V(0, -0.177, 1.19), V(0, -0.153, 1.173),
        V(0.025, -0.147, 1.181), V(0.017, -0.149, 1.234)]
MOUTH = [(-0.031, 1.13), (0.0, 1.133), (0.031, 1.13), (0.024, 1.124), (0.0, 1.126), (-0.024, 1.124)]
CAP = [
    [(0, -0.138, 1.338), (0.07, -0.125, 1.33), (0.128, -0.082, 1.302), (0.154, 0.0, 1.282), (0.144, 0.08, 1.266),
     (0.1, 0.13, 1.256), (0, 0.15, 1.25)],
    [(0, -0.1, 1.402), (0.07, -0.088, 1.398), (0.113, -0.046, 1.391), (0.132, 0.01, 1.386), (0.121, 0.068, 1.379),
     (0.08, 0.108, 1.373), (0, 0.12, 1.369)],
]
CROWN_TOP = V(0, 0.004, 1.438)
FALL = (50, 13, 0.04, [
    (1.29, 0.158, 0.154, 0.012, 0.0, 0.0),
    (1.17, 0.17, 0.164, 0.02, 0.014, 0.0),
    (1.065, 0.168, 0.16, 0.03, 0.01, 0.04),
])
LAYER = (66, 15, 0.03, [
    (1.392, 0.108, 0.098, 0.01, 0.0, 0.0),
    (1.3, 0.172, 0.168, 0.012, 0.012, 0.0),
    (1.185, 0.196, 0.19, 0.022, 0.012, 0.034),
])
LOOSE = [
    (V(0.124, -0.082, 1.33), V(0.138, -0.076, 1.08), 0.024, V(1, -0.7, 0), 0.01),
    (V(-0.124, -0.082, 1.33), V(-0.14, -0.072, 1.09), 0.024, V(-1, -0.7, 0), 0.01),
    (V(0.16, 0.05, 1.31), V(0.188, 0.07, 1.05), 0.03, V(1, 0.2, 0), 0.024),
    (V(-0.16, 0.05, 1.31), V(-0.19, 0.074, 1.06), 0.03, V(-1, 0.2, 0), 0.024),
    (V(0.07, 0.17, 1.32), V(0.09, 0.21, 1.035), 0.032, V(0.3, 1, 0), 0.026),
    (V(-0.05, 0.175, 1.32), V(-0.064, 0.214, 1.04), 0.032, V(-0.2, 1, 0), 0.026),
]
SCARF = [
    [(0, -0.118, 0.975), (0.06, -0.106, 0.98), (0.1, -0.06, 0.99), (0.114, 0.0, 1.0), (0.104, 0.06, 1.01),
     (0.07, 0.1, 1.018), (0, 0.112, 1.022)],
    [(0, -0.134, 1.012), (0.072, -0.12, 1.02), (0.12, -0.066, 1.03), (0.13, 0.0, 1.04), (0.118, 0.066, 1.048),
     (0.078, 0.112, 1.054), (0, 0.126, 1.056)],
    [(0, -0.122, 1.046), (0.064, -0.11, 1.054), (0.1, -0.064, 1.066), (0.108, 0.0, 1.078), (0.098, 0.058, 1.086),
     (0.064, 0.094, 1.09), (0, 0.104, 1.092)],
]


def bare():
    nose()
    mouth()
    cap()
    fall()
    neck()
    scarf()


def nose():
    top, bridge, tip, under, wing, cheek = NOSE
    verts = [top, bridge, tip, under, wing, cheek, mirror(wing), mirror(cheek)]
    faces = [(0, 5, 1), (5, 4, 1), (1, 4, 2), (4, 3, 2), (0, 1, 7), (7, 1, 6), (1, 2, 6), (6, 2, 3)]
    part('nose', verts, faces, M['skin'], inside=V(0, -0.1, 1.22))


def mouth():
    rows = [faramir.face_row(z, half) for z, half in faramir.FACE[-1:] + faramir.BARE]
    lips = faramir.surface(rows)
    verts = [V(x, on_surface(lips, x, z) - 0.002, z) for x, z in MOUTH]
    part('mouth', verts, [(0, 1, 4, 5), (1, 2, 3, 4)], M['eyes'], outward=V(0, -1, 0))


def cap():
    rings = [faramir.hood_ring(half) for half in CAP]
    n = len(rings[0])
    verts, faces, _ = loft(rings)
    verts.append(CROWN_TOP)
    faces += [(n + i, n + (i + 1) % n, len(verts) - 1) for i in range(n)]
    part('hair-cap', verts, faces, M['hair'], inside=V(0, 0.0, 1.3))


def hair_ring(z, rx, ry, cy, ridge, ragged, opening, n, rise):
    ring = []
    for i in range(n):
        phi = math.radians(opening + (360 - 2 * opening) * i / (n - 1))
        out = 1 + (ridge / rx if i % 2 else -0.3 * ridge / rx)
        tip = (ragged * (0.6 + 0.4 * ((i * 7) % 5) / 4) if i % 2 else -0.25 * ragged) if ragged else 0.0
        lift = rise * max(0.0, -math.cos(phi)) ** 2
        ring.append(V(out * rx * math.sin(phi), cy - out * ry * math.cos(phi), z - tip + lift))
    return ring


def hair_layer(name, spec):
    opening, n, rise, levels = spec
    last = len(levels) - 1
    rings = [hair_ring(*level, opening, n, rise if k == last else 0.0) for k, level in enumerate(levels)]
    verts, faces, _ = loft(rings, closed=False)
    part(name, verts, faces, M['hair'], inside=lambda c: V(0, 0.01, min(c.z, 1.3)))


def fall():
    hair_layer('hair-fall', FALL)
    hair_layer('hair-layer', LAYER)
    for k, (root, tip, width, out, bulge) in enumerate(LOOSE):
        strand(f'loose-lock-{k}', root, tip, width, out, M['hair'], bulge=bulge)


def neck():
    tube('neck', V(0, 0.012, 0.98), V(0, 0.004, 1.09), [(0, 0.062), (1, 0.058)], M['skin'])


def scarf():
    verts, faces, _ = loft([faramir.hood_ring(half) for half in SCARF])
    part('scarf', verts, faces, M['mask'], inside=lambda c: V(0, 0.005, c.z))


BOW_FIST = V(0.46, -0.2, 0.78)
BOW_UP = V(0.04, 0.0, 1.0).normalized()
STRING_SIDE = V(-0.96, 0.28, 0.0).normalized()
ROD_FIST = V(-0.36, -0.22, 0.93)
ROD_UP = V(-0.06, -0.035, 1.0).normalized()
ROD_BELOW, ROD_ABOVE = 0.3, 0.72
SLUNG_FOOT = V(-0.13, 0.205, 0.47)
SLUNG_UP = (V(0.36, 0.215, 1.4) - SLUNG_FOOT).normalized()


def hands():
    left = faramir.SHOULDER
    reach = (BOW_FIST - left).normalized()
    wrist = BOW_FIST - 0.05 * reach
    elbow = faramir.bend(left, wrist, faramir.UPPER_ARM, faramir.FOREARM, left + V(0.12, 0.25, -0.6))
    faramir.arm('left', left, elbow, wrist, BOW_FIST)
    with bone('hand_l'):
        faramir.hand('left', BOW_FIST, BOW_UP, wrist - elbow, V(-1, 0, 0))
        centres = faramir.stave(BOW_FIST, BOW_UP, STRING_SIDE)
    hold('l', BOW_FIST, centres[-1], BOW_FIST - STRING_SIDE)

    right = mirror(faramir.SHOULDER)
    reach = (ROD_FIST - right).normalized()
    wrist = ROD_FIST - 0.05 * reach
    elbow = faramir.bend(right, wrist, faramir.UPPER_ARM, faramir.FOREARM, right + V(-0.25, 0.1, -0.6))
    faramir.arm('right', right, elbow, wrist, ROD_FIST)
    with bone('hand_r'):
        faramir.hand('right', ROD_FIST, ROD_UP, wrist - elbow, V(1, 0, 0))
    rod(ROD_FIST - ROD_BELOW * ROD_UP, ROD_UP)


def rod(foot, up):
    top = foot + (ROD_BELOW + ROD_ABOVE) * up
    with bone('rod'):
        tube('rod', foot, top, [(0, 0.018), (1, 0.019)], M['rod'], n=6)
        cone('rod-foot', foot + 0.02 * up, foot - 0.016 * up, 0.022, M['trim'], n=6, back='cap')
        tube('rod-collar', top - 0.03 * up, top + 0.012 * up, [(0, 0.024), (1, 0.026)], M['trim'], n=6)
        cone('rod-knob', top + 0.03 * up, top + 0.085 * up, 0.036, M['trim'], n=6, back=top + 0.008 * up)
    joint('rod_foot', foot)
    joint('rod_top', top)


def main():
    moment = stance(lambda: faramir.build(stance=STEWARD, garb=garb, bare=bare, hands=hands))
    rig = faramir.build(garb=slung_garb, bare=bare)
    rig.bones.update(cape=('spine', 'cape_top', 'cape_hem'), rod=('spine', 'rod_foot', 'rod_top'))
    rig.specs = hung(rig.specs, CLOAK_SWING)
    finish('faramir-3', budget=BOOK_BUDGET, rig=rig.booked(moment, adjust=steward))


if __name__ == '__main__':
    main()

import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from character.book.balin import hung
from character.book.dain import CLOAK_SWING, perching
from kit import BOOK_BUDGET, V, bent_tube, bone, cone, ellipse, finish, loft, material, part, strand
from rig import joint

dain = importlib.import_module('dain')
M = dain.M

RAVEN = 0x232326
BEAK = 0x4A4744

R_ELBOW, L_ELBOW = V(-0.385, -0.12, 0.47), V(0.49, -0.02, 0.76)
R_FIST, L_FIST = V(-0.10, -0.32, 0.50), V(0.31, -0.10, 1.0)
HAFT = (L_FIST - R_FIST).normalized()
RAISED = (R_ELBOW, L_ELBOW, R_FIST, HAFT, (L_FIST - R_FIST).length, 1.0, -0.1, -5)
SHIELD_AT = V(0.0, 0.335, 0.665)

N_CROWN = 10
CROWN = [(0.99, 0.178, 0.19), (1.008, 0.186, 0.198), (1.068, 0.198, 0.208)]
CROWN_Y = 0.006
PEAKS = [0.15, 0.07, 0.1, 0.07, 0.1, 0.07, 0.1, 0.07, 0.1, 0.07]

CLOAK = [
    (0.765, 0.25, 0.215, 0.03, 26, 0.0),
    (0.6, 0.33, 0.262, 0.035, 16, 0.016),
    (0.4, 0.352, 0.29, 0.035, 6, 0.026),
    (0.06, 0.39, 0.37, 0.035, -4, 0.04),
]
N_CLOAK = 13
CLOAK_HEM = 0.018
CLOAK_FOLD, CLOAK_FOOT = V(0, 0.0, 0.4), V(0, 0.4, 0.06)
COLLAR = [(0.8, 0.205, 0.17, 0.03, 34), (0.735, 0.27, 0.225, 0.035, 30)]

RAVEN_AT = V(-0.34, 0.05, 0.738)
RAVEN_TURN = -80
WING_ROOT, WING_TIP = V(0.034, 0.01, 0.098), V(0.03, 0.2, 0.05)
WING = [(0.034, 0.075, 0.1), (0.05, -0.02, 0.098), (0.042, -0.06, 0.07), (0.03, 0.2, 0.05)]


def make_materials():
    M.update(
        raven=material('raven', RAVEN, roughness=0.6),
        beak=material('beak', BEAK, roughness=0.7),
    )


def crown():
    rings = [ellipse(0, CROWN_Y, z, r, ry, N_CROWN, 90) for z, r, ry in CROWN]
    verts, faces, _ = loft(rings)
    part('crown', verts, faces, M['gold'], inside=lambda c: V(0, CROWN_Y, c.z))
    z0, r0, ry0 = CROWN[-1]
    for k, rise in enumerate(PEAKS):
        a, b = (math.radians(90 + 360 * (k + d) / N_CROWN) for d in (-0.5, 0.5))
        mid = math.radians(90 + 360 * k / N_CROWN)
        foot = [V(r0 * math.cos(x), CROWN_Y + ry0 * math.sin(x), z0 - 0.012) for x in (a, b)]
        out = V(math.cos(mid), math.sin(mid), 0)
        centre = V(r0 * math.cos(mid), CROWN_Y + ry0 * math.sin(mid), z0)
        tip = centre + V(0, 0, rise) + 0.01 * out
        bulge = centre + 0.014 * out + V(0, 0, 0.3 * rise)
        verts = foot + [bulge, tip]
        part(f'peak-{k}', verts, [(0, 1, 2), (0, 2, 3), (2, 1, 3)], M['gold'], inside=centre - 0.03 * out)


def cloak_ring(z, rx, ry, cy, past, fold, hem=False):
    ring = []
    for i in range(N_CLOAK):
        a = math.radians(-past + (180 + 2 * past) * i / (N_CLOAK - 1))
        ridge = i % 2
        r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
        drop = (CLOAK_HEM if ridge else -0.3 * CLOAK_HEM) if hem else 0.0
        ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), max(0.012, z - drop)))
    return ring


def folding(p):
    return 'cape' if p.z < 0.2 else None


def cloak():
    with bone('spine', follows=folding):
        cloak_parts()
    joint('cape_top', CLOAK_FOLD)
    joint('cape_hem', CLOAK_FOOT)


def cloak_parts():
    rings = [cloak_ring(*level, hem=k == len(CLOAK) - 1) for k, level in enumerate(CLOAK)]
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['team'], inside=lambda c: V(0, 0.03, c.z))
    rings = []
    for z, rx, ry, cy, past in COLLAR:
        rings.append([V(rx * math.cos(a), cy + ry * math.sin(a), z) for a in
                      (math.radians(-past + (180 + 2 * past) * i / 8) for i in range(9))])
    verts, faces, _ = loft(rings, closed=False)
    part('cloak-collar', verts, faces, M['gold'], inside=lambda c: V(0, 0.03, c.z - 0.05))


def on_shoulder(p):
    return RAVEN_AT + Matrix.Rotation(math.radians(RAVEN_TURN), 3, 'Z') @ p


def raven():
    make_materials()
    with bone('raven'):
        raven_body()
    for s, side in ((1, 'l'), (-1, 'r')):
        with bone(f'raven_wing_{side}'):
            raven_wing(s)
        joint(f'raven_wing_{side}_root', on_shoulder(V(s * WING_ROOT.x, WING_ROOT.y, WING_ROOT.z)))
        joint(f'raven_wing_{side}_tip', on_shoulder(V(s * WING_TIP.x, WING_TIP.y, WING_TIP.z)))
    joint('raven_feet', RAVEN_AT)
    joint('raven_crown', RAVEN_AT + V(0, 0, 0.17))


def raven_wing(s):
    root, front, low, tip = (on_shoulder(V(s * x, y, z)) for x, y, z in WING)
    part(f'raven-wing-{s}', [root, front, low, tip], [(0, 1, 2), (0, 2, 3)], M['raven'],
         outward=on_shoulder(V(s, 0, 0.3)) - RAVEN_AT)


def raven_body():
    def at(x, y, z):
        return on_shoulder(V(x, y, z))

    body = [at(0, 0.11, 0.06), at(0, 0.06, 0.07), at(0, 0.0, 0.08), at(0, -0.045, 0.11), at(0, -0.055, 0.15)]
    radii = [(0.03, 0.018), (0.045, 0.034), (0.054, 0.05), (0.046, 0.045), (0.034, 0.032)]
    bent_tube('raven', body, radii, M['raven'], n=6, phase=90, start='cap')
    head = [at(0, -0.035, 0.178), at(0, -0.085, 0.178), at(0.033, -0.06, 0.158), at(-0.033, -0.06, 0.158),
            at(0, -0.062, 0.13), at(0, -0.1, 0.156)]
    faces = [(0, 2, 1), (0, 1, 3), (0, 4, 2), (0, 3, 4), (1, 2, 5), (3, 1, 5), (2, 4, 5), (4, 3, 5)]
    part('raven-head', head, faces, M['raven'], inside=at(0, -0.062, 0.156))
    cone('beak', at(0, -0.09, 0.156), at(0, -0.17, 0.14), 0.019, M['beak'], n=4, phase=45, back=None)
    strand('raven-tail', at(0, 0.09, 0.066), at(0, 0.2, 0.04), 0.03, on_shoulder(V(0, 0, 1)) - RAVEN_AT, M['raven'],
           bulge=0.004, ridge=0.006)
    for s in (-1, 1):
        cone(f'raven-eye-{s}', at(s * 0.028, -0.07, 0.166), at(s * 0.036, -0.07, 0.166), 0.007, M['eyes'], n=3,
             back=None)


BOOK_BONES = {
    'cape': ('spine', 'cape_top', 'cape_hem'),
    'raven': ('spine', 'raven_feet', 'raven_crown'),
    'raven_wing_l': ('raven', 'raven_wing_l_root', 'raven_wing_l_tip'),
    'raven_wing_r': ('raven', 'raven_wing_r_root', 'raven_wing_r_tip'),
}


def king(grip=dain.GRIP):
    rig = dain.build(crown=crown, cloak=cloak, raven=raven, grip=grip, shield_at=SHIELD_AT)
    rig.bones.update(BOOK_BONES)
    rig.specs = perching(hung(rig.specs, CLOAK_SWING))
    return rig


def main():
    moment = stance(lambda: king(RAISED))
    finish('dain-3', budget=BOOK_BUDGET, rig=king().booked(moment))


if __name__ == '__main__':
    main()

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, LEATHER, STEEL, V, bone, cone, finish, loft, material, part, tube
from rig import joint

mouth = importlib.import_module('mouth-of-sauron')
gear = importlib.import_module('mouth-of-sauron-2')
rebound = importlib.import_module('gandalf-3').rebound
M = mouth.M

ELVEN_GREY = 0x6F7568
BROOCH = 0x5E8A4A
SILVER = 0xC9CDD2
FULLER = 0x7F8A95

SWORD = V(0.12, 0, 1).normalized()
GUARD = 0.056
BLADE_LENGTH = 0.3
BLADE = [(0.0, 0.019, 0.007, 0.006), (0.5, 0.024, 0.008, 0.006), (0.84, 0.016, 0.005, 0.004)]

CLOAK = [
    (-0.03, -0.012, 0.014, -0.03, 0.0, 0.0),
    (-0.16, -0.035, 0.06, -0.031, 0.003, 0.0),
    (-0.255, -0.06, 0.15, -0.032, 0.009, 0.01),
    (-0.335, -0.07, 0.178, -0.03, 0.015, 0.025),
    (-0.4, -0.074, 0.194, -0.026, 0.022, 0.045),
]
N_CLOAK = 9
ROW_BONES = ['hand_l', 'token_cloak', 'token_cloak', 'token_hem', 'token_hem']
TOKEN_JOINTS = {'token_top': V(0, -0.03, -0.03), 'token_fold': V(0.045, -0.032, -0.24), 'token_foot': V(0.06, -0.026, -0.4)}
MANTLE_SPLITS = (0.98, 0.7)
MANTLE_JOINTS = {'cape_top': V(0, 0.04, 1.02), 'cape_fold': V(0, 0.05, 0.79), 'cape_hem': V(0, 0.28, 0.5)}
BONES = {
    'cape': ('spine', 'cape_top', 'cape_fold'),
    'cape_low': ('cape', 'cape_fold', 'cape_hem'),
    'token_cloak': ('hand_l', 'token_top', 'token_fold'),
    'token_hem': ('token_cloak', 'token_fold', 'token_foot'),
}
CLOAK_RAG = 0.016

LEAF = [(0.0, 0.03), (0.011, 0.012), (0.012, -0.008), (0.0, -0.026), (-0.012, -0.008), (-0.011, 0.012)]
LEAF_FACES = [(0, 1, 5), (1, 2, 4, 5), (2, 3, 4)]
LEAF_AT = V(0.064, -0.05, -0.012)
LEAF_TILT = 0.5


def make_materials():
    M.update(
        cloak=material('elven-cloak', ELVEN_GREY, roughness=0.9),
        brooch=material('brooch', BROOCH, roughness=0.5),
        silver=material('silver', SILVER, roughness=0.4, metallic=0.12),
        steel=material('steel', STEEL, roughness=0.4, metallic=0.12),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        grip=material('leather', LEATHER, roughness=0.8),
    )


def sword_frame():
    across = SWORD.cross(V(0, 1, 0)).normalized()
    return SWORD, across, across.cross(SWORD)


def blade(fist):
    along, across, thick = sword_frame()
    guard = fist + GUARD * along

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * along
        return [c + w * across, c + f * across + d * thick, c - f * across + d * thick, c - w * across,
                c - f * across - d * thick, c + f * across - d * thick]

    rings = [section(*s) for s in BLADE]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    tip = guard + BLADE_LENGTH * along
    verts.append(tip)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('sword-blade', verts, faces, [M['steel'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    return tip


def hilt(fist):
    along, across, thick = sword_frame()
    guard = fist + GUARD * along
    ends = [guard + s * 0.044 * across for s in (-1, 1)]
    rings = [[e + a * 0.009 * along + b * 0.011 * thick for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
             for e in ends]
    rings.insert(1, [guard + a * 0.011 * along + b * 0.014 * thick for a, b in ((1, 1), (-1, 1), (-1, -1), (1, -1))])
    verts, faces, _ = loft(rings)
    faces += [(0, 1, 2, 3), (8, 9, 10, 11)]
    part('sword-guard', verts, faces, M['trim'], inside=guard)
    tube('sword-grip', fist - 0.04 * along, fist - 0.074 * along, [(0, 0.0105), (1, 0.0115)], M['grip'])
    knob = fist - 0.074 * along
    cone('sword-pommel', knob, knob - 0.026 * along, 0.019, M['trim'], n=6, back=knob + 0.012 * along)


def cloak_row(fist, dz, left, right, dy, fold, slant, hem=False):
    row = []
    for i in range(N_CLOAK):
        t = i / (N_CLOAK - 1)
        ridge = i % 2
        x = left + (right - left) * t
        y = dy - (fold if ridge else -0.4 * fold) - 0.012 * math.sin(math.pi * t)
        z = dz - slant * t + ((-CLOAK_RAG if ridge else 0.0) if hem else 0.0)
        row.append(fist + V(x, y, z))
    return row


def elven_cloak(fist):
    rows = [cloak_row(fist, *level, hem=k == len(CLOAK) - 1) for k, level in enumerate(CLOAK)]
    verts, faces, _ = loft(rows, closed=False)
    def hangs(p):
        row = min(range(len(rows)), key=lambda k: min((q - p).length_squared for q in rows[k]))
        return ROW_BONES[row]

    with bone('hand_l', follows=hangs):
        part('elven-cloak', verts, faces, M['cloak'], outward=V(0, -1, 0))
    for name, point in TOKEN_JOINTS.items():
        joint(name, fist + point)


def brooch(fist):
    out = V(0, -1, LEAF_TILT).normalized()
    up = out.cross(V(1, 0, 0)).normalized()
    if up.z < 0:
        up = -up
    side = up.cross(out)
    at = fist + LEAF_AT
    verts = [at + x * side + y * up for x, y in LEAF]
    part('brooch', verts, LEAF_FACES, M['brooch'], outward=out)
    rib = [at + 0.026 * up + 0.002 * out, at + 0.002 * side - 0.02 * up + 0.002 * out,
           at - 0.002 * side - 0.02 * up + 0.002 * out]
    part('brooch-vein', rib, [(0, 1, 2)], M['silver'], outward=out)


def tokens(fist):
    make_materials()
    tip = blade(fist)
    hilt(fist)
    elven_cloak(fist)
    brooch(fist)
    return tip


def on_mantle(p):
    return 'spine' if p.z > MANTLE_SPLITS[0] else 'cape' if p.z > MANTLE_SPLITS[1] else 'cape_low'


def herald():
    rig = mouth.build(eye=gear.eye, tokens=tokens, grip=SWORD)
    rebound('mantle', on_mantle)
    for name, point in MANTLE_JOINTS.items():
        joint(name, point)
    return rig


def main():
    from character.book.gandalf import billowing
    from character.book.mouth_of_sauron import WAVES, dangling, shown_to_the_captains

    moment = stance(herald)
    rig = herald()
    rig.bones.update(BONES)
    rig.specs = dangling(billowing(rig.specs, waves=WAVES))
    finish('mouth-of-sauron-3', budget=BOOK_BUDGET, rig=rig.booked(moment, adjust=shown_to_the_captains))


if __name__ == '__main__':
    main()

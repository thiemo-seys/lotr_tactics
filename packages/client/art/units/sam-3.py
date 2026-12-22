import importlib
import math
import os
import sys

from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, bent_tube, bone, cone, finish, icosphere, loft, material, part, tube
from rig import hold, joint

sam = importlib.import_module('sam')
gear = importlib.import_module('sam-2')
frodo = sam.frodo
M = sam.M

STARLIGHT = 0xF4F2EA
GRIP = 0x3B2A1E
LINING = 0x465041


def make_materials():
    M.update(
        starlight=material('starlight', STARLIGHT, roughness=0.3, emission=STARLIGHT, emission_strength=1.0),
        grip=material('grip', GRIP, roughness=0.9),
        lining=material('lining', LINING, roughness=0.9),
    )


HOOD = [
    (V(0, 0.094, 0.642), V(0.07, 0.052, 0.62), 2.0),
    (V(0, 0.132, 0.668), V(0.088, 0.074, 0.634), 2.0),
    (V(0, 0.18, 0.676), V(0.104, 0.112, 0.644), 2.0),
    (V(0, 0.222, 0.664), V(0.112, 0.16, 0.648), 1.7),
    (V(0, 0.254, 0.646), V(0.1, 0.214, 0.648), 1.6),
]
HOOD_PEAK = V(0, 0.29, 0.6)
HOOD_LINED = 2
HOOD_SEAM = 0.012


def hood():
    rings = []
    for k, (centre, end, q) in enumerate(HOOD):
        ring = []
        for i in range(7):
            u = (i - 3) / 3
            w = 1 - abs(u) ** q
            p = V(u * end.x, end.y + (centre.y - end.y) * w, end.z + (centre.z - end.z) * w)
            if i == 3 and k > HOOD_LINED:
                p.z += HOOD_SEAM
            ring.append(p)
        rings.append(ring)
    verts, faces, bands = loft(rings, closed=False)
    face_mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(HOOD_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('hood', verts, faces, [M['cloak'], M['lining']], face_mats, inside=V(0, 0.14, 0.55))


HEM = 0.36
CAPE_BONES = {'cape': ('spine', 'cape_top', 'cape_hem')}


def cloak():
    gear.make_materials()
    make_materials()
    gear.mantle()
    with bone('spine', follows=lambda p: 'cape' if p.z < HEM else None):
        gear.cape()
    gear.clasp()
    hood()
    joint('cape_top', V(0, 0.2, 0.42))
    joint('cape_hem', V(0, 0.23, 0.235))


RAISED_ELBOW, RAISED_WRIST = V(0.245, -0.04, 0.635), V(0.285, -0.085, 0.77)
PHIAL_GRIP = V(-0.3, -1.0, 0.0)
STAR_CORE = 0.046
STAR_RAYS = [(0.9, 0.19), (0.0, 0.135), (-0.9, 0.105), (-2.0, 0.05)]
STAR_TURN = 18
STAR_ABOVE = 0.075
UPRIGHT = V(0, 0, 1)


def phial(elbow=sam.L_ELBOW, wrist=sam.L_WRIST, grip=sam.PAN_UP, above=UPRIGHT):
    fist = sam.arm('left', sam.L_SHOULDER, elbow, wrist, grip)
    centre = fist + STAR_ABOVE * above
    unit, faces = icosphere(1)
    upright = unit[0].rotation_difference(V(0, 0, 1))
    spin = Matrix.Rotation(math.radians(STAR_TURN), 3, 'Z')
    verts = []
    for i, p in enumerate(unit):
        q = spin @ (upright @ p)
        length = next(r for z, r in STAR_RAYS if q.z > z) if i < 12 else STAR_CORE
        verts.append(centre + length * q)
    with bone('hand_l'):
        part('star-glass', verts, faces, M['starlight'], inside=centre)
    hold('l', fist, centre, centre + V(0, -1, 0))


def raised_phial():
    phial(RAISED_ELBOW, RAISED_WRIST, PHIAL_GRIP, (RAISED_WRIST - RAISED_ELBOW).normalized())


STING = V(-0.42, -0.3, 0.86).normalized()


def sting(along=sam.SWORD):
    fist = sam.arm('right', sam.R_SHOULDER, sam.R_ELBOW, sam.R_WRIST, along)
    with bone('hand_r'):
        point, edge = blade(fist, along)
        hilt(fist, along)
    hold('r', fist, point, point + edge)


def ready_sting():
    sting(STING)


def blade(fist, along):
    along, width, flat = frodo.sting_frame(along)
    guard = fist + 0.055 * along

    def section(t, w, f, d):
        c = guard + t * frodo.STING_LENGTH * along
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in frodo.STING_BLADE]
    verts, faces, bands = loft(rings)
    mats = [1 if k % 6 in (1, 4) and b < frodo.FULLER_BANDS else 0 for k, b in enumerate(bands)]
    verts.append(guard + frodo.STING_LENGTH * along)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('sting', verts, faces, [M['steel'], M['fuller']], mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)
    return guard + frodo.STING_LENGTH * along, width


def hilt(fist, along):
    along, width, flat = frodo.sting_frame(along)
    guard = fist + 0.055 * along
    arms = [guard + s * 0.034 * width - 0.002 * along for s in (-1, 1)]
    tips = [guard + s * 0.054 * width + 0.026 * along for s in (-1, 1)]
    points = [tips[0], arms[0], guard, arms[1], tips[1]]
    radii = [(0.005, 0.005), (0.009, 0.008), (0.013, 0.011), (0.009, 0.008), (0.005, 0.005)]
    ends = [tip + 0.012 * (tip - a).normalized() for tip, a in zip(tips, arms)]
    bent_tube('sting-guard', points, radii, M['trim'], n=4, phase=45, side=flat, start=ends[0], end=ends[1])
    end = fist - 0.06 * along
    tube('sting-grip', end, guard, [(0, 0.0145), (1, 0.015)], M['grip'], n=6)
    cone('sting-pommel', end + 0.004 * along, end - 0.032 * along, 0.022, M['trim'], n=6, back=end + 0.014 * along)


def main():
    moment = stance(lambda: sam.build(cloak=cloak, left=raised_phial, right=ready_sting, hat=False))
    rig = sam.build(cloak=cloak, left=phial, right=sting, hat=False)
    rig.bones.update(CAPE_BONES)
    finish('sam-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()

import importlib
import math
import os
import sys
from dataclasses import dataclass

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import marked_leg, stance
from kit import MOUNTED_BOOK_BUDGET, V, bent_tube, bone, finish, loft, material, part, strand, wind
from mounts import FORE_RADII, HIND_RADII, LEG_BANDS, Horse, horse
from mounts import M as HORSE
from rig import joint

theoden = importlib.import_module('theoden')
gear = importlib.import_module('theoden-2')
M = theoden.M

SUN = 0xD8C07E

LEAN = 23
THRUST = V(-0.22, -0.524, 0.8225).normalized()
CHARGE = theoden.Seat(
    LEAN,
    (theoden.R_SHOULDER, V(-0.30, -0.10, 1.22), V(-0.33, -0.26, 1.33), V(-0.335, -0.30, 1.355)),
    (theoden.L_SHOULDER, V(0.31, -0.02, 1.0), V(0.24, -0.15, 0.97), V(0.20, -0.19, 0.965)),
    (Matrix.Rotation(math.radians(-LEAN), 3, 'X') @ THRUST).normalized(),
)
LEANING = CHARGE.leaning

STREAM_UNDER = [0, 10, 17, 24]
STREAM_OVER = [0, 10, 20]
STREAM_LOCKS = 24


def blown(p, degrees):
    root = theoden.HAIR_ROOT
    swing = Matrix.Translation(root) @ Matrix.Rotation(math.radians(degrees), 4, 'X') @ Matrix.Translation(-root)
    return LEANING @ swing @ p


def streaming_hair():
    for name, (start, n, levels), stream in (('hair-under', theoden.HAIR_UNDER, STREAM_UNDER),
                                              ('hair-over', theoden.HAIR_OVER, STREAM_OVER)):
        rings = [theoden.hair_ring(*level, start, n, k == len(levels) - 1) for k, level in enumerate(levels)]
        verts, faces, _ = loft(rings, closed=False)
        faces = wind(verts, faces, inside=lambda c: V(0, theoden.HEAD_Y, min(c.z, 1.34)))
        per_ring = len(rings[0])
        verts = [blown(p, stream[k // per_ring]) for k, p in enumerate(verts)]
        part(name, verts, faces, M['hair'])
    for s in (-1, 1):
        for k, (root, tip, width, bulge) in enumerate(theoden.HAIR_LOCKS):
            root, tip = (theoden.eomer.mirrored(p, s) for p in (root, tip))
            strand(f'lock-{s}-{k}', blown(root, 0), blown(tip, STREAM_LOCKS), width, LEANING.to_3x3() @ V(s, -0.2, 0.3),
                   M['hair'], bulge=bulge)


N_CLOAK = gear.N_CLOAK
CLOAK_TOP = (1.13, 0.27, 0.20, 0.05, 30)
CLOAK_ROWS = [
    (0.31, 0.15, 0.10, 1.07, 1.15, 22, 0.025),
    (0.35, 0.33, 0.09, 1.09, 1.25, 16, 0.032),
    (0.37, 0.49, 0.07, 1.01, 1.13, 12, 0.04),
]
ROW_BONES = ['cape', 'cape', 'cloak_mid', 'cloak_end', 'cloak_end']
CLOAK_JOINTS = {'cloak_waist': V(0, 0.27, 0.86), 'cloak_croup': V(0, 0.36, 0.78), 'cloak_hem': V(0, 0.55, 0.7)}
CLOAK_BONES = {'cloak_mid': ('hips', 'cloak_waist', 'cloak_croup'),
               'cloak_end': ('mount_body', 'cloak_croup', 'cloak_hem')}


def streaming_cloak():
    z, rx, ry, cy, spread = CLOAK_TOP
    rows = [[LEANING @ V(rx * math.cos(a), cy + ry * math.sin(a), z)
             for a in (math.radians(spread + (180 - 2 * spread) * i / (N_CLOAK - 1)) for i in range(N_CLOAK))]]
    for half, centre, behind, edge, middle, spread, fold in CLOAK_ROWS:
        row = []
        for i in range(N_CLOAK):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CLOAK - 1))
            lift = fold if i % 2 else -fold / 2
            row.append(V(half * math.cos(a), centre + behind * math.sin(a),
                         edge + (middle - edge) * math.sin(a) ** 2 + lift))
        rows.append(row)
    rows.insert(1, [a.lerp(b, 0.5) for a, b in zip(rows[0], rows[1])])
    gear.cloak(rows, ROW_BONES, inside=lambda c: V(0, c.y, c.z - 0.3))


def hanging_cloak():
    gear.cloak(row_bones=ROW_BONES)
    for name, point in CLOAK_JOINTS.items():
        joint(name, point)


SHIELD_CENTRE = V(0.29, -0.125, 1.027)
SHIELD_TURN = Matrix.Rotation(math.radians(20), 3, 'Z') @ Matrix.Rotation(math.radians(-45), 3, 'X')
SHIELD_RIM = [(0.225, 0.014), (0.232, -0.012), (0.205, -0.022)]
RAYS = 12
SUN_DISC = (0.085, -0.048)
SUN_RING = (0.062, -0.056)
BOSS = -0.1


def sun_shield(centre=theoden.SHIELD_CENTRE, turn=theoden.SHIELD_TURN):
    M['sun'] = material('sun', SUN, roughness=0.5, metallic=0.1)
    n = 2 * RAYS

    def point(r, y, j, count):
        a = math.tau * j / count
        return V(r * math.cos(a), y, r * math.sin(a))

    verts, faces, _ = loft([[point(r, y, j, n) for j in range(n)] for r, y in SHIELD_RIM])
    face_mats = [3] * len(faces)
    edge = len(verts) - n
    disc = len(verts)
    verts += [point(SUN_DISC[0], SUN_DISC[1], 2 * k + 1, n) for k in range(RAYS)]
    for k in range(RAYS):
        tip, between, next_tip = edge + 2 * k, edge + 2 * k + 1, edge + (2 * k + 2) % n
        faces.append((disc + (k - 1) % RAYS, disc + k, tip))
        faces += [(disc + k, between, tip), (disc + k, next_tip, between)]
        face_mats += [1, 0, 0]
    ring = len(verts)
    verts += [point(SUN_RING[0], SUN_RING[1], 2 * k, n) for k in range(RAYS)]
    for k in range(RAYS):
        faces.append((disc + k, disc + (k + 1) % RAYS, ring + (k + 1) % RAYS, ring + k))
        face_mats.append(1)
    apex = len(verts)
    verts.append(V(0, BOSS, 0))
    faces += [(ring + k, ring + (k + 1) % RAYS, apex) for k in range(RAYS)]
    face_mats += [4] * RAYS
    faces.append(tuple(reversed(range(n))))
    face_mats.append(2)
    verts = [centre + turn @ v for v in verts]
    with bone('forearm_l'):
        part('shield', verts, faces, [M['gold'], M['sun'], M['wood'], M['trim'], M['steel']], face_mats,
             inside=centre)


GALLOP_FORE = {
    1: [V(0, -0.29, 0.48), V(0, -0.46, 0.39), V(0, -0.60, 0.33), V(0, -0.635, 0.30), V(0, -0.665, 0.27)],
    -1: [V(0, -0.30, 0.49), V(0, -0.43, 0.29), V(0, -0.55, 0.17), V(0, -0.58, 0.13), V(0, -0.60, 0.095)],
}
GALLOP_HIND = {
    1: [V(0, 0.30, 0.55), V(0, 0.40, 0.28), V(0, 0.27, 0.10), V(0, 0.24, 0.05), V(0, 0.22, 0.0)],
    -1: [V(0, 0.30, 0.55), V(0, 0.47, 0.30), V(0, 0.60, 0.15), V(0, 0.635, 0.125), V(0, 0.67, 0.10)],
}
TAIL = [V(0, 0.46, 0.72), V(0, 0.56, 0.765), V(0.0, 0.655, 0.735), V(0.01, 0.725, 0.67),
        V(0.015, 0.765, 0.59)]
TAIL_RADII = [(0.04, 0.035), (0.06, 0.045), (0.08, 0.05), (0.085, 0.05), (0.07, 0.042)]
TAIL_END = V(0.02, 0.775, 0.51)
BOUND = 5
BOUND_PIVOT = V(0, 0.25, 0.0)
BOUNDING = (Matrix.Translation(BOUND_PIVOT) @ Matrix.Rotation(math.radians(-BOUND), 4, 'X')
            @ Matrix.Translation(-BOUND_PIVOT))
NECK = ('horse-neck', 'horse-head', 'horse-ear-1', 'horse-ear--1', 'horse-eye-1', 'horse-eye--1',
        'horse-noseband', 'horse-cheekpiece-1', 'horse-cheekpiece--1', 'horse-browband', 'horse-mane',
        'horse-forelock')
STRETCH, STRETCH_PIVOT = 12, V(0, -0.25, 0.80)
STRETCHING = (Matrix.Translation(STRETCH_PIVOT) @ Matrix.Rotation(math.radians(STRETCH), 4, 'X')
              @ Matrix.Translation(-STRETCH_PIVOT))
STREAM = V(0, 0.07, -0.025)


@dataclass
class Stretched(Horse):
    def turned(self, point):
        return STRETCHING @ super().turned(point)


def remove(name):
    bpy.data.objects.remove(bpy.context.scene.objects[name])


def gallop():
    mats = [HORSE['coat'], HORSE['horsehair']]
    for s in (-1, 1):
        remove(f'horse-fore-{s}')
        remove(f'horse-hind-{s}')
        fore = [j + V(s * 0.13, 0, 0) for j in GALLOP_FORE[s]]
        bent_tube(f'horse-fore-{s}', fore, FORE_RADII, mats, LEG_BANDS, phase=30, side=V(1, 0, 0), end='cap')
        if s < 0:
            hind = [j + V(s * 0.14, 0, 0) for j in GALLOP_HIND[s]]
            bent_tube(f'horse-hind-{s}', hind, HIND_RADII, mats, LEG_BANDS, phase=30, side=V(1, 0, 0),
                      end='cap')
    remove('horse-tail')
    bent_tube('horse-tail', TAIL, TAIL_RADII, HORSE['horsehair'], n=5, phase=90, side=V(1, 0, 0),
              end=TAIL_END)
    for k, v in enumerate(bpy.context.scene.objects['horse-mane'].data.vertices):
        if k % 3 == 2:
            v.co += STREAM
    for s, side in ((1, 'l'), (-1, 'r')):
        for leg, points, x in (('fore', GALLOP_FORE, 0.13), ('hind', GALLOP_HIND, 0.14)):
            marked_leg(f'{leg}_{side}', [points[s][k] + V(s * x, 0, 0) for k in (0, 1, 2, 4)])
    for name in NECK:
        bpy.context.scene.objects[name].data.transform(STRETCHING)


def galloping():
    mount = horse(theoden.COAT, theoden.POINTS, blaze=None, stripe=False, tack='saddle-cloth', raised=None, turn=-12)
    gallop()
    return Stretched(seat=mount.seat, stirrups=mount.stirrups, bits=tuple(STRETCHING @ b for b in mount.bits),
                     turn=mount.turn, rig=mount.rig, scale=mount.scale)


def charging():
    theoden.build(cloak=streaming_cloak, shield=lambda: sun_shield(SHIELD_CENTRE, SHIELD_TURN), hair=streaming_hair,
                  mount=galloping, seat=CHARGE)


def main():
    moment = stance(charging).move(BOUNDING)
    rig = theoden.build(cloak=hanging_cloak, shield=sun_shield)
    rig.bones.update(CLOAK_BONES)
    finish('theoden-3', budget=MOUNTED_BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()

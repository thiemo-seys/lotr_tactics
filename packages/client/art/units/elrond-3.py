import importlib
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import Stance
from kit import BOOK_BUDGET, MAIL, STEEL, V, bone, finish, loft, material, on_surface, part
from rig import joint

elrond = importlib.import_module('elrond')
gear = importlib.import_module('elrond-2')
legolas = importlib.import_module('legolas')
M = elrond.M

FULLER = 0x7F8A95
FIELD = 0x27282D
STAR = 0xDDDFE1


def war_materials():
    M.update(
        steel=material('steel', STEEL, roughness=0.45, metallic=0.1),
        fuller=material('fuller', FULLER, roughness=0.45, metallic=0.1),
        field=material('field', FIELD, roughness=0.9),
        star=material('star', STAR, roughness=0.4, metallic=0.1),
    )
    gear.scabbard_material()
    return material('mail', MAIL, roughness=0.7, metallic=0.1)


HELM = [
    (0.131, 0.143, -0.004, 1.412, 1.355),
    (0.134, 0.146, -0.004, 1.448, 1.394),
    (0.127, 0.137, 0.002, 1.515, 1.485),
    (0.102, 0.109, 0.014, 1.59, 1.58),
    (0.068, 0.073, 0.03, 1.66, 1.66),
    (0.033, 0.036, 0.048, 1.725, 1.725),
]
HELM_TOP = V(0, 0.072, 1.81)
HELM_BANDS = [1, 0, 0, 0, 0]
N_HELM = 12
KEEL = 0.008
EAR_TIP = V(0.17, 0.058, 1.372)


def helm_ring(rx, ry, cy, z_front, z_back):
    points = []
    for i in range(N_HELM):
        a = math.tau * i / N_HELM
        z = z_front + (z_back - z_front) * (1 + math.sin(a)) / 2
        k = 1 + (KEEL / ry if i % 6 == 3 else 0.0)
        points.append(V(rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return points


def helm(_outer):
    verts, faces, bands = loft([helm_ring(*r) for r in HELM])
    face_mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(HELM) - 1) * N_HELM
    verts.append(HELM_TOP)
    faces += [(last + i, last + (i + 1) % N_HELM, apex) for i in range(N_HELM)]
    face_mats += [0] * N_HELM
    part('helm', verts, faces, [M['steel'], M['trim']], face_mats, inside=lambda c: V(0, 0.01, min(c.z, 1.6)))
    legolas.leaf('helm-leaf', V(0, -0.152, 1.43), V(0, -0.128, 1.64), V(0, -1, 0.15), 0.036, M['trim'], lift=0.004,
                 rib=0.01, fold=0.2)


SWORD_UP = V(-0.36, -0.1, 0.93).normalized()
FIST_AHEAD = 0.055
GUARD_ABOVE = 0.062
BLADE_LENGTH = 0.62
BLADE = [(0.0, 0.032, 0.01, 0.01), (0.76, 0.027, 0.008, 0.008), (0.88, 0.018, 0.004, 0.006)]


def sword_hand(wrist, _along, _palm, elbow):
    fist = wrist + FIST_AHEAD * (wrist - elbow).normalized()
    legolas.hand('right', fist, SWORD_UP, wrist - elbow, V(1, 0, 0))
    width = SWORD_UP.cross(V(0, 1, 0)).normalized()
    flat = width.cross(SWORD_UP)
    guard = fist + GUARD_ABOVE * SWORD_UP
    blade(guard, width, flat)
    gear.hilt(guard, SWORD_UP, width, flat)
    joint('sword_grip', fist)
    joint('sword_tip', guard + BLADE_LENGTH * SWORD_UP)
    joint('sword_edge', fist + width)


def blade(guard, width, flat):
    along = SWORD_UP

    def section(t, w, f, d):
        c = guard + t * BLADE_LENGTH * along
        return [c + w * width, c + f * width + d * flat, c - f * width + d * flat, c - w * width,
                c - f * width - d * flat, c + f * width - d * flat]

    rings = [section(*s) for s in BLADE]
    verts, faces, _ = loft(rings)
    face_mats = [1 if k % 6 in (1, 4) else 0 for k in range(len(faces))]
    verts.append(guard + BLADE_LENGTH * along)
    last = (len(rings) - 1) * 6
    faces += [(last + i, last + (i + 1) % 6, len(verts) - 1) for i in range(6)]
    face_mats += [0] * 6
    part('blade', verts, faces, [M['steel'], M['fuller']], face_mats,
         inside=lambda c: guard + (c - guard).dot(along) * along)


TABARD = [
    (0.808, 0.074, -0.111, -0.117),
    (0.56, 0.086, -0.152, -0.162),
    (0.33, 0.097, -0.188, -0.2),
]
TABARD_POINT = V(0, -0.213, 0.245)
TABARD_BEND = 0.35
GREAT_STAR = (0.0, 0.645, 0.054)
SMALL_STARS = [(-0.048, 0.5, 0.022), (0.048, 0.5, 0.022), (0.0, 0.41, 0.022), (0.0, 0.31, 0.02)]


def tabard():
    rows = [[V(-w, ys, z), V(0, ym, z), V(w, ys, z)] for z, w, ys, ym in TABARD]
    verts, faces, _ = loft(rows, closed=False)
    verts.append(TABARD_POINT)
    faces += [(6, 7, 9), (7, 8, 9)]
    with bone('hips', follows=lambda p: 'robe' if p.z < TABARD_BEND else None):
        part('tabard', verts, faces, M['field'], outward=V(0, -1, 0))
    cloth = []
    for face in faces:
        points = [verts[i] for i in face]
        cloth += [tuple(points[:3])] + ([(points[0], points[2], points[3])] if len(points) == 4 else [])

    def laid(x, z):
        return V(x, on_surface(cloth, x, z) - 0.004, z)

    x, z, r = GREAT_STAR
    rim = []
    for k in range(16):
        a = math.radians(90 + 22.5 * k)
        rr = r if k % 2 == 0 else 0.4 * r
        rim.append(laid(x + rr * math.cos(a), z + rr * math.sin(a)))
    verts = rim + [laid(x, z)]
    with bone('hips'):
        part('great-star', verts, [(k, (k + 1) % 16, 16) for k in range(16)], M['star'], outward=V(0, -1, 0))
    for n, (x, z, r) in enumerate(SMALL_STARS):
        tips = [(x, z + 1.15 * r), (x - r, z), (x, z - r), (x + r, z)]
        inner = [(x + i * 0.3 * r, z + j * 0.3 * r) for i, j in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        verts = [laid(*p) for p in tips + inner]
        faces = [(4, 5, 6), (4, 6, 7), (0, 5, 4), (1, 6, 5), (2, 7, 6), (3, 4, 7)]
        with bone('robe' if z < TABARD_BEND else 'hips'):
            part(f'star-{n}', verts, faces, M['star'], outward=V(0, -1, 0))


def at_the_hip():
    with bone('hips'):
        gear.scabbard()


CAPE_BONES = {'cape': ('spine', 'cape_top', 'cape_hem')}
MANTLE_JOINTS = {'cape_top': V(0, 0.16, 1.06), 'cape_hem': V(0, 0.27, 0.42)}
MANTLE_HANGS = 1.0


def hung(names, below, cape_bone='cape'):
    for name in names:
        cloth = bpy.context.scene.objects[name]
        low = [v.index for v in cloth.data.vertices if (cloth.matrix_world @ v.co).z < below]
        for group in cloth.vertex_groups:
            group.remove(low)
        cloth.vertex_groups.new(name=cape_bone).add(low, 1.0, 'REPLACE')


def main():
    rig = elrond.build(sword=at_the_hip, helm=helm, ear_tip=EAR_TIP, hand=sword_hand, mail=war_materials,
                       tabard=tabard)
    hung(['mantle', 'hair-fall', 'back-strand-0', 'back-strand-1', 'back-strand-2'], MANTLE_HANGS)
    for name, point in MANTLE_JOINTS.items():
        joint(name, point)
    rig.bones.update(CAPE_BONES)
    finish('elrond-3', budget=BOOK_BUDGET, rig=rig.booked(Stance()))


if __name__ == '__main__':
    main()

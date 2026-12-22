import importlib
import math
import os
import sys

import bpy
from mathutils import Matrix

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from clips import fit
from kit import (
    BOOK_BUDGET,
    STEEL,
    V,
    bent_tube,
    bone,
    finish,
    loft,
    material,
    newell,
    part,
    path_rings,
    tube,
    wind,
)

merry = importlib.import_module('merry')
gear = importlib.import_module('merry-2')
frodo = merry.frodo
M = merry.M

LIVERY = 0x40593A
WHITE = 0xE6E1D4
MAIL = 0xA4A8A9
BALDRIC = 0x5E7C4C
SILVER = 0xD5D7D5
HOLLOW = 0x2E2925
CLOAK = 0x6B7A64
LINING = 0x465041
LEAF = 0x3F8A4A


def make_materials():
    M.update(
        livery=material('livery', LIVERY, roughness=0.9),
        white=material('white', WHITE, roughness=0.9),
        mail=material('mail', MAIL, roughness=0.5, metallic=0.1),
        helm=material('helm', STEEL, roughness=0.5, metallic=0.1),
        silver=material('silver', SILVER, roughness=0.35, metallic=0.15),
        hollow=material('hollow', HOLLOW, roughness=0.9),
        baldric=material('baldric', BALDRIC, roughness=0.85),
        cloak=material('cloak', CLOAK, roughness=0.9),
        lining=material('lining', LINING, roughness=0.9),
        leaf=material('leaf', LEAF, roughness=0.6),
    )


TUNIC_BANDS = [0, 0, 1, 1, 1, 1]


def tunic(rings):
    make_materials()
    verts, faces, bands = loft(rings)
    mats = [TUNIC_BANDS[b] for b in bands]
    faces, mats = merry.cut(verts, faces, mats, merry.chest_inside)
    tree = frodo.surface(verts, faces)
    with bone('spine'):
        part('chest', verts, faces, [M['livery'], M['white']], mats, inside=merry.chest_inside)
        horn(tree)
    with bone('hips'):
        merry.skirt(M['livery'])
        merry.belt()


HORN_ARC = V(0.19, 0.005, 0.172), 0.112
HORN = [(90, 0.009), (64, 0.013), (38, 0.018), (12, 0.026), (-14, 0.042)]
HORN_DRIFT = 0.005
HORN_LINE = [HORN_ARC[0] + V(HORN_ARC[1] * math.cos(math.radians(a)), k * HORN_DRIFT,
                             HORN_ARC[1] * math.sin(math.radians(a))) for k, (a, _) in enumerate(HORN)]
HORN_RADII = [r for _, r in HORN]
HORN_SIDES = 6
HORN_BANDS = [(0.3, 0.004, 0.006), (0.9, 0.006, 0.008)]
BALDRIC_FRONT = [(0.458, 238), (0.425, 256), (0.385, 276), (0.338, 297), (0.3, 318)]
BALDRIC_BACK = [(0.33, 28), (0.38, 52)]
BALDRIC_HALF = 0.026
BALDRIC_LIFT = 0.008


def strap(name, points):
    verts = []
    for k, (c, out) in enumerate(points):
        ahead = points[min(k + 1, len(points) - 1)][0] - points[max(k - 1, 0)][0]
        across = ahead.cross(out).normalized()
        verts += [c + BALDRIC_HALF * across, c - BALDRIC_HALF * across]
    faces = []
    for k in range(len(points) - 1):
        face = (2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2)
        if newell([verts[i] for i in face]).dot(points[k][1] + points[k + 1][1]) < 0:
            face = tuple(reversed(face))
        faces.append(face)
    return part(name, verts, faces, M['baldric'])


def horn(tree):
    bent_tube('horn', HORN_LINE, HORN_RADII, M['silver'], n=HORN_SIDES, start='cap')
    rim = path_rings(HORN_LINE, HORN_RADII, HORN_SIDES)[-1]
    ahead = (HORN_LINE[-1] - HORN_LINE[-2]).normalized()
    verts = rim + [HORN_LINE[-1] - 0.035 * ahead]
    faces = wind(verts, [(i, (i + 1) % HORN_SIDES, HORN_SIDES) for i in range(HORN_SIDES)], outward=ahead)
    part('horn-hollow', verts, faces, M['hollow'])
    for k, (t, width, rise) in enumerate(HORN_BANDS):
        segment = len(HORN_LINE) - 1
        i = min(int(t * segment), segment - 1)
        f = t * segment - i
        at = HORN_LINE[i].lerp(HORN_LINE[i + 1], f)
        along = (HORN_LINE[i + 1] - HORN_LINE[i]).normalized()
        r = HORN_RADII[i] + (HORN_RADII[i + 1] - HORN_RADII[i]) * f
        tube(f'horn-band-{k}', at - width * along, at + width * along, [(0, r + rise), (1, r + rise)], M['trim'])

    tie = HORN_LINE[0].lerp(HORN_LINE[1], 0.25)
    front = [merry.around(tree, z, a, BALDRIC_LIFT) for z, a in BALDRIC_FRONT] + [(tie, V(1, -0.5, 0.2).normalized())]
    strap('baldric-front', front)
    back = [(tie, V(1, 0.5, 0.2).normalized())] + [merry.around(tree, z, a, BALDRIC_LIFT) for z, a in BALDRIC_BACK]
    strap('baldric-back', back)


HELM_Y = -0.006
HELM = [(0.742, 0.162), (0.764, 0.165), (0.795, 0.156), (0.836, 0.13), (0.876, 0.088)]
HELM_TOP = 0.93
HELM_SIDES = 10
HELM_BANDS = [0, 1, 1, 1]
TUCKED = 0.768
TUCK = 0.009


def helm_radius(z):
    levels = HELM + [(HELM_TOP, 0.0)]
    for (z0, r0), (z1, r1) in zip(levels, levels[1:]):
        if z0 <= z <= z1:
            return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
    return 0.0


def under_helm(p):
    if p.z <= HELM[0][0]:
        return p
    out = V(p.x, p.y - HELM_Y, 0)
    reach = max(helm_radius(p.z) - TUCK, 0.0)
    if out.length <= reach:
        return p
    out *= reach / out.length
    return V(out.x, out.y + HELM_Y, p.z)


def helm(curls):
    for curl in curls:
        centre = sum((v.co for v in curl.data.vertices), V(0, 0, 0)) / len(curl.data.vertices)
        if centre.z > TUCKED:
            bpy.data.objects.remove(curl)
            continue
        for v in curl.data.vertices:
            v.co = under_helm(v.co)
    n = HELM_SIDES
    rings = [[V(r * math.cos(a), HELM_Y + r * math.sin(a), z) for a in (math.tau * i / n for i in range(n))]
             for z, r in HELM]
    verts, faces, bands = loft(rings)
    mats = [HELM_BANDS[b] for b in bands]
    apex, last = len(verts), (len(rings) - 1) * n
    verts.append(V(0, HELM_Y, HELM_TOP))
    faces += [(last + i, last + (i + 1) % n, apex) for i in range(n)]
    mats += [1] * n
    part('helm', verts, faces, [M['trim'], M['helm']], mats,
         inside=lambda c: V(0, HELM_Y, min(max(c.z, 0.76), 0.86)))


CAPE = [
    (0.49, 0.5, 0.165, 0.14, 0.012, 6, 0.0),
    (0.42, 0.405, 0.19, 0.152, 0.014, 6, 0.012),
    (0.345, 0.35, 0.2, 0.162, 0.02, 6, 0.02),
    (0.27, 0.3, 0.208, 0.168, 0.026, 6, 0.026),
]
N_CAPE = 13
HOOD = [
    (V(0, 0.14, 0.53), V(0.084, 0.066, 0.516), 2.0),
    (V(0, 0.2, 0.52), V(0.11, 0.1, 0.505), 2.0),
    (V(0, 0.214, 0.45), V(0.13, 0.15, 0.45), 1.7),
    (V(0, 0.212, 0.385), V(0.09, 0.19, 0.395), 1.5),
]
HOOD_PEAK = V(0, 0.214, 0.33)
HOOD_LINED = 1
HOOD_SEAM = 0.014
BROOCH = V(0.164, -0.004, 0.476)
BROOCH_OUT = V(0.6, -0.62, 0.5)
LEAF_SHAPE = [(0.0, 0.03), (0.017, 0.007), (0.011, -0.014), (0.0, -0.023), (-0.011, -0.014), (-0.017, 0.007)]
LEAF_RIB = 0.004
SETTING = 1.3


def cloak():
    with bone('cape'):
        cape()
        hood()
    for s in (-1, 1):
        brooch(s)


def cape():
    rings = []
    for k, (middle, edge, rx, ry, cy, spread, fold) in enumerate(CAPE):
        ring = []
        for i in range(N_CAPE):
            a = math.radians(spread + (180 - 2 * spread) * i / (N_CAPE - 1))
            ridge = i % 2
            r = 1 + (fold / ry if ridge else -0.35 * fold / ry)
            z = edge + (middle - edge) * math.sin(a) ** 2
            if k == len(CAPE) - 1:
                z -= 0.01 if ridge else -0.004
            ring.append(V(r * rx * math.cos(a), cy + r * ry * math.sin(a), z))
        rings.append(ring)
    verts, faces, _ = loft(rings, closed=False)

    def middle(c):
        return V(0, 0.0, c.z)

    faces = frodo.triangles(verts, faces, middle)
    part('cape', verts, faces, M['cloak'], inside=middle)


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
    mats = [1 if b < HOOD_LINED else 0 for b in bands]
    last = (len(rings) - 1) * 7
    verts.append(HOOD_PEAK)
    faces += [(last + i, last + i + 1, len(verts) - 1) for i in range(6)]
    mats += [0] * 6
    part('hood', verts, faces, [M['cloak'], M['lining']], mats, inside=V(0, 0.12, 0.44))


def brooch(s):
    out = V(s * BROOCH_OUT.x, BROOCH_OUT.y, BROOCH_OUT.z).normalized()
    across = V(0, 0, 1).cross(out).normalized()
    up = out.cross(across)
    at = V(s * BROOCH.x, BROOCH.y, BROOCH.z)
    rim = [at + x * across + z * up for x, z in LEAF_SHAPE]
    rib = [at + z * up + LEAF_RIB * out for z in (0.014, -0.007)]
    faces = [(0, 1, 6), (1, 2, 7, 6), (2, 3, 7), (3, 4, 7), (4, 5, 6, 7), (5, 0, 6)]
    part(f'leaf-{s}', rim + rib, faces, M['leaf'], outward=out)
    setting = [at - 0.003 * out + SETTING * (x * across + z * up) for x, z in LEAF_SHAPE]
    part(f'leaf-setting-{s}', setting + [at + 0.003 * out], [(i, (i + 1) % 6, 6) for i in range(6)], M['trim'],
         outward=out)


OVER = [V(0.064, -0.152, 0.508), V(0.104, -0.096, 0.535), V(0.122, 0.0, 0.54), V(0.104, 0.1, 0.536),
        V(0.084, 0.16, 0.53)]
TAIL = [V(0.08, 0.16, 0.53), V(0.074, 0.205, 0.47), V(0.07, 0.212, 0.4), V(0.068, 0.2, 0.33), V(0.066, 0.2, 0.27)]
SLEEVES = ('mail', 'mail', 'mail', 'mail')
SHIELD_TURN = Matrix.Rotation(math.radians(18), 3, 'Z') @ Matrix.Rotation(math.radians(-6), 3, 'X')
SHIELD_GRIP = 0.03
GROW = 1.08
GROW_FROM, GROW_TO = 0.06, 0.45


def grown(p):
    z = p.z
    if z > GROW_FROM:
        z = GROW_FROM + (min(z, GROW_TO) - GROW_FROM) * GROW + max(z - GROW_TO, 0.0)
    return V(p.x, p.y, z)


def shield(fist):
    for obj in bpy.context.scene.objects:
        for v in obj.data.vertices:
            v.co = grown(v.co)
    gear.rohan_shield(SHIELD_TURN, 0.0, SHIELD_GRIP)(grown(fist))


def dressed():
    return merry.build(shield=shield, coat=tunic, sleeves=SLEEVES, helm=helm, cloak=cloak)


def held_up(rig):
    rig.specs.update(fit({name: rig.specs[name] for name in ('move', 'death')}))
    return rig


def main():
    merry.OVER, merry.TAIL = OVER, TAIL
    moment = stance(dressed)
    finish('merry-3', budget=BOOK_BUDGET, rig=held_up(dressed()).booked(moment))


if __name__ == '__main__':
    main()

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (
    GEAR_BUDGET,
    V,
    bent_tube,
    bone,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    tube,
)

elrond = importlib.import_module('elrond')
M = elrond.M

SCABBARD = 0x9C9FA3

MOUTH, CHAPE = V(0.108, -0.088, 0.8), V(0.32, 0.31, 0.3)
GRIP, POMMEL = 0.19, 0.05
SHEATH = [(0.0, (0.032, 0.017)), (0.55, (0.029, 0.016)), (0.865, (0.026, 0.014))]
CHAPE_LENGTH = 0.1
BANDS = (0.56, 0.74)
GUARD = [(0.0, 0.0, (0.017, 0.013)), (0.058, 0.006, (0.012, 0.01)), (0.092, 0.032, (0.008, 0.007))]
BELT = [V(-0.118, -0.083, 1.095), V(-0.06, -0.118, 1.03), V(0.012, -0.128, 0.95), V(0.07, -0.118, 0.875)]
BELT_END = 0.86


def sword_frame():
    down = (CHAPE - MOUTH).normalized()
    radial = V(CHAPE.x, CHAPE.y, 0).normalized()
    flat = (radial - radial.dot(down) * down).normalized()
    width = down.cross(flat).normalized()
    return down, width, flat


def scabbard_material():
    M['scabbard'] = material('scabbard', SCABBARD, roughness=0.6, metallic=0.05)


def scabbard():
    down, width, _ = sword_frame()
    length = (CHAPE - MOUTH).length
    points = [MOUTH + t * length * down for t, _ in SHEATH]
    bent_tube('scabbard', points, [r for _, r in SHEATH], M['scabbard'], n=6, side=width)
    tube('locket', MOUTH - 0.006 * down, MOUTH + 0.07 * down, [(0, 0.038), (0.6, 0.036), (1, 0.034)], M['trim'],
         n=6, squash=0.55)
    for k, at in enumerate(BANDS):
        band = MOUTH + at * length * down
        tube(f'scabbard-band-{k}', band, band + 0.035 * down, [(0, 0.033), (1, 0.032)], M['trim'], n=6, squash=0.58)
    tip = MOUTH + length * down
    rings = path_rings([tip - CHAPE_LENGTH * down, tip - 0.02 * down], [(0.031, 0.018), (0.014, 0.01)], n=6,
                       side=width)
    verts, faces, _ = loft(rings)
    verts.append(tip)
    faces += [(6 + i, 6 + (i + 1) % 6, 12) for i in range(6)]
    part('chape', verts, faces, M['trim'], inside=nearest_on_polyline([tip - CHAPE_LENGTH * down, tip]))


def hilt(guard, point_way, width, flat):
    arms = [guard + s * out * width + rise * point_way for s in (-1, 1) for out, rise, _ in GUARD[1:]]
    points = [arms[1], arms[0], guard, arms[2], arms[3]]
    radii = [r for _, _, r in GUARD[:0:-1]] + [r for _, _, r in GUARD]
    ends = [points[0] + 0.014 * (points[0] - points[1]).normalized(),
            points[-1] + 0.014 * (points[-1] - points[-2]).normalized()]
    bent_tube('guard', points, radii, M['trim'], n=4, phase=45, side=flat, start=ends[0], end=ends[1])
    end = guard - GRIP * point_way
    tube('grip', guard - 0.008 * point_way, end, [(0, 0.016), (0.5, 0.019), (1, 0.017)], M['scabbard'], n=6)
    cone('pommel', end + 0.006 * point_way, end - POMMEL * point_way, 0.028, M['trim'], n=6,
         back=end + 0.016 * point_way)


def sword_belt():
    path = BELT + [MOUTH + V(-0.006, -0.012, 0.03)]
    rings = path_rings(path, [(0.022, 0.006)] * len(path), n=4, phase=0, side=V(0.77, 0, 0.64))
    verts, faces, _ = loft(rings)
    with bone('spine', follows=lambda p: 'hips' if p.z < BELT_END else None):
        part('sword-belt', verts, faces, M['scabbard'], inside=nearest_on_polyline(path))


def sword():
    scabbard_material()
    down, width, flat = sword_frame()
    with bone('hips'):
        scabbard()
        hilt(MOUTH - 0.02 * down, down, width, flat)
    sword_belt()


def main():
    rig = elrond.build(sword=sword)
    finish('elrond-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()

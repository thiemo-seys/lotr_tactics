"""Arwen: her 2★ model, with her gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Arwen (arwen.py), Elrond's daughter on white Asfaloth with Hadhafang in her hand, plus one piece
of gear: Hadhafang's scabbard, long, slender and a little curved like the blade, of dark leather, hung
from her girdle at her left hip and lying back along Asfaloth's flank over the saddle-cloth, its
locket at the mouth and its chape at the point in `trim`. It is a long dark stroke across the white
horse, so it reads from her left, from above and from behind, and doesn't hide the cloak or the gown.
The client colours the locket and the chape iron, silver or gold by star level, as every fitting.

It is rigged as the 1★ is: this script imports arwen.py, builds her with the scabbard on (arwen.build()),
bound to her hips, which it hangs from, so it rides with her, and finishes her with the 1★'s rig, so she
has the same bones and clips and moves as she does at 1★ (../README.md, Gear models).

    blender --background --factory-startup --python-exit-code 1 --python arwen-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so her right hand, with the sword, is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (  # noqa: E402
    MOUNTED_GEAR_BUDGET,
    V,
    bone,
    cone,
    finish,
    loft,
    material,
    nearest_on_polyline,
    part,
    path_rings,
    tube,
    wind,
)

arwen = importlib.import_module('arwen')  # the 1★ model, which this one is with her gear
M = arwen.M  # her materials, made as she builds

SHEATH = 0x3A2E34  # dark leather, a little violet, so it shows on the white horse

# The scabbard, from its mouth at her left hip back and down along the horse's flank to its point, bowed
# out a little from the flank in the middle, as the blade curves.
MOUTH, POINT, BOW = V(0.2, 0.0, 0.86), V(0.3, 0.44, 0.55), V(0.03, 0.0, 0.02)


def scabbard():
    """Hadhafang's scabbard at her left hip, made before she leans (arwen.build())."""
    M['sheath'] = material('sheath', SHEATH, roughness=0.75)
    points = [MOUTH.lerp(POINT, t) + 4 * t * (1 - t) * BOW for t in (0, 0.25, 0.5, 0.75, 1)]
    edge = V(0, 0, -1)  # its edge down, as it hangs
    radii = [(0.03, 0.012), (0.029, 0.012), (0.026, 0.011), (0.021, 0.01), (0.014, 0.008)]
    with bone('hips'):
        rings = path_rings(points, radii, 4, side=edge)
        verts, faces, _ = loft(rings)
        tip = POINT + 0.035 * (POINT - points[-2]).normalized()
        verts.append(tip)
        last = (len(rings) - 1) * 4
        faces += [(last + i, last + (i + 1) % 4, len(verts) - 1) for i in range(4)]
        part('scabbard', verts, wind(verts, faces, inside=nearest_on_polyline(points + [tip])), M['sheath'])
        along = (points[1] - points[0]).normalized()
        tube('locket', MOUTH - 0.01 * along, MOUTH + 0.05 * along, [(0, 0.036), (1, 0.034)], M['trim'], n=4, phase=45,
             squash=0.45)
        down = (POINT - points[-2]).normalized()
        cone('chape', POINT - 0.05 * down, tip + 0.01 * down, 0.02, M['trim'], n=4, phase=45, back=None)


def main():
    rig = arwen.build(gear=scabbard)
    finish('arwen-2', budget=MOUNTED_GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()

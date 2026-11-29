"""Peregrin Took, Pippin: his 2★ model, with his gear (docs/viewer-spec.md section 4, "Star levels").

The 1★ Pippin (pippin.py) plus one piece, his blade from the Barrow-downs drawn in his free left hand.
Tom Bombadil gave each hobbit "a dagger, long, leaf-shaped, and keen, of marvellous workmanship" (The
Fellowship of the Ring, I 8), a sword to a hobbit; it is the blade Pippin lays at Denethor's feet when
he offers his service, and "the written blade of Westernesse" with which he kills a troll before the
Black Gate (The Return of the King, V 1 and V 10). Plain bright steel, with no glow, held up and
forward from the fist that hangs at his side, its flat to the front, so it shows beside him from the
front and from behind.

Everything else is as at 1★: the team colour on his waistcoat, and `trim` on his fittings: the belt
buckle, the waistcoat's buttons and the ring that gathers the pouch's neck, and the blade's
cross-guard and pommel.

It is rigged as the 1★ is: this script imports pippin.py, builds him with the blade in his left fist
(pippin.build()), and finishes him with the 1★'s rig, so he has the same bones and clips and moves as
he does at 1★ (../README.md, Gear models). While his 1★ model wore a cloak over his left arm, which
had its joints but no parts, this piece brought the arm out with a sleeve and a fist of its own. His
1★ arm now hangs at his side, sleeve and fist, so the blade goes through the 1★ fist, and the fist and
the blade ride the forearm, the wrist held stiff (the note on BLADE_ALONG says why).

    blender --background --factory-startup --python-exit-code 1 --python pippin-2.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand is at -X.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import (  # noqa: E402
    GEAR_BUDGET,
    V,
    bone,
    box,
    cone,
    finish,
    loft,
    material,
    nearest_on_line,
    part,
    tube,
)

pippin = importlib.import_module('pippin')  # the 1★ model, which this one is with its gear
M = pippin.M  # its materials, made as it builds

BLADE = 0xCED3D6  # the barrow-blade: plain bright steel


# The gear for 2 stars: the barrow-blade, in his left hand --------------------------------------------

# Through the 1★ fist (pippin.L_WRIST and L_FIST), where the twist carries it, along its thumb: up,
# forward and out to his left, clear of his side. The fist and the blade ride the forearm, the wrist
# held stiff (pippin.build() binds the fist there when it is given the blade): the clips turn the
# empty 1★ hand freely, and as he dies it falls out by his knee and turns over, which on the hand put
# the point 23 cm into the ground; on the forearm it stays 8 cm above it.
BLADE_ALONG = V(0.45, -0.45, 0.77).normalized()
BLADE_LENGTH = 0.34  # from the guard to the point
# Stations along the blade: fraction of its length, half-width and half-thickness at the ridge. It
# is leaf-shaped, widest past the middle.
BLADE_STATIONS = [(0.0, 0.022, 0.008), (0.55, 0.03, 0.008), (0.84, 0.02, 0.006)]


def barrow_blade():
    """The blade in his left fist, called after the twist, before he leans."""
    M['steel'] = material('steel', BLADE, roughness=0.4, metallic=0.1)
    wrist, end = pippin.twisted(pippin.L_WRIST), pippin.twisted(pippin.L_FIST)
    fist = wrist + 0.03 * (end - wrist).normalized()  # the fist's middle, as the 1★ builds it

    # The flat of the blade faces forward, so that it shows broad from in front and from behind.
    along = BLADE_ALONG
    forward = V(0, -1, 0)
    flat = (forward - forward.dot(along) * along).normalized()
    width = flat.cross(along)
    guard = fist + 0.055 * along
    rings = []
    for t, w, th in BLADE_STATIONS:
        c = guard + t * BLADE_LENGTH * along
        rings.append([c + w * width, c + th * flat, c - w * width, c - th * flat])
    verts, faces, _ = loft(rings)
    tip, last = len(verts), (len(rings) - 1) * 4
    verts.append(guard + BLADE_LENGTH * along)
    faces += [(last + i, last + (i + 1) % 4, tip) for i in range(4)]

    with bone('forearm_l'):  # held in his fist, the wrist stiff
        part('blade', verts, faces, M['steel'], inside=nearest_on_line(guard, guard + along))
        # A short cross-guard, a leather grip and a pommel.
        box('guard', guard, [along, width, flat], (0.011, 0.056, 0.016), M['trim'], 0.8)
        end = fist - 0.058 * along
        tube('grip', end, guard, [(0, 0.015), (1, 0.015)], M['leather'], n=4, phase=45)
        cone('pommel', end, end - 0.03 * along, 0.023, M['trim'], n=4, phase=45, back=end + 0.012 * along)


def main():
    rig = pippin.build(blade=barrow_blade)  # the 1★ Pippin, with the blade in his left hand
    finish('pippin-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()

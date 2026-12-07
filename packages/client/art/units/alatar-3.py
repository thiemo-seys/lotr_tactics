"""Alatar going into the East: his 3★ model, the book moment (docs/viewer-spec.md section 4, "Star
levels").

The same Alatar as alatar.py, in his sea-blue robe and falling cap with his driftwood staff, at the
height of what the books tell of him: the Blue Wizards went into the East of Middle-earth and never came
back into the West, and it is guessed that they did much there against Sauron, among peoples who had
fallen under his shadow (Unfinished Tales, IV 2, "The Istari"). He is set out on that road, a
travelling cloak of dusty grey over his shoulders, open at the front and pinned with a clasp of
`trim`, and he holds up on his open left hand a flame of the light he brought over the Sea, kindled
blue, as the crystal in his staff burns with it.

This script builds the 1★ model with his left arm raised, the hand held up before his shoulder palm up
(alatar.L_ELBOW and L_WRIST, read as he is built), and the cloak and the flames on (`gear`), and
finishes it static, without its rig (kit.unbound()), as the book models are.

    blender --background --factory-startup --python-exit-code 1 --python alatar-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, on the staff, is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, cone, finish, loft, material, part, unbound  # noqa: E402

alatar = importlib.import_module('alatar')  # the 1★ model
M = alatar.M

CLOAK = 0x8A8174  # dusty grey, worn by the road
FIRE = 0x7CCBEB  # the flame: a clear blue, lighter than any sea-blue livery

# The left arm raised: the elbow out from his side, the forearm up before his shoulder, the hand palm up.
RAISED_ELBOW, RAISED_WRIST = V(0.34, -0.03, 0.94), V(0.31, -0.25, 1.1)

# The cloak from the neckline down, open at the front: z at the front and at the back, half-width,
# half-depth, centre y, how deep its folds stand out, and half the opening (degrees); as Saruman's cape
# (saruman.py), but down to his knees behind.
CLOAK_LEVELS = [
    (1.16, 1.18, 0.122, 0.112, 0.02, 0.0, 30),  # the neckline
    (1.07, 1.1, 0.262, 0.192, 0.012, 0.0, 44),  # over the shoulders
    (0.72, 0.6, 0.31, 0.25, 0.03, 0.02, 62),  # behind his hips
    (0.52, 0.36, 0.33, 0.276, 0.036, 0.03, 70),  # the hem, behind his knees
]
N_CLOAK = 11  # points round, from the left edge of the opening round the back to the right


def cloak_ring(front, back, rx, ry, cy, fold, opening):
    ring = []
    for i in range(N_CLOAK):
        a = math.radians(-90 + opening + (360 - 2 * opening) * i / (N_CLOAK - 1))
        z = front + (back - front) * (1 + math.sin(a)) / 2
        k = 1 + (fold / ry if i % 2 else 0)
        ring.append(V(k * rx * math.cos(a), cy + k * ry * math.sin(a), z))
    return ring


def flame(name, base, height, radius, lean):
    """A flame of blue fire: four tongues rising from `base`, the middle one tallest and leaning
    `lean`, the others lower and flaring out from it."""
    for k, (dx, dy, h, w) in enumerate(((0.0, 0.0, 1.0, 1.0), (1.0, 0.2, 0.62, 0.7), (-0.9, 0.3, 0.68, 0.7),
                                        (0.1, -1.0, 0.55, 0.65))):
        root = base + V(dx * radius, dy * radius, 0)
        flare = V(dx, dy, 0) * 0.45
        tip = root + h * height * (V(lean.x, lean.y, 1) + flare).normalized()
        cone(f'{name}-{k}', root, tip, radius * w, M['fire'], n=5, phase=18 * k, back=root - V(0, 0, 0.25 * radius))


def road():
    """The cloak, the clasp and the flames, made as he is built (alatar.build())."""
    M['cloak'] = material('cloak', CLOAK, roughness=0.9)
    M['fire'] = material('fire', FIRE, roughness=0.5, emission=FIRE, emission_strength=1.5)
    rings = [cloak_ring(*level) for level in CLOAK_LEVELS]
    verts, faces, _ = loft(rings, closed=False)
    part('cloak', verts, faces, M['cloak'], inside=lambda c: V(0, 0.02, c.z))
    # The clasp at his throat, on the cloak's left edge, where it is pinned.
    edge = rings[1][0]
    cone('cloak-clasp', edge + V(0, 0.004, -0.02), edge + V(0.0, -0.016, -0.02), 0.028, M['trim'], n=6, back=None)

    # The flame on his open hand, above the palm.
    ahead = RAISED_WRIST - RAISED_ELBOW
    ahead = V(ahead.x, ahead.y, 0).normalized()
    palm = RAISED_WRIST + 0.05 * ahead + V(0, 0, 0.02)
    flame('flame', palm, 0.2, 0.04, V(0.0, 0.08, 0))
    # The crystal in his staff burning with it: tongues round its top.
    top = alatar.STAFF_GRIP + (alatar.CRYSTAL_AT + 0.02) * alatar.STAFF_UP
    flame('staff-fire', top, 0.15, 0.03, V(-0.05, 0.05, 0))


def main():
    alatar.L_ELBOW, alatar.L_WRIST = RAISED_ELBOW, RAISED_WRIST
    alatar.build(gear=road)
    unbound()
    finish('alatar-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()

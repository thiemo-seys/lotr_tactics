"""Glóin at the Council of Elrond: his 3★ model, the book moment (docs/viewer-spec.md section 4, "Star
levels").

The same Glóin as gloin.py, in his travelling cloak with his forked beard and broad axe, at his height in
the books: the envoy of King Dáin at the Council of Elrond, where Frodo sat beside him, "a dwarf of
importance, richly clad" (The Fellowship of the Ring, II 1 and 2). Indoors in Rivendell his hood is
thrown back, his grey-red hair bound at his nape, and he wears the riches the book gives him: "round his
neck hung a chain of silver and diamonds", and "a silver belt", here a broad belt of plates of `trim` set
with white stones over his coat. Since gems and plates of `trim` are coloured gold at 3★, the chain and
the belt are its fittings, the diamonds white.

This script builds the 1★ model with the hood thrown back (gloin.build(hood_made=...)) and the chain and
belt on (`attire`), and finishes it static, without its rig (kit.unbound()), as the book models are.

    blender --background --factory-startup --python-exit-code 1 --python gloin-3.py [-- <out.glb>]

Coordinates are Blender's: z up, the model faces -Y, so his right hand, with the axe, is at -X.
"""

import importlib
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import BOOK_BUDGET, V, bone, box, cone, ellipse, finish, loft, material, part, unbound  # noqa: E402

gloin = importlib.import_module('gloin')  # the 1★ model
M = gloin.M

DIAMOND = 0xEEF2F6


def bare_head():
    """His head with the hood thrown back: his grey-red hair over his crown, bound at his nape, and the
    hood bunched on the back of his neck, made in place of the hood (gloin.build())."""
    M['diamond'] = material('diamond', DIAMOND, roughness=0.2)
    rings = [ellipse(0, 0.025, z, rx, ry, 8, 22.5) for z, rx, ry in
             ((0.93, 0.158, 0.15), (1.0, 0.148, 0.142), (1.07, 0.1, 0.1))]
    verts, faces, _ = loft(rings)
    verts.append(V(0, 0.03, 1.095))
    last = 2 * 8
    faces += [(last + i, last + (i + 1) % 8, len(verts) - 1) for i in range(8)]
    part('hair', verts, faces, M['beard'], inside=V(0, 0.025, 0.95))
    # The hair bound at his nape in a tail, in a ring of trim.
    cone('hair-tail', V(0, 0.15, 0.93), V(0, 0.2, 0.8), 0.04, M['grey'], n=5)
    box('hair-ring', V(0, 0.16, 0.91), [V(0, 0.3, -1), V(1, 0, 0), V(0, 1, 0.3)], (0.018, 0.04, 0.04), M['trim'])
    # The hood thrown back, bunched behind his neck and down his upper back, as Gimli's.
    a, g, b = V(-0.17, 0.13, 0.86), V(0, 0.19, 0.9), V(0.17, 0.13, 0.86)
    c, e, d = V(-0.22, 0.29, 0.72), V(0, 0.35, 0.76), V(0.22, 0.29, 0.72)
    f = V(0, 0.34, 0.55)
    part('hood-back', [a, g, b, c, e, d, f], [(0, 1, 4, 3), (1, 2, 5, 4), (3, 4, 6), (4, 5, 6)], M['team'],
         inside=V(0, 0.12, 0.72))


def riches():
    """The chain of silver and diamonds round his neck, over his beard, and the silver belt."""
    with bone('spine'):
        # The chain hangs in a curve from his shoulders, either side of his beard, to his chest, as
        # links of trim with a diamond set in every other one, and a great stone at its lowest.
        ends = V(-0.2, -0.17, 0.79), V(0.2, -0.17, 0.79)
        low = V(0, -0.36, 0.6)
        n = 11
        for k in range(n):
            t = (k + 0.5) / n
            sag = math.sin(math.pi * t)
            p = V(ends[0].x + (ends[1].x - ends[0].x) * t, ends[0].y + (low.y - ends[0].y) * sag,
                  ends[0].z + (low.z - ends[0].z) * sag)
            if abs(p.x) < 0.11 and p.z > 0.62:
                continue  # under his beard
            mat = M['diamond'] if k % 2 else M['trim']
            box(f'chain-{k}', p, [V(1, 0, 0), V(0, -1, 0), V(0, 0, 1)], (0.022, 0.014, 0.022), mat, 0.7)
        stone = low + V(0, -0.01, -0.04)
        box('chain-setting', stone, [V(0, -1, 0), V(1, 0, 0), V(0, 0, 1)], (0.014, 0.045, 0.05), M['trim'])
        cone('chain-diamond', stone + V(0, -0.012, 0.0), stone + V(0, -0.05, 0.0), 0.036, M['diamond'], n=6,
             back=stone + V(0, 0.0, 0.0))
    with bone('hips'):
        # The silver belt: plates of trim round his middle, each set with a white stone in front.
        for k in range(8):
            a = math.radians(-90 + 45 * (k - 3.5))
            p = V(0.312 * math.cos(a), -0.022 + 0.277 * math.sin(a), 0.46)
            out = V(math.cos(a), math.sin(a), 0)
            box(f'belt-plate-{k}', p, [out, V(-out.y, out.x, 0), V(0, 0, 1)], (0.012, 0.045, 0.04), M['trim'], 0.85)
            if abs(math.degrees(a) + 90) < 60:
                box(f'belt-stone-{k}', p + 0.014 * out, [out, V(-out.y, out.x, 0), V(0, 0, 1)], (0.006, 0.016, 0.016),
                    M['diamond'], 0.6)


def main():
    gloin.build(hood_made=bare_head, attire=riches)
    unbound()
    finish('gloin-3', budget=BOOK_BUDGET)


if __name__ == '__main__':
    main()

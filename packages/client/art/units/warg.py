import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from beasts import (
    NECK,
    body_row,
    loft,
    nearest_on_polyline,
    neck_centre,
    neck_ring,
    ring8,
    tufts,
    warg,
)
from clips import tweened
from kit import EYES, UNIT_BUDGET, V, finish, material, part, reset, team_material, trim_material
from rig import Rig

FUR = 0x564F48
DARK_FUR = 0x24211E
PALE_FUR = 0x8C8373
GLARE = 0xD8B23A
BONE = 0xD8CDAE

M = {}


def make_materials():
    M.update(
        team=team_material(),
        eyes=material('eyes', EYES, roughness=0.6),
        bone=material('bone', BONE, roughness=0.7),
        fur=material('fur', FUR, roughness=0.95),
        dark_fur=material('dark-fur', DARK_FUR, roughness=0.95),
        pale_fur=material('pale-fur', PALE_FUR, roughness=0.95),
        glare=material('warg-eyes', GLARE, roughness=0.5),
        trim=trim_material(),
    )


LOWER = 14

TAIL = ([V(0, 0.42, 0.54), V(0, 0.53, 0.55), V(0.01, 0.62, 0.47), V(0.02, 0.67, 0.35)],
        [0.055, 0.09, 0.105, 0.09], V(0.025, 0.69, 0.2))


def neck_at(k, grow=1.0):
    i = min(int(k), len(NECK) - 2)
    f = k - i
    a, b = neck_ring(*NECK[i]), neck_ring(*NECK[i + 1])
    centre = neck_centre(i).lerp(neck_centre(i + 1), f)
    return [centre + (p.lerp(q, f) - centre) * grow for p, q in zip(a, b)]


def war_collar():
    back, front = neck_at(0.7, 1.22), neck_at(1.8, 1.2)
    verts, faces, _ = loft([back, front])
    for i, drop in ((3, V(0, 0.02, -0.15)), (2, V(0.02, 0.03, -0.07)), (4, V(-0.02, 0.03, -0.07))):
        a, b = i, 6 + i
        verts.append((verts[a] + verts[b]) / 2 + drop)
        faces.append((a, b, len(verts) - 1))
    knot = back[0].lerp(front[0], 0.4) + V(0, 0, 0.015)
    for s, length in ((1, 0.32), (-1, 0.26)):
        root = [knot + V(s * 0.012, 0.0, 0.0), knot + V(s * 0.095, 0.02, -0.035)]
        mid = [p + V(s * 0.03, 0.5 * length, -0.035) for p in root]
        end = [p + V(s * 0.03, 0.5 * length, -0.045) for p in mid]
        first = len(verts)
        verts += root + mid + end + [(end[0] + end[1]) / 2 + V(s * 0.005, 0.06, -0.03)]
        faces += [(first, first + 1, first + 3, first + 2), (first + 2, first + 3, first + 5, first + 4),
                  (first + 4, first + 5, first + 6)]
    axis = [neck_centre(0).lerp(neck_centre(1), 0.7), neck_centre(1).lerp(neck_centre(2), 0.8)]
    part('collar', verts, faces, M['team'], inside=nearest_on_polyline(axis))
    spikes = []
    middle = [(p + q) / 2 for p, q in zip(back, front)]
    centre = (axis[0] + axis[1]) / 2
    for i in (1, 2, 4, 5):
        c = middle[i]
        out = (c - centre).normalized()
        along = (front[i] - back[i]).normalized()
        side = out.cross(along).normalized()
        base = [c + 0.025 * along, c - 0.02 * along + 0.022 * side, c - 0.02 * along - 0.022 * side]
        spikes.append((base, c + 0.075 * out))
    tufts('collar-spikes', spikes, M['trim'])
    return back[1].lerp(front[1], 0.5)


def crest():
    spikes = []
    for y, height, back, aside in ((-0.3, 0.085, 0.1, 0.012), (-0.17, 0.065, 0.11, -0.015), (-0.04, 0.075, 0.12, 0.01),
                                   (0.09, 0.05, 0.11, -0.01), (0.22, 0.06, 0.1, 0.012), (0.35, 0.04, 0.09, 0.0)):
        ring = ring8(*body_row(y))
        top = (ring[1] + ring[2]) / 2
        base = [top + V(0.045, 0.03, -0.005), top + V(-0.045, 0.03, -0.005), top + V(0, -0.05, -0.005)]
        spikes.append((base, top + V(aside, back, height)))
    tufts('warg-crest', spikes, M['dark_fur'])


CLIPS = tweened({
    'idle': ('saddle', {'seconds': 2.0, 'breath': 1.2, 'sway': 0.8, 'pant': 5.0}),
    'move': ('gallop', {'bound': 1.0, 'tail': 24.0}),
    'attack': ('maul', {}),
    'stun': ('reel', {}),
    'death': ('fall', {}),
    'victory': ('howl', {}),
})


def build():
    reset()
    make_materials()
    beast = warg(M, turn=0, lower=LOWER, neck=war_collar, tail=TAIL, back=crest)
    return Rig(kind='beast', mount=beast.rig, clips=CLIPS)


def main():
    finish('warg', budget=UNIT_BUDGET, rig=build())


if __name__ == '__main__':
    main()

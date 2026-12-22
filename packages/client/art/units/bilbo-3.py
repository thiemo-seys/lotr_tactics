import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from clips import fit, made
from kit import BOOK_BUDGET, V, bone, box, finish, icosphere, loft, material, part

bilbo = importlib.import_module('bilbo')
gear = importlib.import_module('bilbo-2')
frodo3 = importlib.import_module('frodo-3')
frodo = bilbo.frodo
M = bilbo.M

MITHRIL = 0xD2D3CF
MAIL = 0x969893
ARKENSTONE = 0xF3F1EA


def make_materials():
    M.update(
        mithril=material('mithril', MITHRIL, roughness=0.25, metallic=0.15),
        mail=material('mail', MAIL, roughness=0.35, metallic=0.15),
        arkenstone=material('arkenstone', ARKENSTONE, roughness=0.15, emission=ARKENSTONE, emission_strength=0.55),
    )


def row(band):
    return 'mithril' if band % 2 else 'mail'


OPENING = {0, 9}
EDGE_WIDTH = 0.3
EDGE_LIFT = 0.004
BUTTONS = [0.38, 0.444]


def chest(rings):
    n = len(rings[0])
    verts, faces, bands = loft(rings)
    names = [row(b) if k % n in OPENING else 'waistcoat' for k, b in enumerate(bands)]
    used = list(dict.fromkeys(names))
    part('chest', verts, faces, [M[name] for name in used], [used.index(name) for name in names],
         inside=lambda c: V(0, -0.01, min(c.z, 0.5)))
    tree = frodo.surface(verts, faces)
    for s, (edge, inner) in ((1, (1, 2)), (-1, (n - 1, n - 2))):
        strip = []
        for ring in rings:
            p, q = ring[edge], ring[inner]
            out = V(p.x, p.y + 0.02, 0).normalized()
            strip += [p + EDGE_LIFT * out, p.lerp(q, EDGE_WIDTH) + EDGE_LIFT * out]
        faces = [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(len(rings) - 1)]
        part(f'waistcoat-edge-{s}', strip, faces, M['waistcoat'], outward=V(s * 0.4, -1, 0))
    x = rings[3][1].x + 0.012
    for k, z in enumerate(BUTTONS):
        bilbo.button(f'button-{k}', tree, z, x)


def coat():
    make_materials()
    bilbo.seat(front=row)
    with bone('spine'):
        chest([frodo.round_ring(*level) for level in bilbo.CHEST])
    with bone('hips'):
        frodo3.skirt()


L_ELBOW, L_WRIST = V(0.25, -0.05, 0.45), V(0.3, -0.18, 0.57)
PALM = (0.04, 0.036, 0.013)
FINGERS = (0.026, 0.034, 0.011)
FINGER_RISE = 0.45
GEM_RADIUS = 0.07
GEM_SINK = 0.016
UP = V(0, 0, 1)


def arkenstone(sleeves):
    fist, forearm = bilbo.arm('left', bilbo.L_SHOULDER, L_ELBOW, L_WRIST, None, sleeves)
    ahead = (forearm - forearm.dot(UP) * UP).normalized()
    with bone('hand_l'):
        palm_up(ahead)


def palm_up(ahead):
    across = UP.cross(ahead)
    palm = L_WRIST + 0.034 * ahead + 0.004 * UP
    box('palm', palm, [ahead, across, UP], PALM, M['skin'], 0.9)
    curl = (ahead + FINGER_RISE * UP).normalized()
    tips = palm + (PALM[0] + 0.6 * FINGERS[0]) * ahead + 0.02 * UP
    box('fingers', tips, [curl, across, across.cross(curl)], FINGERS, M['skin'], 0.8)
    thumb = palm + 0.004 * ahead + 0.042 * across + 0.016 * UP
    box('thumb', thumb, [(ahead + 0.8 * UP).normalized(), across, UP], (0.024, 0.011, 0.011), M['skin'], 0.8)
    centre = palm + (PALM[2] + GEM_RADIUS - GEM_SINK) * UP
    unit, faces = icosphere(1)
    part('arkenstone', [centre + GEM_RADIUS * p for p in unit], faces, M['arkenstone'], inside=centre)


R_ELBOW, R_WRIST = V(-0.235, -0.02, 0.39), V(-0.275, -0.14, 0.33)
STING = V(-0.7, -0.62, 0.35).normalized()
STING_LENGTH = 0.33
CLEARANCE = 0.003
LIFTS = 20
SLEEVES = ('mithril', 'shirt', 'shirt')


def sting(fist, along):
    return gear.sting(fist, along, STING_LENGTH)


def dressed(sword=None):
    return bilbo.build(blade=sting, coat=coat, sleeves=SLEEVES, hand=arkenstone, sword=sword)


def clear_of_ground(rig, spec):
    clip = made(rig, 'stun', spec)

    def pose(f):
        ch = clip.pose(f)
        for _ in range(LIFTS):
            low = rig.lowest(ch, ['hand_r'])
            if low >= 0:
                break
            up = rig.solve(ch)['spine'].turn.inverted() @ V(0, 0, CLEARANCE - low)
            ch['hand_r_at'] = ch['hand_r_at'] + up
        return ch

    return clip.with_pose(pose)


def held_up(rig):
    fitted = fit({name: rig.specs[name] for name in ('stun', 'death')}, between=True)
    rig.specs.update(fitted, stun=lambda rig: clear_of_ground(rig, fitted['stun']))
    return rig


def main():
    moment = stance(lambda: dressed((R_ELBOW, R_WRIST, STING)))
    finish('bilbo-3', budget=BOOK_BUDGET, rig=held_up(dressed()).booked(moment))


if __name__ == '__main__':
    main()

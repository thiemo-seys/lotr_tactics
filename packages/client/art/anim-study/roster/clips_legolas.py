"""Legolas's options in the roster study (README.md here).

A is the archers' Berserker (clips_faramir.py): the low, wide crouch and the bounce, the bow up
before him and the arrow at the half draw he stands at, tugged deeper with each bounce; the roar with
the arms flung wide, then the bow thrust up twice and held high.

B is the Elf's poise: light on his feet, the weight flicking from foot to foot on his toes, the bow
gliding from foe to foe; winning, he spins on the spot in a light leap and lands low in a hero's
pose, the bow up and the arrow swept back.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. The bow is in the left hand.
"""

import math

from mathutils import Vector

from clips import Body, Bow, Keys, frames_for, sole_lift, wave
from clips_faramir import arrow_way, at_draw, berserker_bow_idle, berserker_bow_victory, upright, won
from rig import Clip, V
from study_clips import bob


def poised_idle(rig, seconds=2.4, draw=0.0):
    """Light on his feet: the weight flicking from one foot to the other twice a loop, the heel of the
    foot it leaves lifting, the hips swaying; the bow at his half draw gliding across the field and
    back, rising and dipping as it goes, the head a beat ahead of it."""
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        shift = wave(f, n, 2)  # to his left on the rise
        sweep = wave(f, n, 1)  # the bow across the field: to his left on the rise
        ch = b.planted()
        for s, lift in (('l', max(0.0, -shift)), ('r', max(0.0, shift))):
            pitch = 22.0 * lift ** 1.5
            ch[f'foot_{s}'] = V(pitch, 0, 0)
            ch[f'foot_{s}_at'] = b.rest[f'foot_{s}_at'] + V(0, 0, sole_lift(rig, s, pitch) + 0.01 * lift)
        ch['hips_at'] = V(0.06 * leg * shift, 0, -0.07 * leg + 0.025 * leg * abs(shift))
        ch['hips'] = V(2, -5.0 * shift, 10.0 * sweep)
        ch['spine'] = V(4 + 2.0 * wave(f, n, 4), 5.0 * shift, 14.0 * sweep)
        ch['head'] = V(-4 + 3 * wave(f, n, 1, 0.5), -3.0 * shift, 12.0 * wave(f, n, 1, 0.12))
        ch.update(w.swung(5.0 * wave(f, n, 2, 0.25), 0.02))
        return ch

    return Clip(n, pose, loop=True), lambda f: draw + 0.12 * (bob(f, n, 2, 0.25) - 0.5)


def spin_victory(rig, seconds=2.2):
    """A gather, then a light leap in which he spins once on the spot, the bow held up beside him; he
    lands low, then rises into a hero's pose and holds it: the front knee bent, the bow held up and
    out at arm's length, the arrow swept back low behind him, the head turned to the field."""
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    up = V(0, 0, 0.14 * leg)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    tucked = arrow_way(w, b, (0.1, -0.3, -1.0), b.wrist(draw, 0.12, -0.12, -0.32))
    k.key(7, hips_at=V(0, 0, -0.14 * leg), spine=V(14, 0, 0), head=V(-4, 0, 0), **w.swung(-25, 0.0, 0.05), **tucked)
    raised = upright(b, w, b.near(0.32, 0.0, 0.62), 8.0)
    k.key(13, 'out', hips_at=V(0, 0, 0.1 * leg), spine=V(-4, 0, 0), head=V(-8, 0, 0), **raised,
          **arrow_way(w, b, (0.2, 0.1, -1.0), b.near(0.3, 0.0, -0.75, draw), (0.5, 0.6, -0.4)))
    k.key(16, 'in', hips_at=V(0, 0, 0.12 * leg))
    k.key(21, 'out', hips_at=V(0, 0, -0.16 * leg), spine=V(12, 0, 0), head=V(-6, 0, 0))
    # The hero's pose: the left foot forward and the knee bent, the right back, the body low over it.
    stance = {'foot_l_at': b.rest['foot_l_at'] + V(0.03, -0.12, 0),
              'foot_r_at': b.rest['foot_r_at'] + V(-0.03, 0.12, 0)}
    hero = upright(b, w, b.near(0.55, -0.12, 0.55), 6.0)
    back = arrow_way(w, b, (0.3, 0.55, -0.8), b.near(0.45, 0.22, -0.55, draw), (0.4, 0.8, -0.2))
    k.key(30, 'out', hips_at=V(0, 0.03, -0.12 * leg), hips=V(0, 0, b.yaw(10)), spine=V(-4, 0, b.yaw(8)),
          head=V(-8, 0, b.yaw(18)), **stance, **hero, **back)
    k.key(40, hips_at=V(0, 0.03, -0.1 * leg), spine=V(-6, 0, b.yaw(8)), head=V(-10, 0, b.yaw(20)),
          **upright(b, w, b.near(0.55, -0.12, 0.6), 6.0))
    k.key(n, hips_at=V(0, 0.03, -0.1 * leg), spine=V(-6, 0, b.yaw(8)), head=V(-10, 0, b.yaw(20)))
    feet_up = Keys().key(8, u=0.0).key(13, 'out', u=1.0).key(18, 'in', u=0.0)
    turn = Keys().key(9, y=0.0).key(20, y=360.0)

    def pose(f):
        ch = k(f)
        lift = feet_up.value('u', f) * up
        y = turn.value('y', f)
        c, s = math.cos(math.radians(y)), math.sin(math.radians(y))

        def turned_xy(p):
            p = Vector(p)
            return V(c * p.x - s * p.y, s * p.x + c * p.y, p.z)

        hips = Vector(ch.get('hips', (0, 0, 0)))
        ch['hips'] = V(hips.x, hips.y, hips.z + y)
        for side in ('l', 'r'):
            at = Vector(ch.get(f'foot_{side}_at', b.rest[f'foot_{side}_at']))
            ch[f'foot_{side}_at'] = turned_xy(at) + lift
            foot = Vector(ch.get(f'foot_{side}', (0, 0, 0)))
            ch[f'foot_{side}'] = V(foot.x, foot.y, foot.z + y)
            ch[f'knee_{side}'] = turned_xy(ch.get(f'knee_{side}', b.rest[f'knee_{side}']))
        return ch

    return Clip(n, pose)


OPTIONS = {
    'a': {'idle': at_draw(lambda rig: berserker_bow_idle(rig, draw=-0.05, pulse=0.25, raise_=0.0)),
          'victory': won(berserker_bow_victory)},
    'b': {'idle': at_draw(poised_idle), 'victory': won(spin_victory)},
}

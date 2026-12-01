"""Háma's options in the roster study (README.md here).

A is Gimli's Berserker (../study_clips.py) with a spear: the low, wide crouch and the bounce, the spear
cocked high by his head, its point leaning at the foe, and the shield up; the roar with the arms flung
wide, then the shaft beaten twice on the shield's rim, and the spear raised.

B is the Doorward of Meduseld who bars the way: the spear planted beside him and its butt knocked on
the ground, the shield set before him, the head lifting in challenge; winning, three knocks of the
spear on the ground with a stamp and a shout on each, as the guard calls at the door, then the
spear thrust high.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. The spear is in the right hand.
"""

import math

from clips import Body, Keys, Pole, fit, frames_for, wave
from rig import Clip, V
from study_clips import bob, bump, feet, shield_at


def spear_at(b, at, lean=0.0, out=0.0, elbow=(0.9, 0.3, -0.4)):
    """The spear hand at `at`, the shaft upright but for leaning `lean` degrees towards the front and
    `out` degrees out to his side (in when negative), the flat of its head across."""
    t, o = math.radians(lean), math.radians(out)
    axis = V(math.sin(o), -math.sin(t), math.cos(t) * math.cos(o))
    return b.arm(b.hand, at, b.aim(axis, (0, -1, 0)), elbow)


def berserker_spear_idle(rig, hand='r', seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in, the spear cocked high by
    his head, its point leaning at the foe and circling, the shield up before him, the head darting
    from foe to foe."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.045

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.15 * leg + 0.045 * leg * hop)
        ch['hips'] = V(4, 0, 7.0 * wave(f, n, 1))
        ch['spine'] = V(12 - 3.0 * hop, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-12 + 2.0 * hop, 0, 14.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-6 + 4.0 * hop, 0, 0)
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        ch.update(spear_at(b, b.near(0.3 + 0.04 * c, -0.25, 0.32 + 0.05 * s - 0.04 * hop), 2 + 6 * s, 4 + 6 * c))
        ch.update(shield_at(b, -0.15 + 0.03 * s, -0.62, -0.42 + 0.03 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_spear_victory(rig, hand='r', seconds=2.2):
    """A crouch, then a roar: arms flung wide, the spear and the shield high, head thrown back and the
    body shaking with it; then the shaft beaten twice on the shield's rim, and the spear thrust high
    as he roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**spear_at(b, b.near(0.7, -0.05, 0.45), -4, 12, (0.6, 0.4, -0.7)),
            **shield_at(b, 0.72, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))}
    guard = shield_at(b, -0.08, -0.62, -0.3)
    cocked = spear_at(b, b.near(0.35, -0.3, 0.1), 10, 10)
    beat = spear_at(b, b.near(-0.2, -0.75, -0.15), 12, -30, (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(20, 0, 0), head=V(4, 0, 0), cape=V(-6, 0, 0),
          **spear_at(b, b.wrist(hand, 0.0, -0.1, -0.05), 8, 0), **shield_at(b, -0.1, -0.35, -0.75))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-16, 0, 0), head=V(-28, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-28, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0))
    k.key(41, hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(-6)), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **cocked, **guard)
    k.key(45, 'in', spine=V(10, 0, b.yaw(10)), **beat)
    k.key(50, 'out', spine=V(2, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(10)), **beat)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0), cape=V(12, 0, 0),
          **spear_at(b, b.near(0.3, -0.05, 0.98), 0, 4), **shield_at(b, -0.08, -0.55, -0.22))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


def doorward_idle(rig, hand='r', seconds=2.8):
    """Barring the door: feet set wide behind the shield, the spear planted beside him; twice a loop
    he lifts it and knocks its butt on the ground, his body dropping into the knock and his head
    lifting in challenge after it, chest heaving."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = (f % (n / 2)) / (n / 2)  # through each knock
        lift = math.sin(math.pi * (u - 0.08) / 0.22) if 0.08 < u < 0.3 else 0.0  # up and down onto the ground
        knock = bump(u, 0.2, 0.55)  # the body's drop into the knock
        breath = wave(f, n, 2, 0.3)
        ch = feet(b, V(0.05, -0.04, 0), V(-0.05, 0.03, 0))
        ch['hips_at'] = V(0, -0.02 * leg * knock, -0.1 * leg - 0.07 * leg * knock + 0.01 * leg * breath)
        ch['hips'] = V(3, 0, b.yaw(-4))
        ch['spine'] = V(6 + 10 * knock - 2 * breath, 0, b.yaw(-4) + 3 * wave(f, n, 1))
        ch['head'] = V(-4 - 16 * bump(u, 0.4, 0.9) + 6 * knock, 0, 12 * wave(f, n, 1, 0.2))
        ch['cape'] = V(2 + 4 * knock, 0, 0)
        ch.update(p.lifted(0.2 * lift))
        ch.update(shield_at(b, -0.08, -0.58 - 0.14 * knock, -0.38 + 0.05 * knock))
        return ch

    return Clip(n, pose, loop=True)


def knock_victory(rig, hand='r', seconds=2.6):
    """Three knocks of the spear's butt on the ground, each with a stamp of the left foot and a shout,
    head up, the shield before him; then a gather and the spear thrust high, the shield raised,
    head thrown back, and held."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lift = V(0, -0.02, 0.18 * leg)
    guard = shield_at(b, -0.08, -0.6, -0.36)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(4, **guard)
    for start in (4, 18, 32):
        k.key(start + 5, 'out', hips_at=V(-0.03 * leg, 0, -0.02 * leg), spine=V(-2, 0, 0), head=V(-4, 0, 0),
              cape=V(2, 0, 0), **feet(b, lift, None), **p.lifted(0.26))
        k.key(start + 9, 'in', hips_at=V(0, -0.01 * leg, -0.1 * leg), spine=V(10, 0, 0), head=V(-12, 0, 0),
              cape=V(10, 0, 0), **feet(b), **p.planted())
        k.key(start + 13, hips_at=V(0, 0, -0.06 * leg), spine=V(2, 0, 0), head=V(-18, 0, 0), cape=V(4, 0, 0))
    k.key(50, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(-2, 0, 0), cape=V(-2, 0, 0),
          **{**spear_at(b, b.near(0.3, -0.1, -0.05), 4, 4), f'hand_{hand}_world': 0.0})
    k.key(58, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(16, 0, 0),
          **spear_at(b, b.near(0.3, -0.05, 0.98), 0, 4), **shield_at(b, 0.2, -0.3, 0.3, elbow=(0.7, 0.3, -0.6)))
    k.key(66, spine=V(-11, 0, 0), head=V(-20, 0, 0), cape=V(8, 0, 0), **spear_at(b, b.near(0.3, -0.05, 0.94), 0, 4))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0), cape=V(4, 0, 0))
    return Clip(n, k)


OPTIONS = {
    'a': fit({'idle': berserker_spear_idle, 'victory': berserker_spear_victory}, between=True),
    'b': fit({'idle': doorward_idle, 'victory': knock_victory}, between=True),
}

"""Uglúk's idle and victory, "Fighting Uruk-hai" (../README.md, Idle and victory).

- idle: Standing tall at the draw, he stamps on the spot, left then right, the bow jolting up as each
  foot lands, his head swinging to glare round him.
- victory: Two stamps, the bow swung down at the fallen foe with each, then the string let down and
  the bow thrust up high and pumped twice as he bellows, his fist up beside it, and held.

His idle and victory as a Guardian, option B of the roster study (../anim-study/roster/), stamped with
the shield and the cleaver; since he took up the bow, they stamp with the bow drawn instead.
"""

import math

from clips import Body, Bow, Keys, fit, frames_for, wave
from rig import Clip, V
from character.common import feet

BOW = 'l'


def stamp_idle(rig, seconds=2.4):
    """Standing tall at the draw, chest out, stamping on the spot, left then right, each foot lifted and
    brought down hard, the body jarring and the drawn bow jolting up as it lands; the head swinging to
    glare round him."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg

    def lift(f, start):
        """A foot's lift for a stamp beginning at a share `start` of the loop: up quick, down hard."""
        u = (f / n - start) % 1.0
        if u > 0.22:
            return 0.0
        return math.sin(math.pi * (u / 0.22) ** 0.7)

    def landed(f, start):
        """1 the moment the foot lands, dying away over the frames after."""
        u = (f / n - start - 0.22) % 1.0
        return math.exp(-u * 18.0) if u < 0.4 else 0.0

    def pose(f):
        up_l, up_r = lift(f, 0.0), lift(f, 0.5)
        hit = landed(f, 0.0) + landed(f, 0.5)
        shift = wave(f, n, 1, -0.06)
        ch = feet(b, V(0.02, 0, 0.2 * leg * up_l), V(-0.02, 0, 0.2 * leg * up_r))
        ch['hips_at'] = V(-0.05 * leg * shift, 0, -0.05 * leg - 0.05 * leg * hit + 0.02 * leg * (up_l + up_r))
        ch['hips'] = V(0, 5.0 * shift, 5.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(-4 + 7.0 * hit, -4.0 * shift, -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-4 - 4.0 * hit, 2.0 * shift, 14.0 * wave(f, n, 1, 0.3))
        ch.update(w.swung(-6.0 + 10.0 * hit, 0.0, 0.02 * hit))
        return ch

    return Clip(n, pose, loop=True)


def uruk_victory(rig, seconds=2.8):
    """Two stamps, the drawn bow swung down at the fallen foe with each and the body jarring; then the
    string let down (fit()) and the bow thrust up high and pumped twice as he bellows, head back, his
    drawing fist thrust up beside it; held."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    lift = V(0, -0.02, 0.15 * leg)
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(6, hips_at=V(0, 0, -0.04 * leg), spine=V(-4, 0, 0), head=V(-6, 0, 0), **w.swung(4))
    for start, foot in ((6, 'l'), (18, 'r')):
        k.key(start + 4, 'out', hips_at=V((0.04 if foot == 'l' else -0.04) * leg, 0, -0.01 * leg),
              spine=V(-6, 0, 0), head=V(-8, 0, 0), **w.swung(6),
              **feet(b, lift if foot == 'l' else None, lift if foot == 'r' else None))
        k.key(start + 8, 'in', hips_at=V(0, -0.03 * leg, -0.1 * leg), spine=V(12, 0, 0), head=V(-12, 0, 0),
              **feet(b), **w.swung(-28, 0.04))
        k.key(start + 12, 'out', hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, 0), head=V(-8, 0, 0), **w.swung(-6))
    fist_up = b.arm('r', b.near(0.3, -0.2, 0.85, 'r'), None, (0.9, 0.2, -0.3))
    fist_low = b.arm('r', b.near(0.3, -0.25, 0.55, 'r'), None, (0.9, 0.2, -0.3))
    k.key(36, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-26, 0, 0), **w.swung(62, 0.04), **fist_up)
    k.key(41, hips_at=V(0, 0, -0.05 * leg), spine=V(-4, 0, 0), head=V(-14, 0, 0), **w.swung(38), **fist_low)
    k.key(46, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-28, 0, 0), **w.swung(62, 0.04), **fist_up)
    k.key(51, hips_at=V(0, 0, -0.05 * leg), spine=V(-4, 0, 0), head=V(-14, 0, 0), **w.swung(38), **fist_low)
    k.key(58, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-28, 0, 0), **w.swung(62, 0.04), **fist_up)
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-22, 0, 0), **w.swung(60, 0.04), **fist_up)
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, bow=BOW)
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(stamp_idle, uruk_victory)

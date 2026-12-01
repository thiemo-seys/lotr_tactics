"""Gothmog's options in the roster study (README.md here): the hunched lieutenant of Morgul, a long
hooked blade held up in his right fist and the war-banner of Minas Morgul planted at his left
(units/gothmog.py).

A, Berserker: Gimli's Berserker carried over to the blade and the banner: the low, wide crouch
bouncing on his toes, the blade cocked by his head and circling, the banner planted beside him; the
roar with the blade flung wide and the banner heaved up, shaking; then the banner pounded on the
ground twice as the blade is thrust up with each, and the blade held high.

B, In character: the general who sends the Orcs on: "The age of Men is over." Hunched and leering,
his weight rolling onto the banner and back, he sweeps the blade out across the field to send his
Orcs forward and draws it back to his shoulder; then the blade pointed down at the fallen foe, the
banner rocked to and fro as he laughs, head back and shaking, and the blade swept up and out to point
on at the next foe.

Both are fitted as his shipped clips are (fit(pole='l', between=True)): the banner stays planted in
the idles; the victories hold it themselves (free), as his cast does.
"""

import math

from clips import Body, Keys, Pole, arc, fit, frames_for, sweep_dir, wave
from rig import Clip, V
from study_clips import axe_up, bob, feet

HAND = 'r'
POLE = 'l'
OUT = 0.4  # how far out from his shoulder the blade goes up, past his big head and ears (raise's `out`)


# A, Berserker ------------------------------------------------------------------------------------


def berserker_idle(rig, hand=HAND, seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in, the blade cocked by his
    head and circling, the banner planted beside him, the head darting from foe to foe."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.04

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.12 * leg + 0.04 * leg * hop)
        ch['hips'] = V(3, 0, 6.0 * wave(f, n, 1))
        ch['spine'] = V(6 - 3.0 * hop, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-8 + 2.0 * hop, 0, 12.0 * wave(f, n, 2, 0.2))
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        aim, face = arc(-30 + 8 * s)
        ch.update(b.arm(hand, b.near(0.42 + 0.04 * c, -0.25, 0.2 + 0.04 * s), b.rig.aim(hand, aim, b.out(1, 0, 0)),
                        (0.9, 0.3, -0.4)))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand=HAND, seconds=2.4):
    """A crouch under the banner, then a roar: the blade flung wide and the banner heaved up, head thrown
    back and the body shaking with it; then the banner pounded down on the ground twice, the blade
    thrust up with each, and held high as he roars again."""
    b = Body(rig, hand)
    p = Pole(rig, POLE)
    n = frames_for(seconds)
    leg = b.leg
    wide = axe_up(b, 0.55, -25, out=0.7)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(8, hips_at=V(0, 0, -0.14 * leg), spine=V(14, 0, b.yaw(-6)), head=V(2, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, -0.05, -0.15), b.tip(10)), **p.lifted(0.04))
    k.key(14, 'out', hips_at=V(0, 0, -0.01 * leg), spine=V(-14, 0, 0), head=V(-24, 0, 0), **wide, **p.lifted(0.22))
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-24, -3 * s, 6 * s),
              **p.lifted(0.22 + 0.02 * s))
    low = axe_up(b, 0.5, 15, out=OUT)
    high = axe_up(b, 0.95, -5, out=OUT)
    for start in (38, 50):
        k.key(start, 'smooth', hips_at=V(0, 0, -0.02 * leg), spine=V(2, 0, b.yaw(-8)), head=V(-8, 0, b.yaw(-8)),
              **low, **p.lifted(0.2))
        k.key(start + 4, 'in', hips_at=V(0, 0, -0.1 * leg), spine=V(-6, 0, b.yaw(2)), head=V(-18, 0, 0),
              **high, **p.planted())
    k.key(60, 'out', hips_at=V(0, 0, -0.03 * leg), spine=V(-10, 0, b.yaw(2)), head=V(-22, 0, 0),
          **axe_up(b, 0.98, -8, out=OUT))
    k.key(n, hips_at=V(0, 0, -0.03 * leg), spine=V(-8, 0, b.yaw(2)), head=V(-18, 0, 0), **axe_up(b, 0.96, -5, out=OUT))
    return Clip(n, k)


# B, In character: the general ---------------------------------------------------------------------


def blade_at(b, phi, rise, x, y, z):
    """The blade held out level-ish round the front (sweep_dir()), its fist at a point by the shoulder."""
    aim, face = sweep_dir(phi, rise)
    return b.arm(b.hand, b.near(x, y, z), b.rig.aim(b.hand, aim, face), (0.9, 0.2, -0.3))


def command_idle(rig, hand=HAND, seconds=3.2):
    """Hunched and leering, his weight rolling onto the banner and back; once a loop the blade swept
    out from his shoulder, round across the field before him as if sending his Orcs on, and drawn back
    up to his shoulder; the head following it, then turning back with a jeer."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    rest = b.near(0.4, -0.2, 0.25)
    cock = b.rig.aim(hand, *arc(-25))

    def pose(f):
        u = f / n
        roll = wave(f, n, 1, 0.25)  # onto the banner (his left) on the rise
        sweep = max(0.0, math.sin(math.pi * min(max((u - 0.1) / 0.55, 0.0), 1.0))) ** 1.5  # out and back
        across = min(max((u - 0.18) / 0.4, 0.0), 1.0)  # how far round the sweep has gone
        jeer = bob(f, n, 1, 0.75 - 0.0) ** 6
        ch = feet(b, V(0.02, 0, 0), V(-0.02, 0, 0.03 * max(0.0, roll) ** 2))
        ch['hips_at'] = V(0.07 * leg * roll, -0.02 * leg * sweep, -0.08 * leg + 0.015 * leg * roll)
        ch['hips'] = V(2 + 3 * sweep, -5.0 * roll, -4.0 * sweep + 6.0 * (across - 0.5) * sweep)
        ch['spine'] = V(6 + 6.0 * sweep + 4.0 * jeer, 5.0 * roll, b.yaw(-14 * sweep + 26 * across * sweep))
        ch['head'] = V(-8 - 10.0 * jeer + 4.0 * sweep, -4.0 * roll + 10 * jeer, b.yaw(-10 * sweep + 20 * across * sweep))
        phi = 215 + 75 * across  # from out to his right round to ahead
        out = blade_at(b, phi, 55, 0.45 + 0.15 * sweep, -0.2 - 0.25 * sweep, 0.25 - 0.1 * sweep)
        aim = cock.slerp(out[f'hand_{hand}_aim'], sweep)
        ch.update(b.arm(hand, rest.lerp(out[f'hand_{hand}_at'], sweep), aim, (0.9, 0.3, -0.4)))
        return ch

    return Clip(n, pose, loop=True)


def general_victory(rig, hand=HAND, seconds=2.8):
    """The blade pointed down at the fallen foe; then the banner heaved up and rocked to and fro as he
    laughs, head thrown back and shaking; then planted, and the blade swept up and out to point on at
    the next foe, held."""
    b = Body(rig, hand)
    p = Pole(rig, POLE)
    n = frames_for(seconds)
    leg = b.leg
    down = b.arm(hand, b.near(0.55, -0.3, -0.15), b.rig.aim(hand, *arc(150, b.yaw(-25))), (0.9, 0.2, -0.3))
    toward, away = V(-0.5, -0.85, 0), V(0.5, 0.85, 0)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(7, 'out', hips_at=V(0, -0.02 * leg, -0.08 * leg), spine=V(14, 0, b.yaw(-8)), head=V(-14, 0, 0), **down)
    k.key(12, spine=V(16, 0, b.yaw(-8)), head=V(-16, 0, b.yaw(-6)), **down)
    k.key(15, **blade_at(b, 200, 60, 0.5, -0.1, 0.15))
    k.key(18, 'smooth', hips_at=V(0, 0, -0.03 * leg), spine=V(-6, 0, b.yaw(6)), head=V(-20, 0, 0),
          **axe_up(b, 0.6, -15, out=OUT), **p.leaning(p.butt + V(0, 0, 0.12), 0, toward))
    for i, f in enumerate(range(22, 54, 4)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.4 * i / 8
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s * fade) * leg), spine=V(-12 + 3 * s * fade, 3 * s, b.yaw(6)),
              head=V(-28 + 6 * s * fade, 0, 4 * s * fade), cape=V(8 + 3 * s, 0, 0),
              **p.leaning(p.butt + V(0, 0, 0.1), 11 * fade, toward if s > 0 else away))
    k.key(58, 'in', hips_at=V(0, 0, -0.08 * leg), spine=V(4, 0, 0), head=V(-10, 0, 0), **p.planted(),
          **axe_up(b, 0.7, 20, out=OUT))
    aim, face = arc(40, b.yaw(-15))
    point = b.arm(hand, b.near(0.5, -0.4, 0.35), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k.key(66, 'out', hips_at=V(0, -0.02 * leg, -0.05 * leg), spine=V(6, 0, b.yaw(-10)), head=V(-12, 0, b.yaw(-6)),
          cape=V(4, 0, 0), **point)
    k.key(n, hips_at=V(0, -0.02 * leg, -0.05 * leg), spine=V(5, 0, b.yaw(-10)), head=V(-11, 0, b.yaw(-6)),
          cape=V(0, 0, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, pole=POLE, free=('victory',), between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': fitted(command_idle, general_victory),
}

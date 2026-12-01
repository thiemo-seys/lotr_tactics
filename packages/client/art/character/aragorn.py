"""Aragorn's idle and victory, "Strider" (../README.md, Idle and victory).

- idle: Stalking low from foot to foot, the sword held out with its point up at the foe and
  circling, his eyes steady on it.
- victory: The sword swept round over his head, then pointed at the foe as he steps in and tips the
  standard forward: a command to advance, held.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, Pole, arc, fit, frames_for, wave
from rig import Clip, V
from character.common import bob, bump, feet


FIT = {'pole': 'l', 'between': True}


def pole(rig, p, rise=0.0, lean=0.0, way=(1, 0), shift=(0, 0)):
    """The standard's channels: its butt moved by `shift` across the ground and `rise` up, leaning
    `lean` degrees towards `way`."""
    butt = p.butt + V(shift[0], shift[1], rise)
    if lean:
        return p.leaning(butt, lean, way)
    return p.channels(p.wrist + V(shift[0], shift[1], rise), p.planted()[f'hand_{p.hand}_aim'])


def prowl_idle(rig, hand='r', seconds=2.8):
    """Strider stalking: low and leaning in, stepping softly from foot to foot, the sword held out
    before him with its point up at the foe and circling, the head low and steady on the foe, turning
    with each step; the standard planted beside him."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        shift = wave(f, n, 1)  # weight to his left on the rise
        step_r = bump(f, 0.05 * n, 0.4 * n)
        step_l = bump(f, 0.55 * n, 0.9 * n)
        lift = V(0, -0.02, 0.1 * leg)
        ch = feet(b, V(0.02, 0, 0) + lift * step_l, V(-0.02, 0, 0) + lift * step_r)
        ch['hips_at'] = V(0.07 * leg * shift, -0.02 * leg, -0.11 * leg + 0.02 * leg * (step_l + step_r))
        ch['hips'] = V(6, -4 * shift, 8 * wave(f, n, 1, 0.25))
        ch['spine'] = V(12 + 2 * bob(f, n, 2), 4 * shift, -8 * wave(f, n, 1, 0.25))
        ch['head'] = V(-16, -3 * shift, 6 * wave(f, n, 1, 0.3))
        ch['cape'] = V(-4 + 4 * abs(shift), -4 * shift, 0)
        c, s = math.cos(math.tau * 2 * u), math.sin(math.tau * 2 * u)
        aim, edge = arc(28 + 10 * s, b.yaw(6 * c))
        ch.update(b.arm(hand, b.near(-0.05 + 0.05 * c, -0.62, -0.32 + 0.05 * s), b.rig.aim(hand, aim, edge),
                        (0.8, 0.3, -0.5)))
        return ch

    return Clip(n, pose, loop=True)


def command_victory(rig, hand='r', seconds=2.6):
    """A command to advance: the sword swept back low, then round over his head; then pointed up at
    the foe as he steps in and tips the standard forward, his head up with a cry; thrust at the foe
    twice more, and held, pointing the way."""
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    ahead = (0.15, -1)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **pole(rig, p))
    # Swept back low and behind, the body turned away.
    k.key(8, hips_at=V(0, 0.02 * leg, -0.1 * leg), hips=V(0, 0, b.yaw(-10)), spine=V(8, 0, b.yaw(-24)),
          head=V(-4, 0, b.yaw(18)), cape=V(-4, 0, 0),
          **b.arm(hand, b.near(0.45, 0.35, -0.6), b.rig.aim(hand, *arc(160)), (0.6, 0.6, -0.2)))
    # Round over his head, the sword upright, then behind it.
    k.key(15, 'out', hips_at=V(0, 0, 0.0), hips=V(0, 0, b.yaw(-4)), spine=V(-10, 0, b.yaw(-8)), head=V(-16, 0, 0),
          cape=V(10, 0, 0), **b.arm(hand, b.near(0.2, -0.1, 0.95), b.rig.aim(hand, *arc(-5)), (0.9, 0.2, -0.3)))
    k.key(20, hips_at=V(0, 0.02 * leg, -0.04 * leg), spine=V(-6, 0, b.yaw(-4)),
          **b.arm(hand, b.near(0.25, 0.15, 0.7), b.rig.aim(hand, *arc(-60)), (0.9, 0.2, -0.3)))
    # Pointed at the foe, a step in, the standard tipped forward.
    point = b.arm(hand, b.near(0.05, -0.75, 0.5), b.rig.aim(hand, *arc(36)), (0.8, 0.2, -0.5))
    step = feet(b, V(0.0, -0.08, 0), None)
    k.key(28, 'in', hips_at=V(0, -0.07 * leg, -0.08 * leg), hips=V(4, 0, b.yaw(6)), spine=V(10, 0, b.yaw(8)),
          head=V(-20, 0, b.yaw(-6)), cape=V(14, 0, 0), **point, **step, **pole(rig, p, 0.0, 10, ahead, (0, -0.05)))
    k.key(34, 'out', hips_at=V(0, -0.06 * leg, -0.06 * leg), spine=V(6, 0, b.yaw(6)), head=V(-22, 0, b.yaw(-6)))
    pumped = b.arm(hand, b.near(0.0, -0.88, 0.58), b.rig.aim(hand, *arc(32)), (0.8, 0.2, -0.5))
    drawn = b.arm(hand, b.near(0.1, -0.5, 0.45), b.rig.aim(hand, *arc(40)), (0.8, 0.2, -0.5))
    for f in (40, 50):
        k.key(f, hips_at=V(0, -0.05 * leg, -0.05 * leg), spine=V(4, 0, b.yaw(6)), head=V(-18, 0, b.yaw(-6)), **drawn,
              **pole(rig, p, 0.08, 6, ahead, (0, -0.05)))
        k.key(f + 4, 'in', hips_at=V(0, -0.08 * leg, -0.07 * leg), spine=V(10, 0, b.yaw(8)), head=V(-24, 0, b.yaw(-6)),
              cape=V(12, 0, 0), **pumped, **pole(rig, p, 0.0, 10, ahead, (0, -0.05)))
    k.key(62, 'out', hips_at=V(0, -0.07 * leg, -0.06 * leg), spine=V(8, 0, b.yaw(8)), head=V(-22, 0, b.yaw(-6)),
          cape=V(8, 0, 0), **point)
    k.key(n, hips_at=V(0, -0.07 * leg, -0.06 * leg), spine=V(7, 0, b.yaw(8)), head=V(-20, 0, b.yaw(-6)), cape=V(4, 0, 0))
    return Clip(n, k)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fit({'idle': prowl_idle, 'victory': command_victory}, free=('victory',), **FIT)

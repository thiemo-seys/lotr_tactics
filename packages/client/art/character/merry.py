"""Merry's idle and victory, "Knife-fighter" (../README.md, Idle and victory).

- idle: Weaving from foot to foot on his toes, the blade held low and forward, feinting quick jabs
  and beckoning the foe on.
- victory: The stab that brought down the Witch-king, driven home from his hip; then the blade to
  his brow in an esquire's salute, and up on a hop.

Chosen as option B of the roster study (../anim-study/roster/).
"""

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from character.common import axe_up, bump, feet


WIDE = 0.4  # how far out from the shoulder the blade goes up, past his curls: raise()'s 0.35 and a little


def guard(b, x=-0.08, y=-0.72, z=-0.05, elbow=(0.9, 0.1, -0.4)):
    """The empty guard hand up before him, by its shoulder (Body.near())."""
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def fighter_idle(rig, hand='r', seconds=2.4):
    """A knife-fighter on his toes: weaving from side to side, stepping onto each foot in turn, the
    barrow-blade held low and forward and twice a loop feinting a quick jab, the guard hand out before
    him beckoning the foe on, the head low and steady, cocked to one side."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    rest = b.rest[f'hand_{hand}_at']

    def pose(f):
        weave = wave(f, n, 1)  # to his left on the rise
        light_r = bump(f, 0.05 * n, 0.45 * n)  # the foot the weight is off, lifted
        light_l = bump(f, 0.55 * n, 0.95 * n)
        jab = bump(f, 0.18 * n, 0.32 * n) ** 0.6 + bump(f, 0.68 * n, 0.82 * n) ** 0.6
        beckon = bump(f, 0.36 * n, 0.5 * n) + bump(f, 0.86 * n, 1.0 * n)
        lift = V(0, 0, 0.12 * leg)
        ch = feet(b, V(0.02, 0, 0) + lift * light_l, V(-0.02, 0, 0) + lift * light_r)
        ch['hips_at'] = V(0.14 * leg * weave, -0.04 * leg * jab, -0.12 * leg + 0.02 * leg * (light_l + light_r))
        ch['hips'] = V(4, -6.0 * weave, 8.0 * wave(f, n, 1, 0.25))
        ch['spine'] = V(12 + 6 * jab, 12.0 * weave, -8.0 * wave(f, n, 1, 0.25) + b.yaw(-8) * jab)
        ch['head'] = V(-12, -10.0 * weave + 6, 4.0 * wave(f, n, 1, 0.25))
        ch['cape'] = V(-2 + 4 * abs(weave), -8.0 * weave, 0)
        at = rest + b.rig.reach(f'arm_{hand}') * b.out(-0.05 + 0.1 * jab, -0.12 - 0.3 * jab, 0.1 + 0.16 * jab)
        ch.update(b.arm(hand, at, b.tip(-8 - 28 * jab)))
        ch.update(b.arm(b.off, b.near(0.05, -0.78, -0.05 - 0.1 * beckon, b.off), b.tip(-60 * beckon),
                        (0.9, 0.0, -0.4)))
        return ch

    return Clip(n, pose, loop=True)


def esquire_victory(rig, hand='r', seconds=2.5):
    """The stab that brought down the Witch-king: dropped low, the blade drawn back by his hip and
    driven forward and up at full stretch; then up straight, heels together, the blade raised before
    his face in an esquire's salute; then a hop with the blade thrust high, landing proud, the guard
    fist on his hip."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hip = b.arm(b.off, b.wrist(b.off, 0.25, 0.25, -0.45), b.tip(30), (1.0, 0.3, 0.0))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(7, hips_at=V(0, 0.04 * leg, -0.2 * leg), spine=V(14, 0, b.yaw(-14)), head=V(-12, 0, b.yaw(10)),
          cape=V(-6, 0, 0), **b.arm(hand, b.near(0.5, 0.15, -0.5), b.rig.aim(hand, *arc(70)), (0.8, 0.5, -0.2)),
          **guard(b, -0.05, -0.65, 0.05))
    stab_at = V(0.02, -0.06, 0)
    k.key(12, 'in', hips_at=V(0, -0.14 * leg, -0.16 * leg), spine=V(18, 0, b.yaw(12)), head=V(-16, 0, b.yaw(-8)),
          cape=V(10, 0, 0), **feet(b, stab_at, None),
          **b.arm(hand, b.near(-0.05, -0.85, -0.1), b.rig.aim(hand, *arc(55)), (0.6, 0.3, -0.6)),
          **guard(b, 0.4, 0.2, -0.2))
    k.key(18, 'out', hips_at=V(0, -0.12 * leg, -0.15 * leg), spine=V(16, 0, b.yaw(10)))
    salute = b.arm(hand, b.near(-0.45, -0.88, 0.52), b.rig.aim(hand, V(0, 0.05, 1), V(b.side, 0, 0)), (0.9, 0.0, -0.3))
    k.key(28, hips_at=V(0, 0, 0.01 * leg), spine=V(-6, 0, 0), head=V(-4, 0, 0), cape=V(2, 0, 0),
          **feet(b, V(-0.02, 0.02, 0), V(0.02, -0.02, 0)), **salute, **hip)
    k.key(42, hips_at=V(0, 0, 0.015 * leg), spine=V(-7, 0, 0), head=V(-6, 0, 0), **salute)
    k.key(48, hips_at=V(0, 0, -0.16 * leg), spine=V(12, 0, 0), head=V(-2, 0, 0), cape=V(-6, 0, 0),
          **feet(b), **b.arm(hand, b.wrist(hand, 0.1, 0, 0.05), b.tip(-20)))
    up = V(0, 0, 0.2 * leg)
    k.key(54, 'out', hips_at=V(0, 0, 0.18 * leg), spine=V(-10, 0, 0), head=V(-18, 0, 0), cape=V(18, 0, 0),
          **feet(b, up, up), **axe_up(b, 0.98, -8, out=WIDE))
    k.key(59, 'in', hips_at=V(0, 0, -0.08 * leg), spine=V(4, 0, 0), head=V(-8, 0, 0), cape=V(4, 0, 0), **feet(b))
    k.key(65, 'out', hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, b.yaw(4)), head=V(-16, 0, 0), cape=V(8, 0, 0),
          **axe_up(b, 0.97, 0, out=WIDE))
    k.key(n, hips_at=V(0, 0, -0.015 * leg), spine=V(-9, 0, b.yaw(4)), head=V(-14, 0, 0), cape=V(3, 0, 0))
    return Clip(n, k)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fit({'idle': fighter_idle, 'victory': esquire_victory})

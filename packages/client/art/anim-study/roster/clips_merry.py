"""Merry's options in the roster study (README.md here). His script leaves its clips unfitted
(units/merry.py); these are kept in his hex by fit(), since the long blade reaches further in them.

A is Gimli's Berserker (../study_clips.py) carried over to a Hobbit with a long blade and an empty
guard hand: the blade cocked wide of his curls, the guard fist up before him, and in the victory the
flat of the blade beaten twice on his guard forearm. B is a bold knife-fighter of Buckland: weaving
on his feet, feinting with the barrow-blade and beckoning; then the stab that brought down the
Witch-king, a salute as an esquire, and the blade up on a hop.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from study_clips import axe_up, bob, bump, feet

WIDE = 0.4  # how far out from the shoulder the blade goes up, past his curls: raise()'s 0.35 and a little


def guard(b, x=-0.08, y=-0.72, z=-0.05, elbow=(0.9, 0.1, -0.4)):
    """The empty guard hand up before him, by its shoulder (Body.near())."""
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def berserker_idle(rig, hand='r', seconds=1.6):
    """Gimli's Berserker idle for Merry: a low, wide crouch, bouncing on his toes four times a loop,
    leaning in, the blade cocked wide of his curls and circling, the guard fist up before him, the
    head darting from foe to foe."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.03

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.0, 0), V(-wide, 0.0, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.13 * leg + 0.05 * leg * hop)
        ch['hips'] = V(4, 0, 7.0 * wave(f, n, 1))
        ch['spine'] = V(10 - 3.0 * hop, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-10 + 2.0 * hop, 0, 16.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-6 + 6.0 * hop, 0, 0)
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        aim, face = arc(-30 + 8 * s)
        ch.update(b.arm(hand, b.near(WIDE + 0.05 * c, -0.3, 0.2 + 0.05 * s), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.4)))
        ch.update(guard(b, -0.08 + 0.03 * s, -0.72, -0.05 + 0.04 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=2.2):
    """Gimli's Berserker victory for Merry: a crouch, then a roar, arms flung wide, the blade high,
    head thrown back and the body shaking with it; then the flat of the blade beaten twice on his
    guard forearm, held across before him, and raised high as he roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.6, -25, out=0.85), **guard(b, 0.8, 0.0, 0.5, elbow=(0.6, 0.4, -0.7))}
    across = guard(b, -0.35, -0.7, -0.2, elbow=(1.0, 0.0, -0.2))
    cocked = b.arm(hand, b.near(WIDE, -0.15, 0.55), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
    aim, face = arc(84, b.yaw(-35))
    beat = b.arm(hand, b.near(0.15, -0.8, -0.05), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(18, 0, 0), head=V(4, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.05, -0.05, -0.04), b.tip(0)), **guard(b, 0.12, -0.62, -0.45))
    k.key(14, 'out', hips_at=V(0, 0, 0.0), spine=V(-16, 0, 0), head=V(-26, 0, 0), cape=V(20, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.02 + 0.015 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s),
              cape=V(18 + 4 * s, 0, 0))
    k.key(41, hips_at=V(0, 0, -0.07 * leg), spine=V(6, 0, b.yaw(-6)), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **cocked, **across)
    k.key(45, 'in', spine=V(12, 0, b.yaw(8)), **beat)
    k.key(50, 'out', spine=V(4, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(12, 0, b.yaw(8)), **beat)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-22, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, 0, out=WIDE), **guard(b, 0.25, -0.35, -0.3))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-18, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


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


OPTIONS = {
    'a': fit({'idle': berserker_idle, 'victory': berserker_victory}),
    'b': fit({'idle': fighter_idle, 'victory': esquire_victory}),
}

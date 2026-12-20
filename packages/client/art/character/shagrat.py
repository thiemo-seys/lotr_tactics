import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V

from character.common import axe_up, feet, shield_at


def knocks(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def knock(f):
        u = (f / n) % 0.5
        return math.sin(math.pi * u / 0.2) ** 2 if u < 0.2 else 0.0

    def pose(f):
        rock = wave(f, n, 1)
        k = knock(f)
        ch = feet(b, V(0.02, 0, 0.03 * leg * max(0.0, -rock) ** 2), V(-0.02, 0, 0.03 * leg * max(0.0, rock) ** 2))
        ch['hips_at'] = V(0.05 * leg * rock, 0, -0.06 * leg)
        ch['hips'] = V(2, -4.0 * rock, 4.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(4 + 3.0 * k, 3.0 * rock, b.yaw(6.0 * k) - 6.0 * wave(f, n, 1, 0.15))
        ch['head'] = V(-6 + 2.0 * k, -2.0 * rock, 20.0 * wave(f, n, 1, 0.35))
        swing = 0.06 * wave(f, n, 2, 0.25)
        at = b.wrist(hand, -0.22 * k, -0.18 * k + swing, 0.12 * k)
        aim, face = arc(-20 + 70 * k, b.yaw(-30 * k))
        ch.update(b.arm(hand, at, b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4)))
        ch.update(shield_at(b, -0.05, -0.45 - 0.04 * k, -0.5 + 0.03 * k))
        return ch

    return Clip(n, pose, loop=True)


def hammers(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    held = shield_at(b, -0.05, -0.5, -0.4)
    shoved = shield_at(b, -0.05, -0.75, -0.3)
    cocked = b.arm(hand, b.near(0.25, -0.1, 0.45), b.rig.aim(hand, *arc(-30)), (0.9, 0.2, -0.3))
    beat = b.arm(hand, b.wrist(hand, -0.33, -0.27, 0.13), b.rig.aim(hand, *arc(70, b.yaw(-35))), (0.9, 0.3, -0.4))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(5, hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(6)), head=V(-4, 0, 0), **cocked, **held)
    for start in (5, 15, 25):
        k.key(start + 5, 'smooth', hips_at=V(0, -0.02 * leg, -0.09 * leg), spine=V(10, 0, b.yaw(-6)), head=V(-8, 0, 0),
              **beat, **shoved)
        k.key(start + 10, 'smooth', hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(6)), head=V(-4, 0, 0),
              **cocked, **held)
    k.key(44, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-26, 0, 0), **axe_up(b, 0.98, 0),
          **shield_at(b, 0.05, -0.45, -0.15), **feet(b))
    k.key(52, hips_at=V(0, 0, -0.03 * leg), spine=V(-8, 0, 0), head=V(-20, 0, 0), **axe_up(b, 0.9, 5))
    k.key(n, hips_at=V(0, 0, -0.02 * leg), spine=V(-10, 0, 0), head=V(-22, 0, 0), **axe_up(b, 0.95, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


CLIPS = fitted(knocks, hammers)

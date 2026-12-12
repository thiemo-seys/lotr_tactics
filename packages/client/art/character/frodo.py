from clips import Body, Keys, arc, fit, frames_for
from rig import Clip, V

from character.common import axe_up, bob, feet, shield_at


def looped(k, f, n, lag):
    ch = k(f)
    for name, frames in lag.items():
        if name in ch:
            ch[name] = k.value(name, (f - frames) % n)
    return ch


def blade(b, theta, at, elbow=(0.8, 0.3, -0.4), yaw=0.0, tilt=0.0, hand=None):
    hand = hand or b.hand
    aim, face = arc(theta, b.yaw(yaw), tilt)
    return b.arm(hand, at, b.rig.aim(hand, aim, face), elbow)


def ring_at(b, lift=0.0):
    return shield_at(b, -0.42, -0.72, -0.16 + lift, elbow=(0.8, 0.2, -0.6))


def watch_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.025, 0.0, 0), V(-0.025, 0.0, 0))
    out = blade(b, 70, b.near(0.05, -0.65, -0.25), (0.8, 0.4, -0.4))
    low_hand = shield_at(b, 0.1, -0.5, -0.65)
    guard = dict(hips_at=V(0, 0, -0.1 * leg), hips=V(3, 0, 0), spine=V(10, 0, 0), head=V(-8, 0, 0))
    k = Keys()
    k.key(0, **wide, **out, **low_hand, **guard)
    k.key(5, 'in', hips=V(3, 0, b.yaw(18)), spine=V(6, 0, b.yaw(30)), head=V(-6, 0, b.yaw(45)), hips_at=V(0, 0, -0.13 * leg),
          **blade(b, 55, b.near(0.35, -0.45, -0.15), (0.9, 0.3, -0.3)))
    k.key(14, hips=V(3, 0, b.yaw(16)), spine=V(7, 0, b.yaw(27)), head=V(-4, 0, b.yaw(40)))
    k.key(20, 'in', hips=V(3, 0, b.yaw(-18)), spine=V(6, 0, b.yaw(-30)), head=V(-6, 0, b.yaw(-45)),
          **blade(b, 70, b.near(-0.2, -0.7, -0.15), (0.6, 0.5, -0.4)), **shield_at(b, 0.3, -0.3, -0.5))
    k.key(29, hips=V(3, 0, b.yaw(-16)), spine=V(7, 0, b.yaw(-27)), head=V(-4, 0, b.yaw(-40)))
    k.key(36, **out, **guard, **low_hand)
    k.key(44, 'out', **ring_at(b), hips_at=V(0, 0.02 * leg, -0.16 * leg), spine=V(22, 0, 0), head=V(12, 0, 0),
          **blade(b, 95, b.near(0.15, -0.55, -0.4), (0.8, 0.4, -0.4)))
    k.key(56, **ring_at(b, 0.03), hips_at=V(0, 0.02 * leg, -0.15 * leg), spine=V(20, 0, b.yaw(-4)), head=V(10, 0, b.yaw(6)))
    k.key(66, 'out', **blade(b, 5, b.near(-0.1, -0.78, 0.2), (0.6, 0.5, -0.4), tilt=b.side * 10),
          hips_at=V(0, 0, -0.06 * leg), spine=V(0, 0, b.yaw(6)), head=V(-12, 0, b.yaw(10)), **shield_at(b, 0.1, -0.5, -0.6))
    k.key(78, **blade(b, 0, b.near(-0.08, -0.8, 0.24), (0.6, 0.5, -0.4), tilt=b.side * -14),
          spine=V(-2, 0, b.yaw(8)), head=V(-15, 0, b.yaw(12)))
    k.key(n, **wide, **out, **low_hand, **guard)

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 4))
        return ch

    return Clip(n, pose, loop=True)


def bearer_victory(rig, hand='r', seconds=2.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(9, 'out', **blade(b, 5, b.near(-0.08, -0.78, 0.28), (0.6, 0.5, -0.4), tilt=b.side * 12),
          hips_at=V(0, 0, 0.0), spine=V(-6, 0, b.yaw(6)), head=V(-16, 0, b.yaw(10)), **shield_at(b, 0.25, -0.5, -0.55))
    k.key(15, **blade(b, 0, b.near(-0.06, -0.8, 0.32), (0.6, 0.5, -0.4), tilt=b.side * -14))
    k.key(20, **blade(b, 3, b.near(-0.08, -0.78, 0.3), (0.6, 0.5, -0.4), tilt=b.side * 8))
    k.key(29, 'in', **ring_at(b), hips_at=V(0, 0.02 * leg, -0.2 * leg), spine=V(26, 0, 0), head=V(14, 0, 0),
          cape=V(-6, 0, 0), **blade(b, 75, b.near(0.25, -0.5, -0.4), (0.8, 0.4, -0.4)))
    for i, f in enumerate(range(32, 42, 2)):
        s = 1 if i % 2 else -1
        k.key(f, spine=V(25, 2 * s, 2 * s), head=V(14, -2 * s, 0), hips_at=V(0, 0.02 * leg, (-0.2 + 0.01 * s) * leg))
    k.key(50, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, -6, out=0.35), **ring_at(b, 0.04))
    k.key(57, hips_at=V(0, 0, -0.02 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-12, 0, b.yaw(3)), head=V(-21, 0, 0), cape=V(4, 0, 0),
          **axe_up(b, 0.96, -3, out=0.35), **ring_at(b, 0.04))
    return Clip(n, k)


CLIPS = fit({'idle': watch_idle, 'victory': bearer_victory}, between=True)

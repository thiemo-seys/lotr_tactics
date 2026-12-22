from clips import Body, Keys, arc, fit, frames_for, into_book
from rig import Clip, V

from character.book.eomer import struck
from character.common import axe_up, bob, feet, shield_at
from character.frodo import looped


def blade(b, theta, at, elbow=(0.8, 0.3, -0.4), yaw=0.0, hand=None):
    hand = hand or b.hand
    aim, _ = arc(theta, b.sign(hand) * yaw)
    return b.arm(hand, at, b.rig.aim(hand, aim, b.out(-1, 0, 0, hand)), elbow)


def sting_idle(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.035, 0.0, 0), V(-0.035, 0.0, 0))
    point = blade(b, 74, b.near(0.02, -0.72, -0.08), (0.8, 0.4, -0.4))
    ward = shield_at(b, 0.35, 0.05, -0.1, elbow=(0.9, 0.4, -0.1))
    low = dict(hips_at=V(0, 0.02 * leg, -0.15 * leg), hips=V(3, 0, b.yaw(-10)), spine=V(9, 0, b.yaw(-14)),
               head=V(-9, 0, b.yaw(20)), cape=V(2, 0, 0))
    k = Keys()
    k.key(0, **wide, **point, **ward, **low)
    k.key(10, **blade(b, 76, b.near(0.12, -0.6, 0.0), (0.8, 0.3, -0.4), yaw=24), hips_at=V(-0.04 * leg, 0.03 * leg, -0.17 * leg))
    k.key(18, 'in', **blade(b, 88, b.near(-0.08, -0.95, 0.0), (0.6, 0.4, -0.5)), spine=V(17, 0, b.yaw(8)),
          hips=V(6, 0, b.yaw(8)), hips_at=V(0, -0.1 * leg, -0.2 * leg), head=V(-14, 0, b.yaw(-6)), cape=V(10, 0, 0),
          **feet(b, V(0.035, -0.05, 0), V(-0.035, 0.0, 0)))
    k.key(24, 'out', **blade(b, 80, b.near(0.04, -0.75, -0.02), (0.8, 0.4, -0.4)), spine=V(11, 0, b.yaw(2)),
          hips_at=V(0, -0.05 * leg, -0.16 * leg), cape=V(4, 0, 0))
    k.key(33, 'in', **blade(b, 66, b.near(-0.3, -0.62, 0.15), (0.6, 0.4, -0.5), yaw=-72), spine=V(4, 0, b.yaw(16)),
          hips=V(3, 0, b.yaw(6)), head=V(-8, 0, b.yaw(-16)), **wide)
    k.key(44, **blade(b, -14, b.near(0.42, -0.3, 0.42), (0.8, 0.3, -0.5)), spine=V(0, 0, b.yaw(-10)),
          head=V(-10, 0, b.yaw(14)), hips=V(0, 0, b.yaw(-6)), hips_at=V(0, 0.02 * leg, -0.07 * leg),
          **shield_at(b, -0.1, -0.3, 0.05, elbow=(0.9, 0.0, -0.4)))
    k.key(52, 'out', **shield_at(b, 0.75, 0.35, 0.05, elbow=(0.6, 0.6, -0.3)), spine=V(-3, 0, b.yaw(-20)),
          head=V(-8, 0, b.yaw(26)), cape=V(26, 0, b.yaw(-10)))
    k.key(62, **blade(b, -10, b.near(0.4, -0.34, 0.4), (0.8, 0.3, -0.4)), cape=V(6, 0, 0))
    k.key(n, **wide, **point, **ward, **low)

    def pose(f):
        ch = looped(k, f, n, {'head': 2, 'cape': 3})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.02 * leg * bob(f, n, 5))
        return ch

    return Clip(n, pose, loop=True)


def mithril_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, 'out', **axe_up(b, 0.85, -24, out=0.42), hips_at=V(0, 0.03 * leg, 0.0), spine=V(-12, 0, b.yaw(-14)),
          head=V(6, 0, b.yaw(10)), **shield_at(b, 0.45, -0.3, 0.1), cape=V(10, 0, 0))
    k.key(11, 'in', **blade(b, 60, b.near(0.3, -0.85, 0.2), (0.8, 0.3, -0.3)))
    k.key(13, 'out', **blade(b, 158, b.near(-0.1, -0.7, -0.45), (0.8, 0.3, -0.2)), hips_at=V(0, -0.05 * leg, -0.36 * leg),
          hips=V(8, 0, 0), spine=V(30, 0, b.yaw(10)), head=V(-8, 0, b.yaw(-6)), cape=V(16, 0, 0),
          **feet(b, V(0.03, -0.05, 0), V(-0.03, 0.02, 0)), **shield_at(b, 0.4, 0.3, -0.1))
    k.key(20, 'out', hips_at=V(0, -0.05 * leg, -0.33 * leg), spine=V(27, 0, b.yaw(9)), cape=V(4, 0, 0))
    k.key(30, 'out', **feet(b), **blade(b, 70, b.near(0.75, -0.35, 0.05), (0.7, 0.4, -0.5), yaw=52),
          **shield_at(b, -0.15, -0.35, 0.0, elbow=(0.9, 0.0, -0.4)), hips=V(0, 0, 0), hips_at=V(0, 0, -0.04 * leg),
          spine=V(-4, 0, 0), head=V(10, 0, 0))
    k.key(36, 'out', **shield_at(b, 0.95, 0.15, 0.1, elbow=(0.4, 0.6, -0.5)), spine=V(-15, 0, 0), head=V(-12, 0, 0),
          hips_at=V(0, 0.01 * leg, 0.02 * leg), cape=V(30, 0, 0))
    k.key(50, spine=V(-12, 0, 0), head=V(-10, 0, 0), cape=V(10, 0, 0))
    k.key(56, 'out', **axe_up(b, 0.95, -4, out=0.35), spine=V(-10, 0, 0), head=V(-20, 0, 0))
    return into_book(rig, Clip(n, k), 62, seconds=0.35, hold=0.4)


def sting_moment(rig, hand='r'):
    b = Body(rig, hand)
    leg = b.leg
    hunched = dict(rig.book)
    hunched.update(hips_at=V(0, 0.03 * leg, -0.32 * leg), spine=V(22, 0, b.yaw(-12)), head=V(4, 0, b.yaw(8)),
                   **blade(b, 72, b.near(0.3, -0.4, -0.3), (0.9, 0.4, -0.2)), **shield_at(b, 0.2, -0.3, 0.0))
    swept = dict(rig.book)
    swept.update(hips_at=V(0, 0, 0.05 * leg), hips=V(0, 0, 0), spine=V(-14, 0, b.yaw(-8)), head=V(-16, 0, b.yaw(6)),
                 cape=V(30, 0, 0), **blade(b, -8, b.near(0.4, -0.12, 1.0), (0.9, 0.2, -0.3)),
                 **shield_at(b, 0.95, 0.2, 0.0, elbow=(0.4, 0.6, -0.5)))
    return struck(rig, hunched, swept, height=1.0)


CLIPS = fit({'idle': sting_idle, 'victory': mithril_victory, 'moment': sting_moment}, between=True)

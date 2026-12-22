from clips import Body, Keys, fit, frames_for, into_book
from rig import Clip, V

from character.book.eomer import struck
from character.book.frodo import blade
from character.common import bob, feet
from character.frodo import looped


def buckler(b, x, y, z, tip=0.0, elbow=(0.9, 0.1, -0.4)):
    return b.arm(b.off, b.near(x, y, z, b.off), b.tip(tip), elbow)


def clang(b, back):
    at = b.near(-0.1 + 0.2 * back, -0.9 + 0.1 * back, 0.2 + 0.25 * back)
    return blade(b, 78 - 38 * back, at, (0.8, 0.1, -0.5), yaw=-54 + 14 * back)


def esquire_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.02, 0.0, 0), V(-0.02, 0.0, 0))
    guard = buckler(b, -0.02, -0.62, 0.0)
    hidden = buckler(b, -0.18, -0.6, 0.2, 6)
    ready = blade(b, -24, b.near(0.6, -0.05, 0.3), (0.9, 0.3, -0.3))
    low = dict(hips_at=V(0, 0, -0.12 * leg), hips=V(4, 0, 0), spine=V(10, 0, b.yaw(-6)), head=V(-8, 0, b.yaw(6)),
               cape=V(0, 0, 0))
    k = Keys()
    k.key(0, **wide, **guard, **ready, **low)
    k.key(12, **hidden, hips_at=V(0, 0.03 * leg, -0.26 * leg), spine=V(16, 0, b.yaw(-14)), head=V(2, 0, b.yaw(10)))
    k.key(26, 'out', **buckler(b, 0.12, -0.6, -0.12), hips_at=V(-0.1 * leg, 0, -0.12 * leg), head=V(-12, -8, b.yaw(-18)),
          spine=V(8, -4, b.yaw(4)))
    k.key(36, hips_at=V(-0.09 * leg, 0, -0.14 * leg), head=V(-10, -8, b.yaw(-20)))
    k.key(46, **guard, **clang(b, 1), hips_at=V(0, 0, -0.1 * leg), spine=V(6, 0, b.yaw(-4)), head=V(-8, 0, 0))
    for f in (50, 58):
        k.key(f, 'in', **clang(b, 0), **buckler(b, -0.05, -0.68, 0.02), spine=V(9, 0, b.yaw(8)),
              hips_at=V(0, -0.02 * leg, -0.16 * leg), cape=V(8, 0, 0))
        k.key(f + 4, 'out', **clang(b, 1), **guard, spine=V(5, 0, b.yaw(-2)), hips_at=V(0, 0, -0.1 * leg), cape=V(2, 0, 0))
    k.key(72, 'out', **ready, spine=V(2, 0, b.yaw(-12)), head=V(-14, 0, b.yaw(10)), hips_at=V(0.05 * leg, 0, -0.08 * leg))
    k.key(n, **wide, **guard, **ready, **low)

    def pose(f):
        ch = looped(k, f, n, {'head': 2, 'cape': 3})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def pelennor_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(10, 'out', hips_at=V(0, 0.05 * leg, -0.3 * leg), hips=V(6, 0, 0), spine=V(20, 0, b.yaw(-20)),
          head=V(-18, 0, b.yaw(16)), cape=V(-4, 0, 0), **buckler(b, -0.15, -0.55, 0.1),
          **blade(b, 72, b.near(0.45, 0.2, -0.35), (0.8, 0.6, -0.1)))
    k.key(16, hips_at=V(0, 0.05 * leg, -0.32 * leg))
    k.key(20, 'in', hips_at=V(0, -0.14 * leg, -0.1 * leg), hips=V(2, 0, b.yaw(8)), spine=V(10, 0, b.yaw(20)),
          head=V(-22, 0, b.yaw(-10)), cape=V(16, 0, 0), **blade(b, 48, b.near(-0.05, -0.92, 0.22), (0.7, 0.3, -0.5)),
          **buckler(b, 0.5, 0.1, -0.15), **feet(b, V(0.01, -0.05, 0), None))
    k.key(27, 'out', hips_at=V(0, -0.12 * leg, -0.12 * leg), spine=V(8, 0, b.yaw(18)))
    k.key(36, 'out', **feet(b), hips_at=V(0, 0.05 * leg, -0.2 * leg), hips=V(2, 0, 0), spine=V(16, b.yaw(-8), b.yaw(-10)),
          head=V(14, 0, b.yaw(-6)), cape=V(-2, 0, 0), **blade(b, 105, b.near(0.3, -0.35, -0.55), (0.9, 0.4, 0.0)),
          **buckler(b, -0.2, -0.5, -0.15))
    k.key(44, **feet(b), **buckler(b, 0.05, -0.72, 0.0), hips_at=V(0, 0.05 * leg, -0.22 * leg), head=V(12, 0, b.yaw(6)))
    up = V(0, 0, 0.18 * leg)
    k.key(52, 'out', hips_at=V(0, 0, 0.16 * leg), spine=V(-8, 0, 0), head=V(-18, 0, 0), cape=V(20, 0, 0), **feet(b, up, up),
          **blade(b, -6, b.near(0.38, -0.1, 0.96), (0.9, 0.2, -0.3)), **buckler(b, 0.2, -0.45, 0.45))
    k.key(57, 'in', **feet(b), hips_at=V(0, 0, -0.16 * leg), spine=V(6, 0, 0), cape=V(4, 0, 0))
    return into_book(rig, Clip(n, k), 60, seconds=0.35, hold=0.5, ease='out')


def rohan_moment(rig, hand='r'):
    b = Body(rig, hand)
    leg = b.leg
    crouched = dict(rig.book)
    crouched.update(hips_at=V(0, 0.05 * leg, -0.34 * leg), spine=V(22, 0, b.yaw(-16)), head=V(8, 0, b.yaw(8)),
                    **buckler(b, 0.05, -0.65, 0.05), **blade(b, 60, b.near(0.4, 0.1, -0.3), (0.8, 0.6, -0.1)))
    thrust = dict(rig.book)
    thrust.update(hips_at=V(0, -0.02 * leg, 0.05 * leg), hips=V(0, 0, 0), spine=V(-12, 0, b.yaw(10)),
                  head=V(-18, 0, b.yaw(-6)), cape=V(26, 0, 0), **buckler(b, 0.5, -0.4, 0.2),
                  **blade(b, -4, b.near(0.34, -0.15, 1.0), (0.9, 0.2, -0.3)))
    return struck(rig, crouched, thrust, height=1.0)


CLIPS = fit({'idle': esquire_idle, 'victory': pelennor_victory, 'moment': rohan_moment}, between=True)

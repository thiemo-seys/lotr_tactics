from clips import Body, Keys, fit, frames_for, into_book
from rig import Clip, V, turn_of

from character.book.frodo import blade
from character.common import bob, feet
from character.frodo import looped


def gem(b, x, y, z, pitch=0.0, roll=0.0, yaw=0.0, elbow=(0.9, 0.2, -0.5)):
    return b.arm(b.off, b.near(x, y, z, b.off), turn_of((pitch, roll, yaw)), elbow)


def heart_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.025, 0.0, 0), V(-0.025, 0.0, 0))
    out = gem(b, 0.2, -0.65, 0.3)
    ward = blade(b, 72, b.near(0.15, -0.55, -0.25), (0.9, 0.4, -0.2), yaw=8)
    stand = dict(hips_at=V(0, 0, -0.08 * leg), hips=V(0, 0, 0), spine=V(4, 0, b.yaw(6)), head=V(-4, 0, b.yaw(-10)),
                 cape=V(0, 0, 0))
    k = Keys()
    k.key(0, **wide, **out, **ward, **stand)
    k.key(16, **gem(b, -0.2, -0.62, 0.42, yaw=-b.side * 20), spine=V(8, 0, b.yaw(-4)), head=V(10, 8, b.yaw(-22)),
          hips_at=V(0.02 * leg, 0, -0.1 * leg), **blade(b, 95, b.near(0.25, -0.35, -0.5), (0.9, 0.4, 0.0), yaw=12))
    k.key(24, **gem(b, -0.22, -0.6, 0.48, yaw=-b.side * 20, roll=8), head=V(8, 14, b.yaw(-24)))
    k.key(36, **gem(b, -0.18, -0.6, 0.42, yaw=-b.side * 20, roll=-8), head=V(12, 4, b.yaw(-20)))
    k.key(41, 'in', head=V(-8, 0, b.yaw(34)), spine=V(8, 0, b.yaw(16)), hips=V(2, 0, b.yaw(8)))
    k.key(46, 'out', **gem(b, 0.5, 0.1, -0.35, yaw=b.side * 20, elbow=(0.7, 0.6, 0.0)),
          **blade(b, 86, b.near(0.05, -0.9, 0.0), (0.7, 0.4, -0.4), yaw=14), spine=V(13, 0, b.yaw(22)),
          hips_at=V(-0.02 * leg, -0.06 * leg, -0.17 * leg), head=V(-10, 0, b.yaw(8)), cape=V(10, 0, 0))
    k.key(56, **blade(b, 80, b.near(0.0, -0.86, 0.06), (0.7, 0.4, -0.4), yaw=-6), spine=V(12, 0, b.yaw(18)),
          head=V(-9, 0, b.yaw(-4)), cape=V(2, 0, 0))
    k.key(64, 'in', **blade(b, 88, b.near(0.0, -0.98, 0.05), (0.7, 0.4, -0.4), yaw=-20), spine=V(14, 0, b.yaw(18)),
          head=V(-9, 0, b.yaw(-14)))
    k.key(76, 'smooth', **gem(b, 0.45, -0.1, -0.1, elbow=(0.8, 0.5, -0.2)), spine=V(8, 0, b.yaw(10)), head=V(4, 0, b.yaw(-30)))
    k.key(84, head=V(2, 4, b.yaw(-28)), spine=V(7, 0, b.yaw(8)))
    k.key(n, **wide, **out, **ward, **stand)

    def pose(f):
        ch = looped(k, f, n, {'cape': 3})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.02 * leg * bob(f, n, 4))
        return ch

    return Clip(n, pose, loop=True)


def attercop_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    away = gem(b, 0.45, 0.1, 0.1, elbow=(0.8, 0.5, -0.3))
    for start, yaw in ((0, 26), (11, -26)):
        lift = V(0, 0, 0.1 * leg)
        k.key(start + 5, 'out', **blade(b, 70, b.near(0.25, -0.2, 0.05), (0.9, 0.4, -0.2), yaw=yaw), **away,
              hips_at=V(0, 0.03 * leg, -0.04 * leg), hips=V(0, 0, b.yaw(yaw / 3)), spine=V(-2, 0, b.yaw(yaw - 12)),
              head=V(-8, 0, b.yaw(4)), cape=V(4, 0, 0), **feet(b, None if yaw > 0 else lift, lift if yaw > 0 else None))
        k.key(start + 9, 'in', **blade(b, 86, b.near(-0.05, -1.0, 0.0), (0.6, 0.4, -0.5), yaw=yaw), **feet(b),
              hips_at=V(0, -0.08 * leg, -0.17 * leg), spine=V(15, 0, b.yaw(yaw)), head=V(-12, 0, b.yaw(-yaw / 2)), cape=V(14, 0, 0))
    k.key(32, 'out', **blade(b, 130, b.near(0.85, 0.05, -0.2), (0.7, 0.4, -0.3), yaw=60), **gem(b, -0.25, -0.75, -0.2),
          hips_at=V(0, 0.05 * leg, -0.14 * leg), hips=V(8, 0, 0), spine=V(26, 0, 0), head=V(4, 0, 0), cape=V(-6, 0, 0))
    k.key(42, spine=V(28, 0, 0), head=V(6, 0, 0), hips_at=V(0, 0.05 * leg, -0.15 * leg))
    k.key(54, 'out', **gem(b, 0.25, -0.35, 0.88, elbow=(0.9, 0.2, -0.3)), **blade(b, 60, b.near(0.9, -0.2, 0.1), (0.6, 0.4, -0.5), yaw=55),
          hips_at=V(0, 0, 0.03 * leg), hips=V(0, 0, 0), spine=V(-10, 0, b.yaw(-8)), head=V(-18, 0, b.yaw(-16)), cape=V(14, 0, 0))
    k.key(64, spine=V(-8, 0, b.yaw(-8)), hips_at=V(0, 0, 0.0), cape=V(4, 0, 0))
    return into_book(rig, Clip(n, k), 64, seconds=0.4, hold=0.4)


CLIPS = fit({'idle': heart_idle, 'victory': attercop_victory}, between=True)

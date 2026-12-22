from clips import Body, Keys, arc, fit, frames_for, into_book
from rig import Clip, V

from character.book.frodo import blade
from character.common import bob, feet
from character.frodo import looped


def glass(b, x, y, z, lean=0.0, yaw=0.0, elbow=(0.9, 0.2, -0.5)):
    aim, face = arc(lean, -b.yaw(yaw))
    return b.arm(b.off, b.near(x, y, z, b.off), b.rig.aim(b.off, aim, face), elbow)


def starlight_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.035, 0.0, 0), V(-0.035, 0.0, 0))
    under = blade(b, 82, b.near(0.12, -0.45, -0.28), (0.9, 0.4, -0.2))
    ward = glass(b, 0.0, -0.72, 0.62, 12)
    brace = dict(hips_at=V(0, 0, -0.14 * leg), hips=V(2, 0, 0), spine=V(5, 0, 0), head=V(-10, 0, 0), cape=V(0, 0, 0))
    k = Keys()
    k.key(0, **wide, **under, **ward, **brace)
    k.key(18, **glass(b, 0.55, -0.55, 0.6, 10, yaw=20), hips_at=V(-0.09 * leg, 0, -0.17 * leg), hips=V(2, 0, b.yaw(-10)),
          spine=V(6, 0, b.yaw(-20)), head=V(-10, 0, b.yaw(-18)))
    k.key(34, 'smooth', **glass(b, -0.4, -0.72, 0.55, 14, yaw=-25), hips_at=V(0.09 * leg, 0, -0.17 * leg),
          hips=V(2, 0, b.yaw(8)), spine=V(8, 0, b.yaw(18)), head=V(-10, 0, b.yaw(20)), **under)
    k.key(40, **blade(b, 86, b.near(0.25, -0.2, -0.3), (0.9, 0.5, -0.1)), spine=V(4, 0, b.yaw(-6)))
    k.key(44, 'in', **blade(b, 78, b.near(-0.05, -1.0, -0.1), (0.6, 0.5, -0.4)), spine=V(16, 0, b.yaw(16)),
          hips_at=V(0.02 * leg, -0.09 * leg, -0.2 * leg), head=V(-14, 0, b.yaw(-8)), cape=V(12, 0, 0),
          **feet(b, V(0.035, -0.04, 0), V(-0.035, 0, 0)), **glass(b, 0.2, -0.45, 0.72, 0))
    k.key(52, 'out', **blade(b, 72, b.near(0.08, -0.65, -0.12), (0.8, 0.4, -0.3)), spine=V(9, 0, b.yaw(6)),
          hips_at=V(0, -0.04 * leg, -0.15 * leg), cape=V(2, 0, 0))
    k.key(66, 'out', **wide, **glass(b, 0.05, -0.4, 0.95, -4), spine=V(-5, 0, b.yaw(-6)), head=V(-16, 0, b.yaw(-8)),
          hips_at=V(0, 0.01 * leg, -0.06 * leg), cape=V(6, 0, 0), **under)
    k.key(78, **glass(b, 0.05, -0.45, 0.92, 0), spine=V(-3, 0, b.yaw(-5)))
    k.key(n, **wide, **under, **ward, **brace)

    def pose(f):
        ch = looped(k, f, n, {'head': 2, 'cape': 3})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def shelob_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(9, 'out', **feet(b, V(0.05, -0.02, 0), V(-0.05, 0.02, 0)), hips_at=V(0, 0.02 * leg, -0.38 * leg), hips=V(6, 0, 0),
          spine=V(18, 0, b.yaw(-10)), head=V(-24, 0, b.yaw(6)), **blade(b, 20, b.near(0.25, -0.35, -0.35), (0.9, 0.4, -0.2)),
          **glass(b, 0.2, -0.4, 0.1), cape=V(-2, 0, 0))
    k.key(17, hips_at=V(0, 0.02 * leg, -0.4 * leg))
    k.key(21, 'in', hips_at=V(0, 0, 0.02 * leg), hips=V(0, 0, 0), spine=V(-10, 0, b.yaw(12)), head=V(-26, 0, b.yaw(-4)),
          **blade(b, -4, b.near(0.15, -0.35, 0.98), (0.9, 0.3, -0.3)), **glass(b, 0.45, -0.25, -0.05), cape=V(14, 0, 0))
    for i, f in enumerate((24, 27, 30)):
        k.key(f, hips_at=V(0, 0, (0.0 if i % 2 else -0.05) * leg), spine=V(-9, 2 if i % 2 else -2, b.yaw(11)))
    k.key(38, 'out', hips_at=V(0, 0.03 * leg, -0.14 * leg), spine=V(12, 0, b.yaw(-12)), head=V(-4, 0, b.yaw(10)),
          **blade(b, 66, b.near(0.35, -0.5, -0.15), (0.9, 0.3, -0.3), yaw=20), **glass(b, 0.45, -0.5, 0.05), cape=V(-2, 0, 0))
    k.key(46, 'in', **glass(b, -0.1, -0.95, 0.35, 16), spine=V(14, 0, b.yaw(-20)), hips_at=V(0, -0.08 * leg, -0.15 * leg),
          head=V(-14, 0, b.yaw(12)), **feet(b, V(0.0, -0.07, 0), V(-0.03, 0.02, 0)), cape=V(10, 0, 0))
    k.key(54, **glass(b, -0.05, -0.9, 0.4, 12), hips_at=V(0, -0.07 * leg, -0.13 * leg))
    k.key(62, **feet(b), hips_at=V(0, 0, -0.06 * leg), spine=V(2, 0, b.yaw(-8)))
    return into_book(rig, Clip(n, k), 56, seconds=0.4, hold=0.5, ease='out')


CLIPS = fit({'idle': starlight_idle, 'victory': shelob_victory}, between=True)

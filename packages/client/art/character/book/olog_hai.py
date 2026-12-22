from clips import Body, Keys, arc, fit, frames_for, into_book
from rig import Clip, V

from character.book.lurtz import trailing
from character.common import feet


def hammer(b, theta, x, y, z, yaw=0.0, elbow=(0.6, 0.2, -0.6)):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(x, y, z), b.rig.aim(b.hand, aim, face), elbow)


def shield(b, x, y, z, elbow=(0.7, 0.2, -0.6)):
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def onset(rig, hand='r'):
    b = Body(rig, hand)
    leg = b.leg
    return {**hammer(b, -52, 0.12, -0.05, 0.86, 6, (0.7, 0.0, -0.3)), **shield(b, 0.18, -0.82, -0.02),
            **feet(b, V(0.05, -0.13, 0), V(-0.05, 0.1, 0)), 'hips_at': V(0, -0.02 * leg, -0.17 * leg),
            'hips': V(2, 0, b.yaw(10)), 'spine': V(-4, 0, b.yaw(16)), 'head': V(-9, 0, b.yaw(-24))}


def looming_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    s = b.sign()
    low = hammer(b, 28, 0.12, -0.3, -0.62, 4)
    shouldered = hammer(b, -38, 0.06, -0.42, 0.06, 8, (0.15, 0.2, -0.9))
    wide = feet(b, V(0.05, 0, 0), V(-0.05, 0, 0))
    hang = shield(b, 0.1, -0.5, -0.5)
    k = Keys()
    for start in (0, n):
        k.key(start, **wide, **low, **hang, hips_at=V(-0.06 * s * leg, 0, -0.08 * leg), hips=V(1, 0, 0),
              spine=V(6, 4 * s, 0), head=V(-4, -4 * s, b.yaw(14)))
    k.key(20, 'out', **shouldered, spine=V(-5, -3 * s, b.yaw(8)), head=V(2, 12 * s, b.yaw(6)),
          hips_at=V(-0.08 * s * leg, 0, -0.03 * leg))
    k.key(28, head=V(4, -13 * s, b.yaw(-4)))
    k.key(44, **shouldered, **shield(b, 0.16, -0.5, -0.2), spine=V(15, 0, b.yaw(-10)), hips=V(4, 0, b.yaw(-4)),
          head=V(-20, 0, b.yaw(-12)), hips_at=V(-0.07 * s * leg, 0.06 * leg, -0.17 * leg))
    k.key(56, spine=V(17, 0, b.yaw(4)), head=V(-20, 6 * s, b.yaw(18)))
    k.key(64, 'out', **shield(b, 0.32, -0.55, 0.1), spine=V(-4, 0, b.yaw(4)), head=V(-8, 0, 0),
          hips_at=V(-0.06 * s * leg, 0.02 * leg, -0.05 * leg), hips=V(0, 0, 0))
    k.key(68, 'in', **shield(b, -0.12, -0.52, -0.12), spine=V(7, 0, b.yaw(-4)), head=V(-14, 0, 0),
          hips_at=V(-0.06 * s * leg, 0.03 * leg, -0.12 * leg))
    k.key(74, 'out', **shield(b, 0.32, -0.55, 0.1), spine=V(-4, 0, b.yaw(4)), head=V(-8, 0, 0),
          hips_at=V(-0.06 * s * leg, 0.02 * leg, -0.05 * leg))
    k.key(78, 'in', **shield(b, -0.12, -0.52, -0.12), **shouldered, spine=V(8, 0, b.yaw(-4)), head=V(-18, 0, 0),
          hips_at=V(-0.06 * s * leg, 0.03 * leg, -0.13 * leg))
    k.key(92, spine=V(4, 0, 0), head=V(-14, 0, b.yaw(4)), hips_at=V(-0.03 * s * leg, 0, -0.09 * leg))
    return Clip(n, k, loop=True)


def pounding_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    s = b.sign()
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    high = hammer(b, -30, 0.1, -0.12, 0.9, 4, (0.7, 0.0, -0.3))
    for i, f in enumerate((10, 28)):
        out = 0.16 - 0.16 * i
        struck = hammer(b, 104, out, -0.74, -0.7, -4 - 14 * i, (0.8, 0.4, -0.3))
        k.key(f, 'out', **high, **shield(b, 0.3, -0.35, -0.1), spine=V(-12, 0, b.yaw(10)), hips=V(-2, 0, b.yaw(4)),
              head=V(-6, 0, b.yaw(-6)), hips_at=V(0, 0.02 * leg, 0.0))
        k.key(f + 3, 'in', **hammer(b, 38, 0.3, -0.68, 0.35, 0, (0.8, 0.2, -0.3)))
        k.key(f + 6, 'in', **struck, **shield(b, 0.32, -0.2, -0.35), spine=V(24, 0, b.yaw(-10)), hips=V(8, 0, b.yaw(-5)),
              head=V(-22, 0, b.yaw(6)), hips_at=V(0, 0.09 * leg, -0.27 * leg))
        k.key(f + 8, 'out', spine=V(21, 1.5 * s, b.yaw(-9)), hips_at=V(0, 0.09 * leg, -0.23 * leg))
        k.key(f + 14, **hammer(b, 46, 0.36, -0.7, -0.12, 0, (0.8, 0.2, -0.4)))
        k.key(f + 11, **struck, spine=V(23, 0, b.yaw(-10)), hips_at=V(0, 0.09 * leg, -0.26 * leg))
    k.key(48, 'out', **hammer(b, 10, 0.2, -0.35, 0.1, 10, (0.3, 0.2, -0.9)), **shield(b, 0.45, -0.3, 0.05), spine=V(-14, 0, 0),
          head=V(-22, 0, 0), hips=V(-3, 0, 0), hips_at=V(0, 0.03 * leg, 0.0))
    for i, f in enumerate((52, 56)):
        k.key(f, spine=V(-15, 3 * (1 - 2 * i), 0), head=V(-24, 0, 12 * (1 - 2 * i)))
    return into_book(rig, Clip(n, k), 58, seconds=0.35, hold=0.65, ease='out')


CLOTHS = {'cape': (1, -1.0, 14.0), 'loin_front': (-1, -2.0, 20.0), 'loin_back': (1, -2.0, 22.0)}
CLIPS = trailing({**fit({'idle': looming_idle, 'victory': pounding_victory}, between=True), 'moment': 'pose'}, CLOTHS)

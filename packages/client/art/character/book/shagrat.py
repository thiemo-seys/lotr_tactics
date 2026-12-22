from clips import Body, Keys, arc, fit, frames_for, into_book
from rig import Clip, V

from character.book.lurtz import trailing
from character.common import bob, feet, shield_at


def blade(b, theta, x, y, z, yaw=0.0, tilt=0.0, elbow=(0.9, 0.3, -0.4)):
    aim, face = arc(theta, b.yaw(yaw), tilt)
    return b.arm(b.hand, b.near(x, y, z), b.rig.aim(b.hand, aim, face), elbow)


def red_blade(rig, hand='r'):
    b = Body(rig, hand)
    leg = b.leg
    across = b.aim((-0.8, -0.3, 0.52), (-0.3, -0.75, -0.6))
    return {**b.arm(hand, b.near(0.3, -0.72, 0.4), across, (0.95, 0.1, -0.35)), **shield_at(b, 0.42, -0.42, -0.12),
            **feet(b, V(0.06, -0.09, 0), V(-0.06, 0.06, 0)), 'hips_at': V(0, 0.0, -0.17 * leg), 'hips': V(3, 0, b.yaw(6)),
            'spine': V(-6, 0, b.yaw(10)), 'head': V(-14, b.yaw(6), b.yaw(-4))}


def spoils_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, -0.02, 0), V(-0.05, 0.02, 0))
    behind = blade(b, -48, 0.42, -0.12, 0.02, 24)
    warning = blade(b, 72, 0.12, -0.62, 0.05, -6)
    guard, tucked = shield_at(b, -0.12, -0.62, -0.22), shield_at(b, 0.12, -0.45, -0.42)
    k = Keys()
    for start in (0, n):
        k.key(start, **wide, **behind, **guard, hips_at=V(0, 0, -0.14 * leg), hips=V(4, 0, 0), spine=V(9, 0, 0),
              head=V(-10, 0, 0))
    k.key(14, 'out', **tucked, spine=V(3, 0, b.yaw(-24)), hips=V(3, 0, b.yaw(-8)), head=V(4, 0, b.yaw(-46)),
          hips_at=V(b.sign() * -0.06 * leg, 0, -0.1 * leg))
    k.key(22, head=V(12, b.yaw(-5), b.yaw(-52)))
    k.key(31, spine=V(3, 0, b.yaw(-24)), head=V(4, b.yaw(5), b.yaw(-48)))
    k.key(38, 'in', **warning, **guard, spine=V(16, 0, b.yaw(10)), hips=V(5, 0, b.yaw(6)), head=V(-20, 0, b.yaw(-8)),
          hips_at=V(0, -0.06 * leg, -0.2 * leg))
    k.key(46, **blade(b, 58, 0.16, -0.58, 0.12, -10), head=V(-24, b.yaw(8), b.yaw(-8)))
    k.key(53, **warning, head=V(-20, b.yaw(-8), b.yaw(-6)))
    k.key(62, **warning, spine=V(15, 0, b.yaw(8)), head=V(-22, 0, b.yaw(-6)), hips_at=V(0, -0.05 * leg, -0.19 * leg))
    k.key(74, 'out', **blade(b, -30, 0.38, -0.2, 0.1, 12), **shield_at(b, 0.0, -0.6, -0.1), spine=V(6, 0, b.yaw(20)),
          hips=V(4, 0, b.yaw(8)), head=V(-8, 0, b.yaw(30)), hips_at=V(b.sign() * 0.05 * leg, 0, -0.14 * leg))
    k.key(86, spine=V(6, 0, b.yaw(20)), head=V(-8, 0, b.yaw(34)))

    def pose(f):
        ch = k(f)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * bob(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def trampling_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lift = V(b.sign() * 0.02, -0.12, 0.36 * leg)
    down = V(b.sign() * 0.02, -0.12, 0)
    foot = f'foot_{hand}_at'
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    for i, f in enumerate((6, 16, 26)):
        k.key(f, 'out', **{foot: b.rest[foot] + lift}, **blade(b, -30, 0.4, -0.1, 0.5 + 0.05 * i, 10),
              **shield_at(b, 0.3, -0.4, -0.1), hips_at=V(b.sign() * -0.08 * leg, 0.02 * leg, -0.03 * leg),
              hips=V(-6, 0, b.yaw(6)), spine=V(-6, 0, b.yaw(8)), head=V(8, 0, b.yaw(-6)))
        k.key(f + 4, 'in', **{foot: b.rest[foot] + down}, **blade(b, 5, 0.34, -0.25, 0.15, 10),
              **shield_at(b, 0.15, -0.45, -0.4), hips_at=V(b.sign() * 0.04 * leg, -0.05 * leg, -0.17 * leg),
              hips=V(5, 0, 0), spine=V(17, 0, b.yaw(-4)), head=V(4, 0, 0))
    k.key(37, 'out', **blade(b, 4, 0.06, -0.38, 0.86, 0), spine=V(-10, 0, b.yaw(8)), hips=V(-3, 0, 0),
          head=V(-4, 0, 0), hips_at=V(0, 0.02 * leg, -0.02 * leg))
    plunged = blade(b, 158, -0.12, -0.82, -0.22, 0, 0.0, (0.8, 0.4, -0.3))
    k.key(41, 'smooth', **blade(b, 72, 0.0, -0.5, 0.4, 0, 0.0, (0.8, 0.3, -0.3)))
    k.key(44, 'in', **plunged, spine=V(27, 0, b.yaw(-6)), hips=V(8, 0, 0), head=V(-6, 0, 0),
          hips_at=V(0, -0.06 * leg, -0.26 * leg))
    k.key(48, spine=V(25, 0, b.yaw(2)), head=V(-4, 0, b.yaw(8)))
    k.key(53, **plunged, spine=V(27, 0, b.yaw(-8)), head=V(-8, 0, b.yaw(-6)), hips_at=V(0, -0.06 * leg, -0.27 * leg))
    k.key(55, **{foot: b.rest[foot] + down})
    return into_book(rig, Clip(n, k), 56, seconds=0.35, hold=0.7, ease='out')


CLOTHS = {'cape': (1, -1.0, 11.0), 'tabard_front': (-1, -2.0, 24.0), 'tabard_back': (1, -1.0, 10.0)}
CLIPS = trailing({**fit({'idle': spoils_idle}, between=True), **fit({'victory': trampling_victory}, between=True),
                  'moment': 'pose'}, CLOTHS)

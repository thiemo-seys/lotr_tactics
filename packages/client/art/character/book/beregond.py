from clips import Body, Keys, arc, fit, frames_for, into_book
from rig import Clip, V

from character.common import axe_up, bob, feet
from character.frodo import looped


def held(b, x=0.0, y=0.0, z=0.0, tip=0.0):
    return b.arm(b.off, b.wrist(b.off, x, y, z), b.tip(tip))


def sword(b, theta, at, yaw=0.0, elbow=(0.9, 0.3, -0.3)):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


def across(b, struck):
    aim = b.out(-0.85, -0.4 + 0.12 * struck, 0.42)
    return b.arm(b.hand, b.near(-0.12 - 0.16 * struck, -0.95 + 0.06 * struck, 0.05), b.rig.aim(b.hand, aim, V(0, -0.4, -1)),
                 (0.8, 0.2, -0.6))


def captain_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.03, -0.05, 0), V(-0.04, 0.05, 0))
    wall = dict(hips_at=V(0, 0, -0.13 * leg), hips=V(3, 0, b.yaw(4)), spine=V(8, 0, b.yaw(6)), head=V(-9, 0, b.yaw(-8)),
                cape=V(-2, 0, 0))
    ready = sword(b, 34, (0.42, -0.45, 0.1), yaw=-6)
    k = Keys()
    k.key(0, **ready, **held(b), **wall)
    k.key(7, 'out', **sword(b, 10, (0.3, -0.7, 0.2), yaw=-20), spine=V(5, 0, b.yaw(12)))
    for f in (12, 22):
        k.key(f, 'in', **across(b, 1.0), **held(b, -0.04, -0.05, 0.03), spine=V(10, 0, b.yaw(-6)), hips_at=V(0, 0, -0.17 * leg),
              head=V(-12, 0, b.yaw(2)))
        k.key(f + 5, 'out', **across(b, -1.6), **held(b), spine=V(5, 0, b.yaw(8)), hips_at=V(0, 0, -0.11 * leg))
    k.key(38, **ready, **wall)
    k.key(48, 'out', **held(b, 0.05, -0.1, 0.42, -6), **sword(b, 62, (0.4, -0.75, 0.2), yaw=4), hips_at=V(0, -0.02 * leg, -0.02 * leg),
          spine=V(-5, 0, b.yaw(-10)), head=V(-12, 0, b.yaw(20)), cape=V(9, 0, 0))
    k.key(56, **held(b, 0.05, -0.1, 0.36, -8), head=V(-12, 0, b.yaw(28)), cape=V(3, 0, 0))
    k.key(64, 'out', **held(b, 0.05, -0.1, 0.44, -4), **sword(b, 66, (0.4, -0.8, 0.22), yaw=8), head=V(-14, 0, b.yaw(26)),
          cape=V(7, 0, 0))
    k.key(71, 'in', **held(b, 0, 0, -0.02), hips_at=V(0, 0, -0.2 * leg), spine=V(13, 0, 0), head=V(-6, 0, 0), cape=V(-4, 0, 0))
    k.key(76, 'out', **held(b), **ready, hips_at=V(0, 0, -0.15 * leg), spine=V(10, 0, b.yaw(2)))
    k.key(88, head=V(-9, 0, b.yaw(-34)), spine=V(8, 0, b.yaw(8)))
    k.key(n, **ready, **held(b), **wall)

    def pose(f):
        ch = looped(k, f, n, {'head': 2, 'cape': 3})
        ch.update(wide)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * bob(f, n, 4))
        return ch

    return Clip(n, pose, loop=True)


def white_company_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **held(b))
    for start, turn in ((0, 2), (14, -14)):
        k.key(start + 6, 'out', **sword(b, 74, (0.42, 0.1, 0.12), yaw=turn), **held(b, 0.02, 0.0, 0.05), hips_at=V(0, 0.05 * leg, -0.1 * leg),
              hips=V(0, 0, b.yaw(6)), spine=V(0, 0, b.yaw(20)), head=V(-4, 0, b.yaw(-16)), cape=V(-6, 0, 0))
        k.key(start + 10, 'in', **sword(b, 88, (0.12, -0.95, 0.1), yaw=turn), **held(b, 0.12, 0.12, 0.03),
              hips_at=V(0, -0.13 * leg, -0.18 * leg), hips=V(5, 0, b.yaw(-8)), spine=V(14, 0, b.yaw(-14)), head=V(-12, 0, b.yaw(8)),
              cape=V(15, 0, 0))
        k.key(start + 13, 'out', **sword(b, 90, (0.12, -0.9, 0.06), yaw=turn), spine=V(12, 0, b.yaw(-12)))
    k.key(33, **sword(b, 20, (0.35, -0.5, 0.1)), **held(b), hips_at=V(0, 0, -0.1 * leg), hips=V(0, 0, 0), spine=V(4, 0, 0),
          head=V(-4, 0, 0), cape=V(0, 0, 0))
    k.key(41, 'out', **held(b, 0.05, -0.08, 0.5, -4), **axe_up(b, 0.6, 0, out=0.35), hips_at=V(0, 0.01 * leg, 0.01 * leg),
          spine=V(-9, 0, b.yaw(-8)), head=V(-18, 0, b.yaw(-6)), cape=V(10, 0, 0))
    k.key(46, **held(b, 0.05, -0.08, 0.46, -6), spine=V(-8, 0, b.yaw(-6)))
    k.key(51, 'in', **held(b, 0, -0.03, -0.02), hips_at=V(0, 0, -0.18 * leg), spine=V(12, 0, 0), head=V(-2, 0, 0), cape=V(-3, 0, 0))
    return into_book(rig, Clip(n, k), 52, seconds=0.45, hold=0.6, ease='out')


def captain(rig):
    b = Body(rig)
    leg = b.leg
    return {**axe_up(b, 0.93, -5, out=0.28), **held(b, 0.02, -0.12, 0.14), **feet(b, V(0.02, -0.04, 0), V(-0.03, 0.04, 0)),
            'hips_at': V(0, 0, -0.05 * leg), 'hips': V(0, 0, b.yaw(4)), 'spine': V(-7, 0, b.yaw(8)),
            'head': V(-9, 0, b.yaw(-10)), 'cape': V(8, 0, 0)}


CLIPS = fit({'idle': captain_idle, 'victory': white_company_victory, 'moment': 'pose'}, between=True)

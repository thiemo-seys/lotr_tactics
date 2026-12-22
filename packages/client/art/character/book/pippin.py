from clips import Body, Keys, arc, fit, frames_for, into_book
from rig import Clip, V

from character.common import bob, feet
from character.frodo import looped


def sword(b, theta, at, yaw=0.0, elbow=(0.9, 0.2, -0.4)):
    aim, _ = arc(theta, -b.yaw(yaw))
    return b.arm(b.off, b.near(*at, b.off), b.rig.aim(b.off, aim, b.out(1, 0, 0)), elbow)


def stone(b, *at, elbow=(0.9, 0.2, -0.4)):
    return b.arm(b.hand, b.near(*at), b.aim((0.0, -0.2, 1.0), (1.0, 0.0, 0.0)), elbow)


def guard_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.03, 0.0, 0), V(-0.03, 0.0, 0))
    ward = sword(b, 72, (0.15, -0.62, -0.2), yaw=34)
    cocked = {**b.arm(hand, b.wrist(hand, 0.02, 0.02, 0.0), b.tip(-6)), f'elbow_{hand}': b.rest[f'elbow_{hand}']}
    low = dict(hips_at=V(0, 0, -0.12 * leg), hips=V(2, 0, 0), spine=V(6, 0, b.yaw(-8)), head=V(-4, 0, b.yaw(8)),
               cape=V(0, 0, 0))
    k = Keys()
    k.key(0, **wide, **ward, **cocked, **low)
    k.key(7, **sword(b, -10, (0.35, -0.35, 0.25)), spine=V(2, 0, b.yaw(-16)), hips_at=V(-0.05 * leg, 0, -0.1 * leg))
    k.key(12, 'in', **sword(b, 82, (-0.1, -0.8, -0.25), yaw=-34), spine=V(13, 0, b.yaw(12)), cape=V(12, 0, 0),
          hips_at=V(0.02 * leg, -0.06 * leg, -0.18 * leg))
    k.key(20, 'in', **sword(b, 70, (0.35, -0.7, 0.05), yaw=36), spine=V(8, 0, b.yaw(-16)), cape=V(6, 0, 0),
          hips_at=V(-0.04 * leg, -0.03 * leg, -0.15 * leg))
    k.key(32, 'out', **sword(b, 2, (-0.25, -0.6, 0.12), yaw=0), **stone(b, 0.2, -0.05, -0.75, elbow=(0.9, 0.4, 0.0)),
          hips_at=V(0, 0, 0.0), hips=V(0, 0, 0), spine=V(-5, 0, 0), head=V(-6, 0, 0), cape=V(2, 0, 0), **feet(b))
    k.key(44, spine=V(-6, 0, 0), head=V(-6, 0, 0))
    k.key(48, 'in', head=V(16, 5, 0), hips_at=V(0, 0, -0.03 * leg))
    k.key(56, head=V(14, 7, b.yaw(6)), **stone(b, 0.12, -0.35, 0.1))
    k.key(62, 'out', **stone(b, 0.16, -0.38, 0.58, elbow=(1.0, 0.0, -0.2)), head=V(12, 5, b.yaw(6)))
    k.key(67, 'out', **stone(b, 0.2, -0.32, 0.7, elbow=(1.0, 0.0, -0.2)), head=V(-12, -4, b.yaw(8)), spine=V(-8, 0, b.yaw(-6)))
    k.key(74, head=V(-9, -4, b.yaw(10)), **stone(b, 0.3, -0.3, 0.6, elbow=(1.0, 0.0, -0.2)))
    k.key(n, **wide, **ward, **cocked, **low)

    def pose(f):
        ch = looped(k, f, n, {'cape': 3})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * bob(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def black_gate_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'cape': 2})
    k.key(0, **b.still())
    k.key(9, 'out', **feet(b, V(0.03, 0, 0), V(-0.03, 0, 0)), hips_at=V(0, 0.03 * leg, -0.32 * leg), hips=V(4, 0, 0),
          spine=V(14, 0, b.yaw(12)), head=V(-20, 0, b.yaw(-8)), **sword(b, 30, (0.25, -0.3, -0.35)),
          **stone(b, 0.35, -0.2, 0.1), cape=V(-2, 0, 0))
    k.key(14, hips_at=V(0, 0.03 * leg, -0.34 * leg))
    k.key(18, 'in', hips_at=V(0, -0.04 * leg, 0.04 * leg), hips=V(0, 0, 0), spine=V(-8, 0, b.yaw(-16)), head=V(-20, 0, b.yaw(8)),
          **sword(b, 0, (0.25, -0.45, 0.9), elbow=(0.9, 0.2, -0.3)), **stone(b, 0.55, 0.0, -0.3), cape=V(18, 0, 0))
    k.key(25, **feet(b, V(0.03, 0, 0), V(-0.03, 0, 0)), spine=V(-7, 0, b.yaw(-15)), hips_at=V(0, -0.03 * leg, 0.0))
    k.key(33, 'out', **feet(b, None, V(-0.02, 0.05, 0.05 * leg)), hips_at=V(0, 0.07 * leg, -0.12 * leg), spine=V(-14, 6, b.yaw(6)),
          head=V(-16, 6, 0), **sword(b, 62, (0.7, -0.4, 0.1), yaw=60), **stone(b, 0.7, -0.3, 0.1), cape=V(4, 0, 0))
    k.key(38, 'in', **feet(b), hips_at=V(0, 0.04 * leg, -0.16 * leg), spine=V(8, 0, 0), head=V(6, 0, 0), cape=V(8, 0, 0))
    k.key(47, 'out', **sword(b, 0, (-0.3, -0.62, 0.3)), **stone(b, 0.15, -0.05, -0.8, elbow=(0.9, 0.4, 0.0)),
          hips_at=V(0, 0, 0.01 * leg), spine=V(-7, 0, 0), head=V(-6, 0, 0), cape=V(2, 0, 0))
    k.key(57, spine=V(-8, 0, 0), head=V(-8, 0, 0))
    return into_book(rig, Clip(n, k), 58, seconds=0.35, hold=0.55, ease='out')


CLIPS = fit({'idle': guard_idle, 'victory': black_gate_victory}, between=True)

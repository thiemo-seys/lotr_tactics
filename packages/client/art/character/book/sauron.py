import math

from clips import Body, Keys, fit, frames_for, into_book, sweep_dir, wave
from rig import Clip, V

from character.common import feet
from character.sauron import PALM_DOWN, PALM_UP, arc, claw, turn


def mace(b, theta, x, y, z, yaw=0.0, tilt=0.0, elbow=(0.9, 0.2, -0.5)):
    aim, face = arc(theta, b.yaw(yaw), b.yaw(tilt))
    return b.arm(b.hand, b.near(x, y, z), b.rig.aim(b.hand, aim, face), elbow)


def level(b, phi, x, y, z, rise=8.0, elbow=(0.9, 0.2, -0.5)):
    aim, face = sweep_dir(270 + phi, rise)
    return b.arm(b.hand, b.near(x, y, z), b.rig.aim(b.hand, aim, face), elbow)


def ring_idle(rig, hand='r', seconds=4.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    s = b.sign()
    stand = feet(b, V(0.03, -0.02, 0), V(-0.03, 0.02, 0))
    trailed = mace(b, 24, 0.38, -0.12, -0.62, 14)
    lifted = mace(b, -8, 0.36, -0.42, -0.05, 10)
    seen = claw(b, -0.02, -0.72, 0.2, turn((0, 0, 1), 30) @ turn((1, 0, 0), -6), (0.9, 0.1, -0.5))
    over = claw(b, 0.36, -0.82, 0.12, PALM_DOWN, (0.8, 0.3, -0.5))
    across = claw(b, -0.2, -0.85, 0.02, PALM_DOWN, (0.9, 0.2, -0.5))
    k = Keys()
    for start in (0, n):
        k.key(start, **stand, **trailed, **seen, hips_at=V(-0.03 * s * leg, 0, -0.05 * leg), hips=V(0, 0, 0),
              spine=V(5, 0, 0), head=V(9, 0, b.yaw(-20)))
    k.key(22, **trailed, **claw(b, -0.02, -0.66, 0.28, turn((0, 0, 1), 34) @ turn((1, 0, 0), -14), (0.9, 0.1, -0.5)),
          spine=V(3, 0, b.yaw(-3)), head=V(7, 4 * s, b.yaw(-24)))
    k.key(38, 'smooth', **mace(b, 10, 0.4, -0.25, -0.35, 12), **across, spine=V(-3, 0, b.yaw(12)), hips=V(0, 0, b.yaw(4)),
          head=V(-6, 0, b.yaw(14)), hips_at=V(0.05 * s * leg, 0, -0.04 * leg))
    k.key(46, **lifted)
    k.key(72, **lifted, **over, spine=V(2, 0, b.yaw(-14)), hips=V(0, 0, b.yaw(-5)), head=V(2, 0, b.yaw(-28)),
          hips_at=V(-0.06 * s * leg, 0, -0.06 * leg))
    k.key(82, **claw(b, 0.34, -0.72, -0.18, PALM_UP.slerp(PALM_DOWN, 0.8), (0.8, 0.3, -0.5)), spine=V(6, 0, b.yaw(-13)),
          head=V(8, 0, b.yaw(-26)))
    k.key(96, **mace(b, 14, 0.38, -0.2, -0.4, 13), spine=V(4, 0, b.yaw(-4)))

    def pose(f):
        ch = k(f)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * wave(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def dagorlad_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    warding = claw(b, 0.4, -0.5, 0.05, PALM_DOWN, (0.8, 0.3, -0.5))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(9, 'out', **level(b, -70, 0.42, -0.3, 0.3, 62), **warding, spine=V(2, 0, b.yaw(30)), hips=V(0, 0, b.yaw(12)),
          head=V(0, 0, b.yaw(-28)), hips_at=V(0, 0.02 * leg, -0.07 * leg))
    k.key(13, 'in', **level(b, 0, 0.1, -0.68, 0.0, 66), spine=V(8, 0, b.yaw(-4)), hips=V(2, 0, 0), head=V(-2, 0, 0),
          hips_at=V(0, -0.03 * leg, -0.12 * leg))
    k.key(17, 'out', **level(b, 55, -0.15, -0.68, 0.05, 48), spine=V(7, 0, b.yaw(-30)), hips=V(2, 0, b.yaw(-10)),
          head=V(-2, 0, b.yaw(14)))
    k.key(23, **level(b, 66, -0.15, -0.64, 0.2, 60), spine=V(4, 0, b.yaw(-32)), head=V(-4, 0, b.yaw(18)),
          hips_at=V(0, 0, -0.08 * leg))
    k.key(28, 'in', **level(b, 0, 0.1, -0.68, 0.1, 68), spine=V(7, 0, b.yaw(2)), hips=V(2, 0, 0), head=V(-2, 0, 0),
          hips_at=V(0, -0.03 * leg, -0.12 * leg))
    k.key(32, 'out', **level(b, -60, 0.4, -0.35, 0.25, 62), spine=V(2, 0, b.yaw(30)), hips=V(0, 0, b.yaw(10)),
          head=V(-2, 0, b.yaw(-24)))
    k.key(40, 'out', **mace(b, -20, 0.32, -0.12, 0.85, 4), **claw(b, 0.3, -0.6, 0.45, PALM_DOWN), spine=V(-11, 0, b.yaw(8)),
          hips=V(-2, 0, 0), head=V(-10, 0, b.yaw(-6)), hips_at=V(0, 0.03 * leg, 0.01 * leg))
    k.key(46, 'in', **mace(b, 118, 0.05, -0.72, -0.3, 0), **claw(b, 0.35, -0.35, -0.3, PALM_DOWN), spine=V(18, 0, b.yaw(-8)),
          hips=V(4, 0, 0), head=V(-12, 0, b.yaw(6)), hips_at=V(0, 0.05 * leg, -0.2 * leg))
    k.key(49, 'out', spine=V(16, 0, b.yaw(-7)), hips_at=V(0, 0.05 * leg, -0.17 * leg))
    k.key(56, **mace(b, 118, 0.05, -0.72, -0.3, 0), spine=V(18, 0, b.yaw(-8)), head=V(-16, 0, b.yaw(4)),
          hips_at=V(0, 0.05 * leg, -0.19 * leg))
    book = into_book(rig, Clip(n, k), 57, seconds=0.6, hold=0.45, ease='smooth')

    def pose(f):
        ch = book.pose(f)
        if f > 74:
            swell = math.sin(math.pi * min(1.0, (f - 74) / 16) / 2)
            ch['head'] = V(*ch['head']) + V(-5 * swell, 0, 0)
        return ch

    return book.with_pose(pose)


CLIPS = fit({'idle': ring_idle, 'victory': dagorlad_victory,
             'death': ('knees', {'dropped': True, 'behind': 0.0, 'slump': 0.65, 'back': 0.24})}, between=True)

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from mathutils import Quaternion
from rig import Clip, V

from character.common import bob, feet

HAND = 'r'


OUT = 0.3


LEAN = 10.0


def turn(axis, degrees):
    return Quaternion(axis, math.radians(degrees))


PALM_UP = turn((0, 1, 0), 180) @ turn((1, 0, 0), 90)


PALM_DOWN = turn((1, 0, 0), 90)


def mace_up(b, height, theta=0.0, out=OUT, ahead=-0.05):
    aim, _ = arc(theta, 0.0, b.yaw(LEAN))
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def claw(b, x, y, z, aim=None, elbow=(0.7, 0.2, -0.6)):
    return b.arm(b.off, b.near(x, y, z, b.off), aim, elbow)


def shouldered(b, rock=0.0):
    aim, face = arc(-55 + 6 * rock, 0.0, b.yaw(15))
    return b.arm(b.hand, b.near(0.3, -0.35, -0.05 + 0.03 * rock), b.rig.aim(b.hand, aim, face), (0.9, 0.2, -0.5))


def eye_idle(rig, hand=HAND, seconds=3.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        roll = wave(f, n, 1)
        breath = wave(f, n, 2, -0.1)
        search = math.sin(math.tau * u + 0.5 * math.sin(math.tau * u))
        crush = bob(f, n, 1, 0.5) ** 2
        ch = feet(b, V(0.03, 0, 0), V(-0.03, 0, 0))
        ch['hips_at'] = V(0.06 * leg * roll, 0, -0.04 * leg + 0.015 * leg * breath)
        ch['hips'] = V(0, -4.0 * roll, 4.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(2 - 3.0 * breath + 5.0 * crush, 4.0 * roll, 10.0 * search)
        ch['head'] = V(-4 + 2.0 * breath + 6.0 * crush, -3.0 * roll, 26.0 * search)
        ch.update(shouldered(b, breath))
        aim = PALM_UP.slerp(PALM_DOWN, crush)
        ch.update(claw(b, 0.15 - 0.05 * crush, -0.85, -0.25 - 0.2 * crush, aim, (0.9, 0.2, -0.6)))
        return ch

    return Clip(n, pose, loop=True)


def dominion_victory(rig, hand=HAND, seconds=2.8):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    high = claw(b, 0.15, -0.15, 0.95, turn((1, 0, 0), -30), (0.6, 0.3, -0.6))
    press = claw(b, -0.05, -0.85, -0.45, PALM_DOWN, (0.9, 0.2, -0.6))
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(10, hips_at=V(0, 0, -0.08 * leg), spine=V(8, 0, b.yaw(-4)), head=V(4, 0, 0), **shouldered(b),
          **claw(b, 0.25, -0.4, -0.35, turn((1, 0, 0), 30)))
    k.key(22, 'out', hips_at=V(0, 0, 0.015 * leg), spine=V(-10, 0, b.yaw(4)), head=V(-26, 0, 0), **high)
    for i, f in enumerate(range(26, 43, 4)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (0.01 + 0.005 * s) * leg), spine=V(-10, 1.5 * s, b.yaw(4)), head=V(-26, -1.5 * s, 2 * s),
              **claw(b, 0.15 + 0.02 * s, -0.15, 0.95, turn((1, 0, 0), -30 + 6 * s), (0.6, 0.3, -0.6)))
    k.key(48, 'smooth', hips_at=V(0, 0, -0.02 * leg), spine=V(-4, 0, 0), head=V(-14, 0, 0),
          **claw(b, 0.1, -0.55, 0.35, PALM_DOWN, (0.8, 0.3, -0.6)))
    k.key(68, 'out', hips_at=V(0, -0.04 * leg, -0.08 * leg), spine=V(16, 0, b.yaw(-4)), head=V(14, 0, 0), **press,
          **mace_up(b, 0.75, -15, out=0.4, ahead=0.05))
    k.key(n, hips_at=V(0, -0.04 * leg, -0.085 * leg), spine=V(17, 0, b.yaw(-4)), head=V(16, 0, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


CLIPS = fitted(eye_idle, dominion_victory)

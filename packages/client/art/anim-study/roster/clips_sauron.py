import math

from clips import Body, Keys, arc, fit, frames_for, wave
from mathutils import Quaternion
from rig import Clip, V
from study_clips import bob, feet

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


def berserker_idle(rig, hand=HAND, seconds=2.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.05

    def pose(f):
        surge = bob(f, n, 2, 0.5)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.025 * leg * wave(f, n, 1), 0, -0.05 * leg - 0.09 * leg * surge)
        ch['hips'] = V(3, 0, 5.0 * wave(f, n, 1))
        ch['spine'] = V(6 + 8.0 * surge, 2.0 * wave(f, n, 1), -5.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-6 - 3.0 * surge, 0, 14.0 * wave(f, n, 1, 0.25))
        c, s = math.cos(math.tau * f / n), math.sin(math.tau * f / n)
        aim, face = arc(-30 + 8 * s, 0.0, b.yaw(6))
        ch.update(b.arm(hand, b.near(0.32 + 0.04 * c, -0.15, 0.3 + 0.05 * s), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.4)))
        ch.update(claw(b, 0.2 + 0.03 * s, -0.75, -0.05 + 0.06 * surge, turn((1, 0, 0), 10 * surge)))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand=HAND, seconds=2.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**mace_up(b, 0.6, -25, out=0.6), **claw(b, 0.65, 0.0, 0.45, turn((1, 0, 0), -20), (0.6, 0.4, -0.7))}
    palm = claw(b, -0.15, -0.75, -0.25, PALM_UP, (0.9, 0.2, -0.6))
    aim, face = arc(55, b.yaw(-60))
    cocked = b.arm(hand, b.near(0.45, -0.3, 0.35), b.rig.aim(hand, *arc(-35)), (0.9, 0.2, -0.3))
    beat = b.arm(hand, b.near(0.15, -0.55, -0.55), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(10, hips_at=V(0, 0, -0.12 * leg), spine=V(14, 0, 0), head=V(4, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.05, -0.05, -0.1), b.tip(5)), **claw(b, 0.15, -0.5, -0.45))
    k.key(18, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-24, 0, 0), **wide)
    for i, f in enumerate(range(22, 43, 4)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.02 + 0.01 * s) * leg), spine=V(-12, 3 * s, 1.5 * s), head=V(-24, -2 * s, 5 * s))
    k.key(48, hips_at=V(0, 0, -0.06 * leg), spine=V(6, 0, b.yaw(-6)), head=V(-4, 0, 0), **cocked, **palm)
    k.key(53, 'in', hips_at=V(0, 0, -0.08 * leg), spine=V(10, 0, b.yaw(6)), head=V(2, 0, 0), **beat)
    k.key(59, 'out', spine=V(6, 0, b.yaw(-6)), head=V(-4, 0, 0), **cocked)
    k.key(64, 'in', spine=V(10, 0, b.yaw(6)), head=V(2, 0, 0), **beat)
    k.key(72, 'out', hips_at=V(0, 0, 0.0), spine=V(-8, 0, 0), head=V(-16, 0, 0), **mace_up(b, 0.97, -6),
          **claw(b, 0.5, -0.25, 0.15, turn((1, 0, 0), -10), (0.6, 0.4, -0.7)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-6, 0, 0), head=V(-12, 0, 0), **mace_up(b, 0.95, -2))
    return Clip(n, k)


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


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': fitted(eye_idle, dominion_victory),
}

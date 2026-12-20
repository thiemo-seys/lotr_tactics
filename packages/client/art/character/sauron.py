import math

from clips import Body, Keys, arc, bounding_step, fit, frames_for, wave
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


def forward_strike(rig):
    b = Body(rig)
    k = Keys()
    end = 27
    k.key(0, **b.still())

    def mace(f, theta, tilt, x, y, z, ease='smooth', yaw=0):
        aim, face = arc(theta, yaw, tilt)
        k.key(f, ease, **b.arm('r', V(x, y, z), rig.aim('r', aim, face),
                               (0.95, 0.18, -0.45), world=1.0))

    def pose(f, pitch, twist, low, lean, side=0, roll=0, gaze=0):
        k.key(f, spine=V(pitch * 0.73, roll, twist * 0.67), hips=V(pitch * 0.27, 0, twist * 0.33),
              head=V(gaze - pitch * 0.72, -roll * 0.8, -twist * 0.84), hips_at=V(side, -lean, -low))

    def ring_hand(f, x, y, z, palm):
        k.key(f, **b.arm('l', V(x, y, z), PALM_UP.slerp(PALM_DOWN, palm),
                         (0.85, 0.3, -0.48), world=1.0))

    for f in (0, end):
        pose(f, 2, 0, 0.035, 0)
        mace(f, -53, -14, -0.54, -0.20, 1.53)
        ring_hand(f, 0.47, -0.48, 1.38, 0.08)

    pose(3, -6, -28, 0.025, -0.03, -0.025, 1, -6)
    pose(5, -4, -20, 0.04, -0.01, -0.02, 0, -3)
    pose(6, 1, -8, 0.065, 0.035, 0.01, -2, 2)
    pose(7, 4, 10, 0.086, 0.025, 0.02, -3, 5)
    pose(9, 7, 17, 0.092, 0.04, 0.035, -2, 7)
    pose(12, 6, 16, 0.092, 0.04, 0.035, -2, 6)
    pose(18, -1, -3, 0.04, -0.01, -0.02, -2, -2)
    mace(3, -12, -10, -0.58, 0.04, 1.82)
    mace(5, 23, -12, -0.54, -0.18, 1.96)
    mace(6, 92, -4, -0.43, -0.15, 1.86, 'in', 19)
    mace(7, 137, 0, -0.30, -0.64, 1.53, 'in', 24)
    mace(8, 136, 0, -0.25, -0.65, 1.48, 'out', 21)
    mace(10, 135, 0, -0.23, -0.63, 1.455, 'out', 19)
    mace(12, 135, 0, -0.24, -0.63, 1.46, 'linear', 19)
    mace(14, 132, 0, -0.43, -0.41, 1.45, 'smooth', 17)
    mace(16, 114, 0, -0.61, -0.22, 1.52, 'in', 17)
    mace(17, 74, 0, -0.63, -0.15, 1.6, 'smooth', 16)
    mace(18, 36, -4, -0.62, -0.20, 1.68, 'smooth', 12)
    mace(19, 8, -9, -0.59, -0.22, 1.74)
    ring_hand(2, 0.27, -0.69, 1.72, 0.46)
    ring_hand(5, 0.15, -0.78, 1.88, 0.68)
    ring_hand(8, 0.54, -0.55, 1.63, 1)
    ring_hand(12, 0.62, -0.38, 1.58, 1)
    ring_hand(18, 0.45, -0.55, 1.68, 0.18)
    return bounding_step(rig, Clip(end, k, marks={'strike': 7}))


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

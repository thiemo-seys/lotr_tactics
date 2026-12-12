import math

from clips import Body, Keys, Pole, fit, frames_for, hanging, resting, robed, staff_at, staff_way, wave
from rig import Clip, V

from character.common import bob


def staff(b, p, x, y, z, lean, inward=0.0, out=0.0, world=1.0):
    reach = b.rig.reach(f'arm_{b.hand}')
    return staff_at(p, p.grip + reach * b.out(x, y, z), staff_way(b, p, lean, inward, out), world)


def off_hand(b, x, y, z, tip=None, elbow=None):
    return b.arm(b.off, b.near(x, y, z, b.off), None if tip is None else b.tip(tip), elbow)


def wizard(idle, victory, pole='r', rest=None, beard=True):
    clips = fit({'idle': idle, 'victory': victory}, pole=pole, free=('idle', 'victory'), ahead=1.0)
    if rest:
        clips = resting(clips, held=rest)
    if beard:
        clips = hanging(clips)
    return robed(clips)


def command_idle(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        rise = bob(f, n, 1, 0.5)
        lift = math.sin(math.pi * min(max((u - 0.38) / 0.24, 0.0), 1.0)) ** 2
        thump = math.exp(-((u - 0.62) / 0.05) ** 2)
        ch = b.planted()
        ch['hips_at'] = V(b.side * 0.06 * leg * (1 - rise), -0.02 * leg * (1 - rise),
                          -0.07 * leg + 0.07 * leg * rise - 0.05 * leg * thump)
        ch['hips'] = V(3 - 3 * rise, b.side * -3.0 * (1 - rise), b.yaw(-6) * (1 - rise))
        ch['spine'] = V(12 - 18 * rise + 2 * thump, b.side * -4.0 * (1 - rise), b.yaw(-10) * (1 - rise)
                        + 6 * wave(f, n, 1, 0.1))
        ch['head'] = V(-6 - 8 * rise + 14 * thump, 0, 30.0 * wave(f, n, 1, 0.15) + 8 * wave(f, n, 3, 0.3))
        ch.update(p.lifted(0.22 * lift))
        return ch

    return Clip(n, pose, loop=True)


def command_victory(rig, hand='r', seconds=2.8):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hip = b.arm(b.off, b.wrist(b.off, 0.12, 0.16, 0.14), None, (1.0, 0.3, 0))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(6, hips_at=V(0, 0, -0.09 * leg), spine=V(10, 0, 0), head=V(6, 0, 0), **staff(b, p, -0.05, -0.1, 0.1, 4))
    k.key(15, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-14, 0, b.yaw(4)), head=V(-26, 0, 0),
          **staff(b, p, 0.3, -0.12, 1.3, -4, 0, 4), **off_hand(b, 0.7, -0.15, 0.25, -30, (0.6, 0.4, -0.7)))
    k.key(25, hips_at=V(0, 0, 0.025 * leg), spine=V(-12, 0, b.yaw(4)), head=V(-22, 0, 0),
          **staff(b, p, 0.3, -0.12, 1.32, -3, 0, 4), **off_hand(b, 0.72, -0.12, 0.3, -30))
    k.key(32, 'in', hips_at=V(b.side * 0.05 * leg, 0, -0.08 * leg), hips=V(0, b.side * -3, 0),
          spine=V(10, b.side * -4, b.yaw(-8)), head=V(-2, 0, 0), **p.planted(), **hip)
    shake = list(range(37, 68, 3))
    for i, f in enumerate(shake):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.6 * i / len(shake)
        k.key(f, hips_at=V(b.side * 0.04 * leg, 0, (-0.04 + (0.02 if s > 0 else -0.005) * fade) * leg),
              spine=V(-10 + 4 * s * fade, b.side * -4, b.yaw(-6)), head=V(-24 + 6 * s * fade, 2 * s * fade, b.yaw(6)))
    k.key(n, 'smooth', hips_at=V(b.side * 0.04 * leg, 0, -0.04 * leg), spine=V(-6, b.side * -4, b.yaw(-6)),
          head=V(-12, 0, b.yaw(10)))
    return Clip(n, k)


B = wizard(command_idle, command_victory, rest=('idle',))


CLIPS = {'idle': B['idle'], 'victory': B['victory']}

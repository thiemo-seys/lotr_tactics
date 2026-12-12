import math

from clips import Body, Keys, Pole, frames_for, wave
from rig import Clip, V

from character.gandalf import off_hand, staff, wizard


def east_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        gaze = math.sin(math.pi * min(max(u / 0.45, 0.0), 1.0)) ** 2
        far = math.sin(math.pi * min(max((u - 0.45) / 0.55, 0.0), 1.0)) ** 2
        ch = b.planted()
        ch['hips_at'] = V(b.side * 0.04 * leg, 0, -0.05 * leg + 0.015 * leg * far)
        ch['hips'] = V(2, b.side * -2.0, b.yaw(-4) * far)
        ch['spine'] = V(6 * gaze - 3 * far, b.side * -2.0, b.yaw(-14) * far + 3 * wave(f, n, 2))
        ch['head'] = V(18 * gaze - 6 * far, 2 * wave(f, n, 2, 0.2), b.yaw(-38) * far)
        ch.update(p.planted())
        ch.update(off_hand(b, -0.05 + 0.1 * (1 - gaze), -0.6 - 0.05 * gaze, -0.35 + 0.8 * gaze, None,
                           (0.8, 0.0, -0.6)))
        return ch

    return Clip(n, pose, loop=True)


def east_victory(rig, hand='r', seconds=2.8):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(7, hips_at=V(0, 0, -0.07 * leg), spine=V(10, 0, 0), head=V(10, 0, 0), **staff(b, p, -0.05, -0.05, 0.12, 3),
          **off_hand(b, -0.05, -0.55, -0.3, None, (0.8, 0.1, -0.6)))
    k.key(16, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-12, 0, b.yaw(-4)), head=V(-24, 0, 0),
          **staff(b, p, 0.3, -0.1, 1.2, -4, 0, 6), **off_hand(b, 0.55, -0.15, 0.9, None, (0.8, 0.3, -0.4)))
    k.key(36, hips_at=V(0, 0, 0.025 * leg), spine=V(-10, 0, b.yaw(-4)), head=V(-20, 0, 0),
          **staff(b, p, 0.32, -0.1, 1.22, -4, 0, 6), **off_hand(b, 0.57, -0.15, 0.92, None))
    k.key(46, 'in', hips_at=V(b.side * 0.03 * leg, 0, -0.06 * leg), spine=V(8, 0, 0), head=V(8, 0, 0),
          **p.planted(), **off_hand(b, -0.3, -0.45, -0.25, None, (0.9, 0.1, -0.4)))
    k.key(n, hips_at=V(b.side * 0.03 * leg, 0, -0.04 * leg), spine=V(10, 0, 0), head=V(22, 0, 0),
          **p.planted(), **off_hand(b, -0.31, -0.45, -0.26, None))
    return Clip(n, k)


B = wizard(east_idle, east_victory)


CLIPS = {'idle': B['idle'], 'victory': B['victory']}

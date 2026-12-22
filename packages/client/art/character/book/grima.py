import math

from clips import Body, Keys, fit, frames_for, into_book, robed, swaying, wave
from rig import Clip, V

from character.book.gandalf import rippling
from character.common import feet

TAILS = {'stole_l': (5, 0.0), 'stole_r': (5, 0.35)}


def stone(b, x, y, z, tip=0.0, elbow=(0.8, 0.2, -0.6)):
    return b.arm('l', b.near(x, y, z, 'l'), b.tip(tip), elbow)


def knife(b, x, y, z, tip=0.0, elbow=(0.8, 0.4, -0.5)):
    return b.arm('r', b.near(x, y, z), b.tip(tip), elbow)


def coveting_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2})
    hugged = stone(b, -0.12, -0.6, -0.14)
    ready = knife(b, 0.05, -0.35, -0.6, 12)
    for start in (0, n):
        k.key(start, **feet(b, V(0.02, -0.03, 0), V(-0.02, 0.03, 0)), **hugged, **ready, hips_at=V(0, 0, -0.08 * leg),
              hips=V(4, 0, 0), spine=V(9, 0, b.yaw(-6)), head=V(-4, 0, b.yaw(-10)))
    k.key(20, **stone(b, -0.18, -0.74, 0.3, -12, (0.8, 0.0, -0.6)), hips_at=V(0.02 * leg, -0.03 * leg, -0.06 * leg),
          spine=V(5, 0, b.yaw(-10)), head=V(-4, 8, b.yaw(-14)))
    k.key(42, **stone(b, -0.14, -0.72, 0.34, -16, (0.8, 0.0, -0.6)), spine=V(6, 0, b.yaw(-10)), head=V(-3, 10, b.yaw(-12)))
    k.key(49, 'in', **stone(b, 0.02, -0.4, -0.24), **knife(b, 0.22, -0.7, -0.16, 16), hips_at=V(0, 0.02 * leg, -0.13 * leg),
          hips=V(3, 0, b.yaw(6)), spine=V(12, 0, b.yaw(18)), head=V(-10, 0, b.yaw(36)))
    k.key(66, **stone(b, 0.02, -0.4, -0.24), **knife(b, 0.26, -0.74, -0.1, 14), spine=V(11, 0, b.yaw(20)),
          head=V(-11, 0, b.yaw(40)))
    k.key(76, **knife(b, 0.1, -0.7, -0.2, 18), hips_at=V(0.03 * leg, 0.02 * leg, -0.12 * leg),
          hips=V(3, 0, b.yaw(-4)), spine=V(13, 0, b.yaw(-14)), head=V(-11, 0, b.yaw(-38)))
    k.key(90, **stone(b, -0.02, -0.44, -0.22), **knife(b, 0.08, -0.6, -0.3, 14), spine=V(13, 0, b.yaw(-14)),
          head=V(-10, 0, b.yaw(-36)))

    def pose(f):
        ch = k(f if f < n else 0)
        ch['hips_at'] = ch['hips_at'] + V(0.012 * leg * wave(f, n, 1), 0, 0.012 * leg * wave(f, n, 3))
        ch['spine'] = ch['spine'] + V(1.2 * wave(f, n, 3, 0.2), 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def master_of_the_stone_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(8, **feet(b, V(0, -0.05 * leg, 0.05 * leg), None), **stone(b, 0.0, -0.42, -0.26), **knife(b, 0.15, -0.6, -0.45, 14),
          hips_at=V(0, 0, -0.12 * leg), spine=V(16, 0, b.yaw(10)), head=V(-2, 0, b.yaw(30)))
    k.key(13, 'in', **feet(b, V(0, -0.1 * leg, 0), None), hips_at=V(0, -0.05 * leg, -0.15 * leg))
    k.key(20, head=V(-2, 0, b.yaw(-28)), spine=V(17, 0, b.yaw(-10)))
    for i, f in enumerate(range(24, 42, 3)):
        jerk = i % 2
        k.key(f, **stone(b, -0.14, -0.68, 0.1 + 0.05 * jerk, -8, (0.8, 0.0, -0.6)), hips_at=V(0, -0.05 * leg, (-0.13 - 0.03 * jerk) * leg),
              spine=V(13 + 5 * jerk, 0, 0), head=V(2 - 8 * jerk, 7, b.yaw(-10)))
    k.key(43, 'in', **stone(b, -0.05, -0.5, -0.3), hips_at=V(0, -0.02 * leg, -0.18 * leg), spine=V(20, 0, 0),
          head=V(8, 0, 0), **feet(b))
    held = into_book(rig, Clip(n, k), 44, seconds=0.45, hold=0.75, ease='out')

    def pose(f):
        ch = held.pose(f)
        if f > 56:
            shake = min(1.0, (f - 56) / 5) * math.exp(-(f - 56) / 18) * math.sin(math.tau * (f - 56) / 5)
            ch['spine'] = V(*ch['spine']) + V(-4 * min(1.0, (f - 56) / 6) + 2.5 * shake, 0, 0)
            ch['head'] = V(*ch['head']) + V(-8 * min(1.0, (f - 56) / 6) + 5 * shake, 0, 0)
        return ch

    return held.with_pose(pose)


def swinging(clips):
    for tail in TAILS:
        clips = swaying(clips, tail, share=0.5, lag=2, drag=0.5)
    return rippling(clips, TAILS)


CLIPS = swinging({
    **robed(fit({'idle': coveting_idle, 'victory': master_of_the_stone_victory}, between=True)),
    'moment': robed({'moment': ('pose', {})})['moment'],
})

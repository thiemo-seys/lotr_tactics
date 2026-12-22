
from clips import Body, Keys, fit, frames_for, into_book, robed, swaying, wave
from rig import Clip, V

from character.book.gandalf import billowing, off_ground, rippling
from character.common import feet

FLUTTER = {'token_cloak': (-7, 0.0), 'token_hem': (-10, 0.25)}
WAVES = {'cape': (3, 0.0), 'cape_low': (6, 0.2)}


def tokens(b, x, y, z, aim=None, elbow=(0.8, 0.2, -0.6)):
    return b.arm('l', b.near(x, y, z, 'l'), aim, elbow)


def palm(b, x, y, z, tip=0.0, elbow=(0.9, 0.2, -0.4)):
    return b.arm('r', b.near(x, y, z), b.tip(tip), elbow)


def shown_to_the_captains(rig):
    b = Body(rig)
    return {'hips': V(0, 0, b.yaw(8)), 'spine': V(-7, 0, b.yaw(8)), 'head': V(-10, 7, b.yaw(-10)),
            'cape': V(5, 0, 0), 'cape_low': V(6, 0, 0), **tokens(b, 0.36, -0.64, 0.52, b.tip(-6)),
            **palm(b, 0.72, -0.28, 0.36, -10)}


def taunting_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2, 'cape': 3})
    for start in (0, n):
        k.key(start, **feet(b, V(0.02, 0, 0), V(-0.02, 0, 0)), **tokens(b, 0.32, -0.62, -0.05), **palm(b, 0.55, -0.35, 0.1),
              hips_at=V(0, 0, -0.03 * leg), hips=V(0, 0, 0), spine=V(-2, 0, 0), head=V(-8, 6, b.yaw(10)), cape=V(0, 0, 0))
    k.key(16, 'out', **tokens(b, 0.06, -0.9, 0.3, b.tip(-8)), **palm(b, 0.45, 0.05, -0.55, 20), hips_at=V(0, -0.06 * leg, -0.07 * leg),
          hips=V(3, 0, b.yaw(8)), spine=V(12, 0, b.yaw(12)), head=V(-10, 9, b.yaw(-6)), cape=V(6, 0, 0))
    for i, f in enumerate(range(21, 42, 5)):
        s = 1 if i % 2 else -1
        k.key(f, **tokens(b, 0.08 + 0.11 * s, -0.9, 0.34 - 0.05 * (i % 2), b.tip(-8)), head=V(-10, 9 * s, b.yaw(-6)))
    k.key(52, 'in', **tokens(b, 0.62, -0.25, 0.0), **palm(b, 0.3, -0.75, 0.3, -30), hips_at=V(0, 0.04 * leg, -0.05 * leg),
          hips=V(-2, 0, b.yaw(-8)), spine=V(-8, 0, b.yaw(-14)), head=V(-12, -4, b.yaw(8)), cape=V(8, 0, b.yaw(-8)))
    k.key(64, **tokens(b, 0.64, -0.22, 0.04), **palm(b, 0.34, -0.8, 0.22, -48), head=V(-14, -6, b.yaw(10)))
    k.key(80, **tokens(b, 0.55, -0.3, -0.05), **palm(b, 0.8, -0.3, 0.35, -10), spine=V(-9, 0, b.yaw(-8)),
          head=V(-20, 4, b.yaw(-8)), hips=V(-2, 0, 0))

    def pose(f):
        ch = k(f if f < n else 0)
        ch['hips_at'] = ch['hips_at'] + V(0.015 * leg * wave(f, n, 1), 0, 0.01 * leg * wave(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def no_ransom_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(12, **tokens(b, 0.72, -0.2, -0.12), **palm(b, -0.35, -0.55, -0.15, 10, (0.8, 0.2, -0.5)),
          hips_at=V(0, 0.03 * leg, -0.12 * leg), hips=V(4, 0, 0), spine=V(26, 0, b.yaw(6)), head=V(8, 0, 0), cape=V(6, 0, 0))
    k.key(20, **tokens(b, 0.74, -0.16, -0.08), spine=V(27, 0, b.yaw(6)), head=V(-6, 8, b.yaw(-10)))
    k.key(28, 'out', **tokens(b, 0.32, -0.3, 0.86, b.tip(-4), (0.9, 0.2, -0.3)), **palm(b, 0.7, -0.1, -0.2, -20),
          hips_at=V(0, 0.01 * leg, 0.01 * leg), hips=V(-2, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0), cape=V(9, 0, 0))
    for i, f in enumerate(range(31, 50, 3)):
        jerk = i % 2
        k.key(f, spine=V(-12 + 5 * jerk, 0, 0), head=V(-24 + 9 * jerk, 0, 0), hips_at=V(0, 0.01 * leg, -0.02 * leg * jerk),
              **tokens(b, 0.32, -0.3, 0.86 - 0.06 * jerk, b.tip(-4), (0.9, 0.2, -0.3)))
    k.key(54, 'in', **tokens(b, 0.36, -0.5, 0.12), hips_at=V(0, 0, -0.07 * leg), spine=V(7, 0, b.yaw(-8)),
          head=V(-4, 0, 0))
    return into_book(rig, Clip(n, k), 54, seconds=0.45, hold=0.65, ease='out')


def dangling(clips):
    swung = swaying(clips, 'token_cloak', share=0.85, lag=2, drag=0.5)
    blown = rippling(swaying(swung, 'token_hem', share=0.3, lag=3, drag=0.6), FLUTTER)
    return off_ground(off_ground(blown, 'token_cloak'), 'token_hem')


WIND = {'moment': ((23, 56, {'cape': (8, 0, 0), 'cape_low': (8, 0, 0), 'token_cloak': (-10, 0, 0), 'token_hem': (-12, 0, 0)}),)}


CLIPS = dangling(billowing({
    **robed(fit({'idle': taunting_idle, 'victory': no_ransom_victory}, between=True)),
    'moment': robed({'moment': ('pose', {})})['moment'],
}, WIND, WAVES))

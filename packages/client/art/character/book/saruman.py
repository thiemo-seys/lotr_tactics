import math

from clips import Body, Keys, Pole, frames_for, hanging, into_book, robed
from rig import Clip, V

from character.book.gandalf import billowing, book_wizard
from character.common import bob
from character.gandalf import off_hand, staff


def of_many_colours(rig):
    b = Body(rig)
    p = Pole(rig, 'r')
    return {'hips': V(0, 0, b.yaw(6)), 'spine': V(-9, 0, b.yaw(4)), 'head': V(-13, 0, b.yaw(-6)),
            'cape': V(9, 0, 0), 'cape_low': V(8, 0, 0), **staff(b, p, 0.24, -0.1, 0.32, -4, 0, 10),
            **off_hand(b, 0.42, -0.42, 0.62, None, (0.9, 0.2, -0.4))}


def shimmering_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hoarded = off_hand(b, -0.12, -0.62, -0.12, None, (0.8, 0.1, -0.6))
    flaunted = off_hand(b, 0.62, -0.34, 0.5, None, (0.9, 0.2, -0.4))
    k = Keys(lag={'head': 2, 'cape': 3})
    for start in (0, n):
        k.key(start, **b.planted(), **p.planted(), **hoarded, hips_at=V(0, 0, -0.07 * leg), hips=V(2, 0, 0),
              spine=V(11, 0, b.yaw(-6)), head=V(12, 0, b.yaw(-8)), cape=V(0, 0, 0))
    k.key(16, head=V(2, 7, b.yaw(30)), spine=V(9, 0, b.yaw(4)), hips_at=V(b.side * 0.03 * leg, 0, -0.07 * leg))
    k.key(28, **hoarded, **p.planted(), head=V(4, 5, b.yaw(28)), spine=V(9, 0, b.yaw(5)))
    k.key(44, 'out', **flaunted, **staff(b, p, 0.36, -0.08, 0.34, -4, 0, 17), hips_at=V(0, 0.01 * leg, 0),
          hips=V(-1, 0, b.yaw(10)), spine=V(-9, 0, b.yaw(12)), head=V(-14, 0, b.yaw(6)), cape=V(12, 0, b.yaw(8)))
    k.key(74, **off_hand(b, 0.66, -0.28, 0.58, None), **staff(b, p, 0.38, -0.06, 0.38, -4, 0, 18),
          hips=V(-1, 0, b.yaw(-10)), spine=V(-10, 0, b.yaw(-12)), head=V(-15, 0, b.yaw(-12)), cape=V(6, 0, b.yaw(-10)))
    k.key(98, 'in', **p.planted(), hips_at=V(0, -0.01 * leg, -0.09 * leg), spine=V(12, 0, b.yaw(-8)))

    def pose(f):
        ch = k(f if f < n else 0)
        breath = bob(f, n, 2)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * breath)
        ch['spine'] = ch['spine'] + V(-1.5 * breath, 0, 0)
        return ch

    return Clip(n, pose, loop=True)


SHAKEN = 58


def new_ring_lord_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    clutched = off_hand(b, -0.05, -0.6, -0.1, None, (0.8, 0.1, -0.6))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(6, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, b.yaw(-10)), head=V(2, 0, 0), **clutched,
          **staff(b, p, 0.0, -0.1, 0.2, 4))
    for i, f in enumerate(range(11, 32, 4)):
        turn = math.tau * i / 4
        k.key(f, **staff(b, p, 0.22 + 0.14 * math.cos(turn), -0.12 + 0.14 * math.sin(turn), 1.12, 14 * math.sin(turn), 0,
                         6 + 14 * math.cos(turn)),
              hips_at=V(0, 0, 0.015 * leg), hips=V(0, 0, b.yaw(10 * math.cos(turn))),
              spine=V(-8, 0, b.yaw(12 * math.cos(turn))), head=V(-18, 0, b.yaw(6 * math.sin(turn))),
              cape=V(9, 0, b.yaw(-10 * math.cos(turn))))
    k.key(38, 'in', hips_at=V(0, -0.03 * leg, -0.14 * leg), hips=V(4, 0, 0), spine=V(16, 0, b.yaw(-8)),
          head=V(-10, 0, 0), **p.planted(), **clutched, cape=V(16, 0, 0))
    k.key(44, 'out', hips_at=V(0, -0.02 * leg, -0.1 * leg), spine=V(12, 0, b.yaw(-6)))
    crowned = into_book(rig, Clip(n, k), 44, seconds=0.5, hold=0.75, ease='out')

    def pose(f):
        ch = crowned.pose(f)
        if f > SHAKEN:
            fade = math.exp(-(f - SHAKEN) / 16)
            laugh = fade * math.sin(math.tau * (f - SHAKEN) / 6) * min(1.0, (f - SHAKEN) / 4)
            ch['head'] = V(*ch['head']) + V(5 * laugh, 0, 0)
            ch['spine'] = V(*ch['spine']) + V(2.5 * laugh, 0, 0)
        return ch

    return crowned.with_pose(pose)


WIND = {'moment': ((23, 56, {'cape': (10, 0, 0), 'cape_low': (14, 0, 0)}),),
        'idle': ((34, 64, {'cape_low': (10, 0, 0)}),),
        'victory': ((32, 54, {'cape': (10, 0, 0), 'cape_low': (12, 0, 0)}),)}


CLIPS = billowing({
    **book_wizard({'idle': shimmering_idle, 'victory': new_ring_lord_victory}),
    'moment': robed(hanging({'moment': ('pose', {})}))['moment'],
}, WIND)

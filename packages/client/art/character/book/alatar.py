
from clips import Body, Keys, Pole, frames_for, hanging, into_book, robed
from rig import Clip, V

from character.book.gandalf import billowing, book_wizard, upright
from character.common import bob
from character.gandalf import off_hand, staff


def dark_road_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    shielded = off_hand(b, -0.05, -0.66, -0.18, None, (0.8, 0.1, -0.6))
    k = Keys(lag={'head': 1, 'cape': 3})
    for start in (0, n):
        k.key(start, **b.planted(), **p.planted(), **shielded, hips_at=V(0, 0, -0.09 * leg), hips=V(3, 0, 0),
              spine=V(12, 0, 0), head=V(-2, 0, b.yaw(6)), cape=V(0, 0, 0))
    k.key(24, 'out', **off_hand(b, -0.22, -0.84, 0.4, None, (0.8, 0.0, -0.6)), hips=V(2, 0, b.yaw(8)),
          spine=V(8, 0, b.yaw(18)), head=V(-8, 0, b.yaw(26)), hips_at=V(b.side * 0.04 * leg, -0.02 * leg, -0.07 * leg),
          cape=V(6, 0, b.yaw(8)))
    k.key(36, **off_hand(b, -0.2, -0.86, 0.44, None), **p.planted(), spine=V(9, 0, b.yaw(20)), head=V(-9, 0, b.yaw(32)))
    k.key(60, **off_hand(b, 0.62, -0.5, 0.48, None, (0.9, 0.1, -0.5)), **staff(b, p, 0.14, -0.14, 0.18, -5, 0, 9),
          hips=V(1, 0, b.yaw(-10)), spine=V(2, 0, b.yaw(-20)), head=V(-8, 0, b.yaw(-28)),
          hips_at=V(-b.side * 0.04 * leg, 0, -0.03 * leg), cape=V(8, 0, b.yaw(-8)))
    k.key(80, **off_hand(b, 0.66, -0.46, 0.54, None), **staff(b, p, 0.14, -0.14, 0.2, -5, 0, 9),
          spine=V(0, 0, b.yaw(-22)), head=V(-12, 0, b.yaw(-36)))
    k.key(97, 'in', **p.planted(), hips_at=V(0, 0, -0.11 * leg), spine=V(13, 0, b.yaw(-4)), cape=V(4, 0, 0))

    def pose(f):
        ch = k(f if f < n else 0)
        breath = bob(f, n, 2)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * breath)
        ch['spine'] = ch['spine'] + V(-1.5 * breath, 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def east_wakes_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(9, hips_at=V(0, 0, -0.13 * leg), spine=V(16, 0, b.yaw(10)), head=V(8, 0, b.yaw(6)),
          **staff(b, p, -0.05, -0.08, 0.1, 4), **off_hand(b, -0.2, -0.62, -0.3, None, (0.8, 0.1, -0.6)))
    k.key(18, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-12, 0, 0), head=V(-22, 0, 0), cape=V(12, 0, 0),
          **staff(b, p, 0.42, -0.08, 1.12, -4, 0, 14), **off_hand(b, 0.6, -0.2, 0.86, None, (0.8, 0.3, -0.4)))
    k.key(27, hips=V(0, 0, b.yaw(12)), spine=V(-11, 0, b.yaw(14)), head=V(-22, 0, b.yaw(6)),
          **staff(b, p, 0.44, 0.0, 1.14, -5, 0, 16), **off_hand(b, 0.5, -0.4, 0.9, None))
    k.key(36, hips=V(0, 0, b.yaw(-12)), spine=V(-11, 0, b.yaw(-14)), head=V(-22, 0, b.yaw(-6)),
          **staff(b, p, 0.4, -0.16, 1.16, -3, 0, 12), **off_hand(b, 0.68, -0.1, 0.84, None))
    k.key(44, 'in', hips_at=V(0, -0.03 * leg, -0.13 * leg), hips=V(3, 0, 0), spine=V(14, 0, 0), head=V(-6, 0, 0),
          **p.planted(), **off_hand(b, 0.12, -0.7, -0.25, None, (0.8, 0.1, -0.6)), cape=V(14, 0, 0))
    return into_book(rig, Clip(n, k), 48, seconds=0.5, hold=0.7, ease='out')


WIND = {'moment': ((23, 56, {'cape': (12, 0, 0), 'cape_low': (12, 0, 0)}),),
        'victory': ((12, 30, {'cape': (8, 0, 0), 'cape_low': (8, 0, 0)}),
                    (38, 60, {'cape': (10, 0, 0), 'cape_low': (10, 0, 0)}))}
WAVES = {'cape': (5, 0.0), 'cape_low': (9, 0.2)}


def burning(clips):
    return upright(upright(clips, 'flame', flicker=9.0), 'staff_flame', flicker=9.0)


CLIPS = burning(billowing({
    **book_wizard({'idle': dark_road_idle, 'victory': east_wakes_victory}),
    'moment': robed(hanging({'moment': ('pose', {})}))['moment'],
}, WIND, WAVES))

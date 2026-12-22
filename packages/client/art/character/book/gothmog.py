import math

from clips import Body, Keys, Pole, fit, frames_for, into_book
from rig import Clip, V

from character.book.balin import Cloth, Tail, hung
from character.common import axe_up, bob, feet
from character.frodo import blade, looped

BANNER_TURN = 20
BAR = V(math.cos(math.radians(BANNER_TURN)), math.sin(math.radians(BANNER_TURN)), 0)
CLOTHS = [
    Cloth('cape', low=-6, high=46, heave=0.6, stream=0.5, clear=0.003),
    Cloth('flag', BAR, low=-24, high=2, heave=0.8, breeze=-0.9, stream=-0.16),
    Cloth('streamer_l', BAR, low=-12, high=8, breeze=1.3, stream=0.7),
    Cloth('streamer_r', BAR, low=-24, high=16, breeze=1.3, stream=0.7),
]
TAILS = [
    Tail('flag_hem', 'flag', BAR, trail=1.0, flutter=9, cycle=0.7, low=-11, high=4),
    Tail('streamer_l_end', 'streamer_l', BAR, trail=0.9, flutter=9, cycle=0.55, low=-12, high=10),
    Tail('streamer_r_end', 'streamer_r', BAR, trail=0.9, flutter=14, cycle=0.55, phase=0.3, low=-24, high=16),
]
TOWARD, AWAY = V(-0.45, -0.9, 0), V(-0.55, 0.8, 0)


def whirled(b, turn, wide=34.0, height=0.62):
    a = math.tau * turn
    lean = math.sin(math.radians(wide))
    aim = b.out(lean * math.cos(a) + 0.18, lean * math.sin(a), math.cos(math.radians(wide)))
    face = b.out(-math.sin(a), math.cos(a), 0)
    return b.arm(b.hand, b.near(0.5 + 0.08 * math.cos(a), -0.12 + 0.12 * math.sin(a), height), b.rig.aim(b.hand, aim, face),
                 (0.9, 0.2, -0.3))


def horde_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.02, -0.02, 0), V(-0.03, 0.03, 0))
    thrust = blade(b, 66, b.near(0.35, -0.85, 0.22), (0.8, 0.3, -0.4), yaw=-8)
    k = Keys()
    lead = 10
    k.key(0, **whirled(b, -0.12), **p.planted(), hips_at=V(-0.04 * leg, 0, -0.08 * leg), hips=V(2, 3, 0),
          spine=V(4, -4, b.yaw(8)), head=V(-10, 4, b.yaw(-6)))
    for i in range(9):
        f = lead + 4 * i
        turn = i / 4
        k.key(f, 'linear', **whirled(b, turn))
    for f, side in ((14, 1), (24, -1), (34, 1), (44, -1)):
        k.key(f, **p.leaning(p.butt + V(0, 0, 0.03), 7 if side > 0 else 4, TOWARD if side > 0 else AWAY), spine=V(-4, 4 * side, b.yaw(6)),
              head=V(-16, 5 * side, b.yaw(-4)), hips_at=V(0.05 * leg * side, 0, -0.05 * leg), hips=V(0, -3 * side, 0))
    k.key(51, **p.planted(), **blade(b, -20, b.near(0.5, -0.05, 0.55), (0.9, 0.2, -0.3)), hips_at=V(0, 0.05 * leg, -0.06 * leg),
          spine=V(-8, 0, b.yaw(14)), head=V(2, 0, b.yaw(-10)), hips=V(0, 0, b.yaw(4)))
    k.key(57, 'in', **thrust, hips_at=V(0, -0.1 * leg, -0.2 * leg), hips=V(5, 0, b.yaw(-4)), spine=V(16, 0, b.yaw(-14)),
          head=V(-26, 0, b.yaw(10)))
    for i, f in enumerate(range(60, 78, 3)):
        s = 1 if i % 2 else -1
        k.key(f, **thrust, spine=V(14 + s, 1.5 * s, b.yaw(-13)), head=V(-26 + 2 * s, 4 * s, b.yaw(10)))
    k.key(90, **blade(b, 8, b.near(0.5, -0.25, 0.4), (0.9, 0.2, -0.3)), hips_at=V(0, 0, -0.1 * leg), hips=V(2, 0, 0),
          spine=V(6, 0, 0), head=V(-8, 0, b.yaw(20)))
    k.key(n, **whirled(b, -0.12), **p.planted(), hips_at=V(-0.04 * leg, 0, -0.08 * leg), hips=V(2, 3, 0),
          spine=V(4, -4, b.yaw(8)), head=V(-10, 4, b.yaw(-6)))

    def pose(f):
        ch = looped(k, f, n, {'head': 1})
        ch.update(wide)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * bob(f, n, 4))
        return ch

    return Clip(n, pose, loop=True)


def standard_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **{**b.still(), **p.planted()})
    k.key(6, 'out', **blade(b, -40, b.near(0.45, 0.0, 0.68), (0.9, 0.2, -0.3)), hips_at=V(0, 0.03 * leg, -0.05 * leg),
          spine=V(-8, 0, b.yaw(16)), head=V(0, 0, b.yaw(-12)))
    k.key(9, 'in', **blade(b, 40, b.near(0.44, -0.5, 0.42), (0.8, 0.4, -0.3), yaw=-10), spine=V(4, 0, 0))
    k.key(10, **blade(b, 78, b.near(0.38, -0.44, 0.12), (0.7, 0.4, -0.4), yaw=-10))
    k.key(11, 'in', **blade(b, 112, b.near(0.34, -0.64, -0.2), (0.6, 0.5, -0.5), yaw=-8), hips_at=V(0, -0.06 * leg, -0.22 * leg),
          hips=V(6, 0, b.yaw(-4)), spine=V(20, 0, b.yaw(-10)), head=V(-18, 0, b.yaw(8)))
    k.key(17, **p.planted(), **blade(b, 108, b.near(0.34, -0.62, -0.18), (0.6, 0.5, -0.5), yaw=-8), spine=V(18, 0, b.yaw(-9)))
    k.key(21, **blade(b, 50, b.near(0.4, -0.42, 0.0), (0.8, 0.4, -0.4)))
    k.key(26, 'out', **p.leaning(p.butt + V(-0.02, 0, 0.26), 3, AWAY), **axe_up(b, 0.4, -6, out=0.55), hips_at=V(0, 0, 0),
          hips=V(0, 0, 0), spine=V(-8, 0, b.yaw(-6)), head=V(-22, 0, b.yaw(-10)))
    for i, f in enumerate((33, 40, 47)):
        s = 1 if i % 2 == 0 else -1
        k.key(f, **p.leaning(p.butt + V(-0.02, 0, 0.27), 11 if s > 0 else 6, TOWARD if s > 0 else AWAY), spine=V(-8, 5 * s, b.yaw(-6)),
              head=V(-26, 5 * s, b.yaw(-8)), hips_at=V(-0.04 * leg * s, 0, -0.01 * leg), hips=V(0, 3 * s, 0),
              **axe_up(b, 0.5 + 0.08 * s, -8, out=0.52))
    k.key(53, 'in', **p.planted(), hips_at=V(0, -0.02 * leg, -0.2 * leg), hips=V(4, 0, 0), spine=V(14, 0, 0), head=V(-4, 0, 0),
          **axe_up(b, 0.3, 10, out=0.55))
    roar = into_book(rig, Clip(n, k), 55, seconds=0.4, hold=0.6, ease='out')

    def pose(f):
        ch = roar.pose(f)
        if f > 66:
            u, shake = min(1.0, (f - 66) / 5), math.sin(math.tau * f / 5)
            ch['head'] = V(*ch['head']) + V(2 * shake * u, 3 * shake * u, 0)
            ch['spine'] = V(*ch['spine']) + V(1.2 * shake * u, 0, 0)
        return ch

    return roar.with_pose(pose)


def warlord(rig):
    b = Body(rig)
    p = Pole(rig, 'l')
    leg = b.leg
    return {**axe_up(b, 0.86, -8, out=0.42), **p.planted(), **feet(b, V(0.0, -0.03, 0), V(-0.03, 0.02, 0)),
            'hips_at': V(-0.02 * leg, 0, -0.07 * leg), 'hips': V(2, 0, b.yaw(6)), 'spine': V(-6, 0, b.yaw(12)),
            'head': V(-22, 0, b.yaw(-14))}


CLIPS = hung(fit({'idle': horde_idle, 'victory': standard_victory, 'moment': 'pose',
                  'death': ('knees', {'hand': 'l', 'slump': 0.75, 'back': 0.18})},
                 pole='l', free=('idle', 'victory', 'moment'), between=True), CLOTHS, TAILS)

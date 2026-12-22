import math

from clips import (
    Body,
    Keys,
    Steed,
    arc,
    frames_for,
    haunches,
    hoof,
    into_book,
    mount_grounded,
    seated,
    together,
    wave,
)
from rig import Clip, V

from character.common import bob
from character.eomer import rein, restless
from character.khamul import kept


def lance(b, theta, at, yaw=0.0, elbow=(0.7, 0.4, -0.3)):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


STALK = (('fore_r', 0.12, 0.2, 0.42), ('hind_l', 0.24, 0.16, 0.16), ('fore_l', 0.5, 0.2, 0.42),
         ('hind_r', 0.62, 0.16, 0.16))


def easterling_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 1})
    upright = lance(b, 6, (0.4, -0.3, 0.1), 0)
    for f in (0, n):
        k.key(f, **upright, spine=V(2, 0, 0), head=V(-4, 0, b.yaw(8)))
    k.key(16, **upright, spine=V(0, 0, b.yaw(6)), head=V(-6, 0, b.yaw(18)))
    k.key(32, 'out', **lance(b, 72, (0.42, 0.05, -0.05), 14), spine=V(14, 0, b.yaw(8)), head=V(-4, 0, b.yaw(10)))
    k.key(50, **lance(b, 74, (0.4, 0.0, -0.03), -12), spine=V(16, 0, b.yaw(-10)), head=V(-4, 0, b.yaw(-20)))
    k.key(66, **lance(b, 70, (0.42, 0.04, -0.05), 16), spine=V(16, 0, b.yaw(10)), head=V(-4, 0, b.yaw(22)))
    k.key(86, 'smooth', **lance(b, 20, (0.4, -0.3, 0.15), 4), spine=V(6, 0, b.yaw(2)), head=V(-4, 0, b.yaw(6)))

    def pose(f):
        ch = restless(rig, m, f, n, STALK, (), sidle=1.0, tail=0.6)
        ch.update(k(f if f < n else 0))
        swing = math.sin(math.tau * f / n)
        ch['mount_neck'] = ch['mount_neck'] + V(12, 0, 9 * swing)
        ch['mount_head'] = ch['mount_head'] + V(8, 0, 8 * swing)
        ch['mount_body_at'] = ch['mount_body_at'] + V(0, 0.02, 0)
        ch['hips'] = V(3, 0, 0)
        ch['cape'] = V(4 + 6 * bob(f, n, 2), 2 * wave(f, n, 2, 0.2), 0)
        ch.update(rein(b, 0.0, -0.12, 0.05 + 0.03 * wave(f, n, 2)))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def skewer_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(8, **planted, **m.body(-4, 0, 0, at=V(0, 0.03, -0.04 * h), about=hind), mount_neck=V(-6, 0, 0),
          **lance(b, 70, (0.45, 0.35, 0.0), 6, (0.8, 0.5, 0.1)), spine=V(2, 0, b.yaw(22)), head=V(-2, 0, b.yaw(-16)),
          cape=V(-2, 0, 0), **rein(b, 0.0, 0.0, 0.05))
    lunging = together(*(m.planted(leg, (-0.2 + 0.08 * i) * m.reach[leg], -6) for i, leg in enumerate(m.fore)),
                       *(m.planted(leg) for leg in m.hind))
    k.key(14, 'in', **lunging, **m.body(4, 0, 0, at=V(0, -0.02, -0.05 * h)), mount_neck=V(10, 0, 0),
          mount_head=V(-4, 0, 0), mount_tail=V(14, 0, 0), **lance(b, 98, (0.36, -0.5, -0.12), 2),
          spine=V(26, 0, b.yaw(-14)), hips=V(4, 0, 0), head=V(-14, 0, b.yaw(10)), cape=V(20, 0, 0),
          **rein(b, 0.0, -0.1, 0.0))
    k.key(20, 'out', **lance(b, 104, (0.36, -0.48, -0.16), 2), spine=V(24, 0, b.yaw(-12)))
    hoisted = together(*(hoof(m, leg, -0.1 + 0.06 * i, 0.45 + 0.08 * i, 92) for i, leg in enumerate(m.fore)),
                       *(m.planted(leg) for leg in m.hind))
    k.key(34, 'out', **hoisted, **m.body(-18, 0, 0, at=V(0, 0.02, 0), about=hind), mount_neck=V(-14, 0, 0),
          mount_head=V(-8, 0, 0), mount_tail=V(8, 0, 0), **lance(b, 18, (0.3, -0.3, 0.75), 4, (0.9, 0.2, -0.3)),
          spine=V(6, 0, 0), hips=V(0, 0, 0), head=V(-30, 0, 0), cape=V(18, 0, 0), **rein(b, 0.0, -0.08, 0.1))
    for i, f in enumerate(range(37, 50, 3)):
        s = 1 if i % 2 else -1
        k.key(f, **lance(b, 18 + 4 * s, (0.3, -0.3, 0.75 + 0.03 * s), 4 + 3 * s, (0.9, 0.2, -0.3)),
              spine=V(6, 2 * s, 2 * s), head=V(-30, -3 * s, 5 * s), mount_head=V(-8 - 4 * s, 0, 5 * s))
    k.key(50, **m.body(-15, 0, 0, at=V(0, 0.02, 0), about=hind))
    k.key(57, 'in', **planted, **m.body(4, 0, 0, at=V(0, 0, -0.05 * h)), mount_neck=V(12, 0, 0), mount_head=V(6, 0, 0),
          **lance(b, 50, (0.6, -0.42, 0.12), 6), spine=V(14, 0, 0), head=V(-4, 0, 0), cape=V(2, 0, 0), **rein(b))
    return into_book(rig, Clip(n, mount_grounded(rig, m, k)), 59, seconds=0.5, hold=0.5, ease='out')


CLIPS = kept({
    'idle': easterling_idle,
    'victory': skewer_victory,
    'attack': ('spear', {'long_step': True}),
    'stun': ('reel', {'low': 1.0, 'droop': 0.8}),
    'moment': ('pose', {}),
})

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
    made,
    mount_grounded,
    seated,
    together,
    tweened,
    wave,
)
from rig import Clip, V

from character.book.eomer import struck
from character.common import bob
from character.eomer import rein, restless, up
from character.sharku import jaw


def blade(b, theta, at, yaw=0.0, elbow=(0.9, 0.3, -0.4)):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


def raider_idle(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 1})
    levelled = blade(b, 58, (0.38, -0.25, 0.15), 8)
    for f in (0, n):
        k.key(f, **levelled, spine=V(6, 0, b.yaw(-6)), head=V(-8, 0, b.yaw(4)))
    k.key(20, **blade(b, 62, (0.36, -0.28, 0.17), -16), spine=V(8, 0, b.yaw(-16)), head=V(-8, 0, b.yaw(-20)))
    k.key(40, **blade(b, 60, (0.42, -0.25, 0.13), 26), spine=V(8, 0, b.yaw(6)), head=V(-8, 0, b.yaw(24)))
    k.key(52, 'out', **blade(b, -10, (0.35, -0.05, 0.85), 0), spine=V(-8, 0, 0), head=V(-20, 0, 0))
    k.key(58, 'in', **blade(b, 24, (0.35, -0.2, 0.7), 0), spine=V(-2, 0, 0), head=V(-14, 0, 0))
    k.key(64, 'out', **blade(b, -10, (0.35, -0.05, 0.87), 0), spine=V(-8, 0, 0), head=V(-20, 0, 0))

    def pose(f):
        ch = restless(rig, m, f, n, (('fore_r', 0.06, 0.16, 0.3), ('fore_r', 0.24, 0.14, 0.3)), (), sidle=0.6, low=1.4)
        ch.update(k(f if f < n else 0))
        howl = max(0.0, 1 - abs(f - 60) / 16)
        howl = howl * howl * (3 - 2 * howl)
        snarl = 0.5 + 0.5 * math.sin(math.tau * 9 * f / n)
        ch['mount_neck'] = ch['mount_neck'] + V(8 - 34 * howl, 0, 6 * wave(f, n, 1))
        ch['mount_head'] = ch['mount_head'] + V(-8 - 24 * howl, 4 * (snarl - 0.5) * (1 - howl), 5 * wave(f, n, 1, 0.1))
        ch.update(jaw(rig, 2 + 5 * snarl * (1 - howl) + 9 * howl))
        ch['mount_body_at'] = ch['mount_body_at'] + V(0, 0.06 * min(1.0, 2.5 * howl), 0)
        ch['hips'] = V(0, 0, 0)
        ch.update(rein(b, 0.0, -0.02 - 0.04 * bob(f, n, 3), 0.05))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def worrying_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(7, **planted, **m.body(-7, 0, 0, at=V(0, 0.04 * h, -0.04 * h), about=hind), mount_neck=V(-16, 0, 0),
          mount_head=V(-14, 0, 0), **jaw(rig, 14), spine=V(6, 0, b.yaw(8)), head=V(0, 0, 0),
          **blade(b, -30, (0.4, 0.1, 0.7), 10), **rein(b, 0.0, 0.0, 0.04))
    k.key(12, 'in', **m.body(5, 0, 0, at=V(0, 0.05, -0.12 * h)), mount_neck=V(22, 0, 0), mount_head=V(12, 0, 0),
          **jaw(rig, -26), spine=V(-4, 0, 0), head=V(4, 0, 0), **blade(b, 20, (0.45, -0.1, 0.5), 6))
    for i, f in enumerate(range(15, 34, 3)):
        s = 1 if i % 2 else -1
        k.key(f, mount_neck=V(20, 3 * s, 16 * s), mount_head=V(10, 16 * s, 14 * s), **m.body(4, 2 * s, 2 * s, at=V(0, 0.05, -0.11 * h)),
              spine=V(-4, 4 * s, -5 * s), head=V(2, 0, 4 * s), **blade(b, 14 - 5 * s, (0.48, -0.1, 0.52 + 0.03 * s), 6))
    raised = together(*(hoof(m, leg, -0.12 + 0.06 * i, 0.36 + 0.06 * i, 60) for i, leg in enumerate(m.fore)),
                      *(m.planted(leg) for leg in m.hind))
    k.key(44, 'out', **raised, **m.body(-16, 0, 0, at=V(0, 0.02, 0), about=hind), mount_neck=V(-20, 0, 0),
          mount_head=V(-24, 0, 0), **jaw(rig, 14), mount_tail=V(-8, 0, 0), spine=V(10, 0, 0), head=V(-24, 0, 0),
          **up(b, -8, 0.94, out=0.25), **rein(b, 0.0, -0.06, 0.1))
    for i, f in enumerate(range(47, 57, 3)):
        s = 1 if i % 2 else -1
        k.key(f, head=V(-24 + 5 * s, 3 * s, 0), spine=V(10, 2 * s, 0), mount_head=V(-24, 5 * s, 4 * s),
              **up(b, -8 + 4 * s, 0.94, out=0.25))
    k.key(56, **m.body(-14, 0, 0, at=V(0, 0.02, 0), about=hind))
    k.key(63, 'in', **planted, **m.body(5, 0, 0, at=V(0, 0, -0.1 * h)), mount_neck=V(10, 0, 0), mount_head=V(0, 0, 0),
          **jaw(rig, 0), spine=V(10, 0, 0), head=V(-6, 0, 0), **blade(b, 30, (0.4, -0.2, 0.4), 4), **rein(b))
    return into_book(rig, Clip(n, mount_grounded(rig, m, k)), 65, seconds=0.35, hold=0.4, ease='out')


def white_hand_moment(rig, hand='r'):
    b = Body(rig, hand)
    m = Steed(rig)
    crouched = dict(seated(b, m), **m.body(-6, 0, 0, at=V(0, 0.04 * m.height, -0.14 * m.height), about=haunches(m)),
                    **blade(b, 80, (0.4, -0.4, 0.0), 10), **jaw(rig, -16))
    crouched.update(spine=V(16, 0, b.yaw(12)), head=V(4, 0, 0), mount_neck=V(18, 0, 0), mount_head=V(10, 0, 0))
    howling = dict(rig.book)
    howling.update(**m.body(-10, 0, 0, at=V(0, 0.05 * m.height, -0.12 * m.height), about=haunches(m)),
                   **up(b, -8, 0.94, out=0.3), **jaw(rig, 14))
    howling.update(spine=V(-4, 0, 0), head=V(-22, 0, 0), mount_neck=V(-42, 0, 0), mount_head=V(-32, 0, 0))
    return struck(rig, crouched, howling, height=1.0)


TOPPLED = V(-55, 0, 10)


def standard_death(rig):
    fallen = made(rig, 'death', 'fall')
    k = Keys().key(0, pole=V(0, 0, 0)).key(5, pole=V(8, 0, 0)).key(fallen.frames, 'in', pole=TOPPLED)

    def pose(f):
        return {**fallen.pose(f), **k(f)}

    return fallen.with_pose(pose)


CLIPS = tweened({
    'idle': raider_idle,
    'victory': worrying_victory,
    'moment': white_hand_moment,
    'death': standard_death,
})

import math

from clips import (
    EASES,
    SETTLE,
    STRUCK,
    Body,
    Keys,
    Steed,
    blended,
    frames_for,
    haunches,
    hoof,
    into_book,
    level,
    made,
    mount_grounded,
    seated,
    together,
    tweened,
    wave,
)
from mathutils import Quaternion
from rig import Clip, V, turn_of

from character.common import bob
from character.eomer import rein, restless

BEAT = (24, 57)


def struck(rig, coiled, flourish, seconds=2.4, height=0.75):
    n = frames_for(seconds)
    leaving = n - SETTLE
    ready = rig.clips['idle'].pose(0)
    start, end = BEAT

    def pose(f):
        if f <= STRUCK:
            return blended(rig, coiled, rig.book, EASES['out'](f / STRUCK))
        if start < f < end:
            return blended(rig, rig.book, flourish, height * math.sin(math.pi * (f - start) / (end - start)) ** 2)
        return blended(rig, rig.book, ready, EASES['smooth'](max(0, f - leaving) / SETTLE))

    return Clip(n, level(rig, pose))


def banner(b, x=0.0, y=0.0, z=0.0, pitch=0.0, tilt=0.0, yaw=0.0):
    return b.arm(b.hand, b.wrist(b.hand, x, y, z), turn_of((pitch, b.yaw(tilt), b.yaw(yaw))), (0.9, 0.2, -0.3))


PRANCE = (('fore_r', 0.3, 0.14, 0.45), ('fore_l', 0.46, 0.14, 0.45), ('fore_r', 0.62, 0.14, 0.45),
          ('hind_l', 0.88, 0.1, 0.1))


def rallying_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 2, 'cape': 3})
    low = banner(b, 0.05, 0.0, -0.12, pitch=-15)
    for f in (0, n):
        k.key(f, **low, spine=V(-4, 0, b.yaw(8)), head=V(-6, 0, b.yaw(16)), cape=V(2, 0, 0))
    k.key(24, **low, spine=V(-4, 0, b.yaw(-8)), head=V(-6, 0, b.yaw(-24)))
    k.key(34, 'out', **banner(b, -0.1, 0.08, 0.6, pitch=-12, tilt=8), spine=V(-10, 0, 0), head=V(-18, 0, 0),
          cape=V(10, 0, 0))
    for f, side in ((44, -1), (54, 1), (64, -1)):
        k.key(f, **banner(b, -0.16, 0.05, 0.62, pitch=-10, tilt=16 * side), spine=V(-9, 0, b.yaw(-7 * side)),
              head=V(-18, 0, b.yaw(6 * side)))
    k.key(80, 'in', **banner(b, 0.05, 0.0, -0.18, pitch=-15), spine=V(0, 0, b.yaw(6)), head=V(-4, 0, b.yaw(8)),
          cape=V(6, 0, 0))

    def pose(f):
        ch = restless(rig, m, f, n, PRANCE, ((0.76, 0.18),), sidle=0.5, arch=0.9)
        ch.update(k(f if f < n else 0))
        ch['hips'] = V(0, 0, 0)
        ch.update(rein(b, 0.0, -0.04, 0.07 + 0.03 * bob(f, n, 4)))
        ch['spine'] = ch['spine'] + V(1.5 * wave(f, n, 2), 0, 0)
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def defiance_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(7, **planted, **m.body(2, 0, 0, at=V(0, 0.01, -0.05 * h)), **banner(b, 0.1, 0.05, 0.1, 5, -22, 10),
          spine=V(4, 0, b.yaw(18)), head=V(-4, 0, b.yaw(10)), mount_neck=V(8, 0, -4), **rein(b))
    k.key(16, 'smooth', **hoof(m, 'fore_l', -0.12, 0.4, 85), **banner(b, -0.22, -0.1, 0.6, 0, 24, -8),
          **m.body(-4, 0, 0, at=V(0, 0.01, 0)), spine=V(-4, 0, b.yaw(-20)), head=V(-10, 0, b.yaw(-10)),
          cape=V(12, 0, 0), mount_neck=V(-6, 0, 6))
    k.key(25, 'smooth', **m.planted('fore_l'), **hoof(m, 'fore_r', -0.12, 0.4, 85),
          **banner(b, 0.0, 0.0, 0.5, 0, -22, 10), spine=V(-2, 0, b.yaw(18)), head=V(-10, 0, b.yaw(10)),
          cape=V(4, 0, 0), mount_neck=V(-4, 0, -6))
    raised = together(*(hoof(m, leg, -0.1 + 0.06 * i, 0.42 + 0.06 * i, 90) for i, leg in enumerate(m.fore)),
                      *(m.planted(leg) for leg in m.hind))
    k.key(37, 'out', **raised, **m.body(-15, 0, 0, at=V(0, 0.02, 0), about=hind), mount_neck=V(-10, 0, 0),
          mount_head=V(-6, 0, 0), mount_tail=V(10, 0, 0), **banner(b, -0.15, 0.0, 0.65, 0, 4), spine=V(6, 0, 0),
          head=V(-20, 0, 0), cape=V(16, 0, 0), **rein(b, 0.0, -0.04, 0.12))
    for f, s in ((41, 1), (45, -1), (49, 1)):
        k.key(f, spine=V(5 + 3 * s, 2 * s, 0), head=V(-22 + 6 * s, 0, 0),
              **banner(b, -0.15, 0.0, 0.62 + 0.05 * s, 2 * s, 4 + 5 * s))
    k.key(50, **m.body(-13, 0, 0, at=V(0, 0.02, 0), about=hind))
    k.key(56, 'in', **planted, **m.body(4, 0, 0, at=V(0, 0, -0.05 * h)), mount_neck=V(8, 0, 0), mount_head=V(4, 0, 0),
          **banner(b, 0.05, 0.0, -0.25, -8), spine=V(10, 0, 0), head=V(-4, 0, 0), cape=V(4, 0, 0), **rein(b))
    return into_book(rig, Clip(n, mount_grounded(rig, m, k)), 58, seconds=0.45, hold=0.55, ease='out')


def banner_moment(rig, hand='r'):
    b = Body(rig, hand)
    m = Steed(rig)
    lowered = dict(seated(b, m), **banner(b, 0.05, 0.0, -0.25, 12), spine=V(16, 0, b.yaw(10)), head=V(8, 0, 0))
    lowered.update(mount_neck=V(12, 0, 0), mount_head=V(6, 0, 0))
    lifted = dict(rig.book)
    lifted.update(**together(*(hoof(m, leg, -0.1, 0.42 + 0.06 * i, 88) for i, leg in enumerate(m.fore))),
                  **m.body(-13, 0, 0, at=V(0, 0.02, 0), about=haunches(m)), **banner(b, -0.12, 0.0, 0.7, -4, 6))
    lifted.update(spine=V(2, 0, 0), head=V(-24, 0, 0), mount_neck=V(-10, 0, 0), cape=V(16, 0, 0))
    return struck(rig, lowered, lifted)


def gathered(clip, spec, fold, upright=0.0):
    def wrapped(rig):
        made_clip = made(rig, clip, spec)

        def pose(f):
            ch = made_clip.pose(f)
            aim = Quaternion(ch['hand_r_aim'])
            lowered = math.degrees(aim.rotation_difference(rig.rest['hand_r_aim']).angle)
            ch['flag_1'] = V(0, 0, fold * EASES['smooth'](max(0.0, min(1.0, (lowered - 30) / 45))))
            ch['hand_r_aim'] = aim.slerp(rig.rest['hand_r_aim'], upright)
            return ch

        return made_clip.with_pose(pose)

    return wrapped


CLIPS = tweened({
    'idle': rallying_idle,
    'victory': defiance_victory,
    'moment': banner_moment,
    'cast': gathered('cast', 'spear', -92),
    'stun': gathered('stun', 'reel', -25, upright=0.7),
})

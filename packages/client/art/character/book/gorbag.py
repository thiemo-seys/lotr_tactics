import math

from clips import EASES, Body, Bow, Keys, degrees_of, frames_for, made
from mathutils import Quaternion
from rig import Clip, V

from character.book.lurtz import BOW, aloft, archer, before_the_face, on_string, struck, trailing
from character.book.ugluk import fist
from character.common import feet


def standard_high(b, w, lean=24):
    leg = b.leg
    return {**aloft(b, w, 0.42, 0.84, lean), **fist(b, w, 0.62, -0.25, 0.35, (0.35, -0.35, 1.0)),
            'hips_at': V(0, 0.02 * leg, 0.04 * leg), 'hips': V(-4, 0, 0), 'spine': V(-19, 4, -4), 'head': V(-16, 0, -6),
            **feet(b, V(0.05, -0.08, 0), V(-0.05, 0.05, 0))}


def rattled(pose, start, end, most=1.0, beat=5):
    def shaken(f):
        ch = pose(f)
        if start < f < end:
            swell = min(1.0, (f - start) / 4, (end - f) / 4) * most
            shake = swell * math.sin(math.tau * f / beat)
            ch['spine'] = V(*ch['spine']) + V(2.2 * shake, 1.5 * shake, 0)
            ch['head'] = V(*ch['head']) + V(-5.0 * shake, 0, 3.0 * swell * math.sin(math.tau * f / 17))
            ch['hips_at'] = V(*ch['hips_at']) + V(0, 0, 0.008 * shake)
        return ch

    return shaken


def plotting_idle(rig, seconds=3.4):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    aimed = {**on_string(b), **w.swung(0), **feet(b, V(0.02, 0, 0), V(-0.02, 0, 0)), 'hips_at': V(0, 0, -0.07 * leg),
             'hips': V(0, 0, 0), 'spine': V(2, 0, 0), 'head': V(0, 0, 0)}
    k = Keys()
    k.key(0, **aimed)
    k.key(12, 'out', **on_string(b, 0.9), **w.swung(-30, -0.04, 0.03), spine=V(9, 0, 22), hips=V(2, 0, 6),
          head=V(-8, 0, 30), hips_at=V(0.08 * leg, 0, -0.16 * leg))
    k.key(24, spine=V(8, 0, 24), head=V(-10, 0, 36))
    k.key(31, 'out', spine=V(9, 0, -24), hips=V(2, 0, -7), head=V(-8, 0, -38), hips_at=V(-0.09 * leg, 0, -0.16 * leg))
    k.key(43, **on_string(b, 0.9), spine=V(8, 0, -26), head=V(-10, 0, -44))
    wag = [fist(b, w, 0.32, -0.62, 0.05, (0.1 + 0.55 * s, -0.55, 0.9), (0.8, 0.3, -0.5)) for s in (-1, 1)]
    k.key(51, **wag[0], **w.swung(-36, -0.06, 0.05), spine=V(15, 0, -4), hips=V(4, 0, 0), head=V(-20, 0, -10),
          hips_at=V(0, -0.06 * leg, -0.2 * leg))
    for i, f in enumerate((56, 61, 66, 71)):
        k.key(f, **wag[(i + 1) % 2], spine=V(15, 3 if i % 2 else -3, -4), head=V(-20, 5 if i % 2 else -5, -10))
    k.key(78, **wag[0], spine=V(6, 0, -2), head=V(-26, 0, -4), hips_at=V(0, 0, -0.1 * leg))
    k.key(86, 'smooth', **on_string(b, 0.9), **w.swung(-12, 0.0, 0.02), spine=V(5, 0, 0), hips=V(0, 0, 0), head=V(-4, 0, 0))
    k.key(94, 'out', **on_string(b, -0.05), **w.swung(3), spine=V(-2, 0, 0), head=V(0, 0, 0))
    k.key(n, **aimed)
    return Clip(n, rattled(k, 72, 86, 1.0), loop=True)


def caper_victory(rig, seconds=3.0):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    high = V(0, -0.03, 0.42 * leg)
    k = Keys(lag={'head': 1})
    k.key(0, **{**b.still(), **on_string(b)})
    k.key(5, **feet(b), **w.swung(-14, -0.04, 0.02), **fist(b, w, 0.45, -0.3, -0.05, (0.3, -0.3, 0.9)), spine=V(12, 0, 0),
          head=V(0, 0, 0), hips_at=V(0, 0, -0.18 * leg))
    for i, f in enumerate((11, 19, 27)):
        s = 1 if i % 2 else -1
        up = feet(b, high if s > 0 else V(0, 0, 0.1 * leg), high if s < 0 else V(0, 0, 0.1 * leg))
        k.key(f, 'out', **up, **aloft(b, w, 0.5 + 0.12 * s, 0.45, 20 + 22 * s),
              **fist(b, w, 0.6, -0.2, 0.25 - 0.2 * s, (0.4, -0.3, 1.0)), spine=V(-6, 12 * s, 12 * s),
              hips=V(0, 8 * s, 6 * s), head=V(-12, -9 * s, 8 * s), hips_at=V(-0.05 * s * leg, 0, 0.1 * leg))
        k.key(f + 4, 'in', **feet(b), **aloft(b, w, 0.5, 0.3, 26), spine=V(10, 0, 0), hips=V(0, 0, 0), head=V(-8, 0, 0),
              hips_at=V(0, 0, -0.16 * leg))
    jeer = fist(b, w, 0.12, -0.72, -0.12, (-0.1, -1.0, -0.45), (0.8, 0.3, -0.5))
    k.key(38, 'out', **jeer, **w.swung(-30, -0.06, 0.04), spine=V(20, 0, 12), hips=V(5, 0, 4), head=V(-16, 0, -20),
          hips_at=V(0, -0.02 * leg, -0.2 * leg))
    k.key(54, **jeer, spine=V(20, 0, 12), head=V(-18, 0, -16), hips_at=V(0, -0.02 * leg, -0.2 * leg))
    k.key(59, **jeer, spine=V(24, 0, 4), hips=V(5, 0, 0), head=V(0, 0, 0), hips_at=V(0, 0, -0.24 * leg))
    k.key(67, 'out', **standard_high(b, w))
    k.key(n, **standard_high(b, w))
    return Clip(n, rattled(rattled(k, 38, 57, 1.5), 67, n + 4, 0.7, 6))


def standard_moment(rig):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    leg = b.leg
    gather = {**w.swung(-30, -0.05, 0.04), **fist(b, w, 0.35, -0.45, -0.1, (0.3, -0.4, 0.9)), 'hips': V(5, 0, 0),
              'spine': V(22, 0, 6), 'head': V(4, 0, 0), 'hips_at': V(0, 0, -0.22 * leg)}
    clip = struck(rig, gather, standard_high(b, w), passing=before_the_face(b, w))
    return clip.with_pose(rattled(clip.pose, 7, clip.frames - 12, 0.7, 6))


def toppling(clips, bone='pole', start=3, end=14):
    down = V(0.85, 0.12, 0.3).normalized()

    def toppled(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        _, head, tail = rig.bones[bone]
        up = (rig.joint(tail) - rig.joint(head)).normalized()

        def pose(f):
            ch = dict(made_clip.pose(f))
            chest = rig.solve(ch)['spine'].turn
            fall = EASES['in'](min(1.0, max(0.0, (f - start) / (end - start))))
            lying = chest.inverted() @ (chest @ up).rotation_difference(down) @ chest
            ch[bone] = degrees_of(Quaternion().slerp(lying, fall))
            ch['flag_1'] = V(0, 0, -165 * fall)
            return ch

        return made_clip.with_pose(pose)

    return {clip: (lambda rig, clip=clip, spec=spec: toppled(rig, clip, spec)) for clip, spec in clips.items()}


CLOTHS = {'flap_front': (-1, -2.0, 24.0), 'flap_back': (1, -2.0, 28.0)}
CLIPS = trailing(archer({'idle': plotting_idle, 'victory': caper_victory, 'moment': standard_moment}), CLOTHS)

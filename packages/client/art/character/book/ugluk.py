import math

from clips import Body, Bow, Keys, frames_for
from rig import Clip, V

from character.book.lurtz import BOW, DRAW, aloft, archer, before_the_face, on_string, struck, trailing
from character.common import feet


def fist(b, w, x, y, z, way, elbow=(0.9, 0.2, -0.4)):
    aim = w.aim.rotation_difference(b.out(*way, DRAW).normalized())
    return {**b.arm(DRAW, b.near(x, y, z, DRAW), aim, elbow), 'slack': 1.0, 'off': 1.0, 'gone': 0.0}


def wide_roar(b, w):
    leg = b.leg
    return {**aloft(b, w, 0.78, 0.3, 26), **fist(b, w, 0.7, -0.12, 0.5, (0.12, -0.25, 1.0)),
            'hips_at': V(0, 0.03 * leg, -0.1 * leg), 'hips': V(-3, 0, 0), 'spine': V(-17, 0, 6), 'head': V(-20, 0, -14),
            **feet(b, V(0.07, -0.05, 0), V(-0.07, 0.03, 0))}


def bellowing(pose, start, end, most=1.0):
    def shaken(f):
        ch = pose(f)
        if start < f < end:
            swell = min(1.0, (f - start) / 4, (end - f) / 4) * most
            shake = swell * math.sin(math.tau * f / 5)
            ch['spine'] = V(*ch['spine']) + V(-2 * swell, 1.6 * shake, 0)
            ch['head'] = V(*ch['head']) + V(-3 * swell + 2.5 * shake, 0, 5 * swell * math.sin(math.tau * f / 23))
        return ch

    return shaken


def marshal_idle(rig, seconds=3.4):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    aimed = {**on_string(b), **w.swung(0), **feet(b, V(0.02, 0, 0), V(-0.02, 0, 0)), 'hips_at': V(0, 0, -0.06 * leg),
             'hips': V(0, 0, 0), 'spine': V(0, 0, 0), 'head': V(0, 0, 0)}
    lowered = w.swung(-40, -0.02, 0.05)
    onward = fist(b, w, 0.3, -0.8, 0.28, (-0.25, -1.0, 0.25), (0.8, 0.2, -0.5))
    cocked = fist(b, w, 0.55, 0.05, 0.42, (0.1, -0.5, 1.0))
    k = Keys()
    k.key(0, **aimed)
    k.key(14, 'out', **lowered, **fist(b, w, 0.42, -0.3, 0.0, (0.2, -0.6, 0.7)), spine=V(-5, 0, -6), head=V(-6, 0, 4),
          hips_at=V(0.04 * leg, 0, -0.01 * leg))
    k.key(24, **cocked, spine=V(-9, 0, -20), head=V(-8, 0, 0), hips=V(0, 0, -4))
    k.key(30, 'in', **onward, spine=V(11, 0, 22), hips=V(2, 0, 8), head=V(-14, 0, -42),
          hips_at=V(0.0, -0.05 * leg, -0.12 * leg))
    k.key(43, **onward, spine=V(9, 0, 20), head=V(-14, 0, -46))
    k.key(52, **cocked, spine=V(-9, 0, -14), hips=V(0, 0, -3), head=V(-8, 0, 16), hips_at=V(-0.04 * leg, 0, -0.02 * leg))
    k.key(58, 'in', **fist(b, w, 0.12, -0.8, 0.2, (-0.6, -1.0, 0.2), (0.8, 0.2, -0.5)), spine=V(11, 0, 30),
          hips=V(2, 0, 10), head=V(-14, 0, 16), hips_at=V(0.05 * leg, -0.05 * leg, -0.12 * leg))
    k.key(70, spine=V(9, 0, 28), head=V(-14, 0, 20))
    k.key(80, **fist(b, w, 0.36, -0.32, 0.02, (0.1, -0.8, 0.5)), **w.swung(-24, 0.0, 0.03), spine=V(3, 0, 6),
          head=V(-4, 0, 6), hips=V(0, 0, 0))
    k.key(88, 'smooth', **on_string(b, 0.9), **w.swung(-14, 0.0, 0.02), spine=V(5, 0, 0))
    k.key(95, 'out', **on_string(b, -0.1), **w.swung(3), spine=V(-3, 0, 0), head=V(0, 0, 0))
    k.key(n, **aimed)
    return Clip(n, k, loop=True)


def slayer_victory(rig, seconds=3.0):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    out = fist(b, w, 0.78, -0.35, 0.25, (0.6, -0.4, 0.9), (0.9, 0.1, -0.2))
    home = fist(b, w, -0.02, -0.55, -0.2, (0.45, -0.3, 0.9), (0.9, 0.1, -0.2))
    stance = feet(b, V(0.04, -0.03, 0), V(-0.04, 0.02, 0))
    k = Keys(lag={'head': 1})
    k.key(0, **{**b.still(), **on_string(b)})
    k.key(7, **w.swung(-34, 0.0, 0.04), **out, **stance, spine=V(-6, 0, -10), head=V(-8, 0, -14),
          hips_at=V(0, 0, -0.04 * leg))
    for f in (11, 20, 29):
        k.key(f, 'in', **home, spine=V(10, 0, 8), head=V(-18, 0, -22), hips_at=V(0, -0.02 * leg, -0.12 * leg))
        k.key(f + 5, 'out', **out, spine=V(-10, 0, -14), head=V(-14, 0, -12), hips_at=V(0, 0, -0.03 * leg))
    stamp = feet(b, V(0.07, -0.05, 0.24 * leg), V(-0.07, 0.03, 0))
    k.key(41, 'out', **stamp, **w.swung(-10, -0.06, 0.02), **fist(b, w, 0.25, -0.5, -0.05, (0.2, -0.4, 0.9)),
          spine=V(12, 0, 4), head=V(8, 0, 0), hips_at=V(-0.05 * leg, 0, -0.05 * leg))
    k.key(46, 'in', **feet(b, V(0.07, -0.05, 0), V(-0.07, 0.03, 0)), spine=V(18, 0, 4), head=V(4, 0, 0),
          hips_at=V(0, -0.02 * leg, -0.2 * leg))
    k.key(54, 'out', **wide_roar(b, w))
    k.key(n, **wide_roar(b, w))
    return Clip(n, bellowing(k, 53, n + 4))


def wide_roar_moment(rig):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    leg = b.leg
    gather = {**w.swung(-24, -0.04, 0.03), **fist(b, w, 0.15, -0.5, -0.1, (0.3, -0.3, 0.9)), 'hips': V(3, 0, 0),
              'spine': V(20, 0, 0), 'head': V(10, 0, 0), 'hips_at': V(0, 0, -0.2 * leg)}
    clip = struck(rig, gather, wide_roar(b, w), passing=before_the_face(b, w))
    return clip.with_pose(bellowing(clip.pose, 7, clip.frames - 12))


CLOTHS = {'flap_front': (-1, -2.0, 24.0), 'flap_back': (1, -2.0, 28.0), 'mane': (1, -1.0, 16.0)}
CLIPS = trailing(archer({'idle': marshal_idle, 'victory': slayer_victory, 'moment': wide_roar_moment}, worn='hips'),
                 CLOTHS)

import math

from clips import Body, Keys, blended, fit, frames_for, into_book, robed, wave
from rig import Clip, V

from character.galadriel import glass, palm


def mirror_idle(rig, hand='r', seconds=3.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2, 'cape': 3})
    queen = {**b.planted(), **glass(b, 0.05, -0.75, 0.3, (0.8, 0.2, -0.5)), **palm(b, 0.3, -0.25, -0.6),
             'hips_at': V(0, 0, -0.01 * leg), 'hips': V(0, 0, 0), 'spine': V(-3, 0, 8), 'head': V(-6, 0, -8),
             'cape': V(2, 0, 0)}
    for start in (0, n):
        k.key(start, **queen)
    k.key(14, spine=V(-4, 0, 6), head=V(-7, 0, -12))
    k.key(66, **palm(b, 0.3, -0.3, -0.45), **glass(b, -0.2, -0.6, 0.6, (0.8, 0.2, -0.5)), hips_at=V(0.03, 0, -0.05 * leg),
          hips=V(3, 0, 10), spine=V(9, 5, 14), head=V(18, 4, 18), cape=V(-2, 0, 0))
    k.key(80, **glass(b, -0.35, -0.65, 0.35, (0.8, 0.2, -0.5)), spine=V(12, 6, 16), head=V(22, 4, 18))
    k.key(90, 'out', **glass(b, 0.12, -0.7, 0.45, (0.8, 0.2, -0.5)), hips_at=V(0, 0, 0.02 * leg), hips=V(0, 0, 0),
          spine=V(-8, 0, 2), head=V(-12, 0, -8), cape=V(9, 0, 0))
    pour = Keys().key(0, u=0.0).key(18, u=0.0).key(32, 'out', u=1.0).key(52, u=1.0).key(68, u=0.0)

    def pose(f):
        g = f if f < n else 0
        ch = k(g)
        u = pour.value('u', g)
        if u:
            poured = dict(rig.book)
            poured['spine'] = V(3, 4, 6)
            poured['head'] = V(12, 6, 22)
            ch = blended(rig, ch, poured, u)
        ch['spine'] = V(*ch['spine']) + V(-1.5 * wave(f, n, 3), 0, 0)
        ch['cape'] = V(*ch['cape']) + V(1.5 * wave(f, n, 3, -0.15), 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def morning_star_victory(rig, hand='r', seconds=2.95):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(10, hips_at=V(0, 0.02 * leg, -0.16 * leg), spine=V(18, 0, -14), head=V(12, 0, 8), cape=V(-6, 0, 0),
          **glass(b, -0.1, -0.35, -0.1, (0.9, 0.2, -0.4)), **palm(b, -0.1, -0.5, -0.2))
    k.key(15, 'in', hips_at=V(0, -0.1 * leg, -0.06 * leg), spine=V(12, 0, 20), head=V(-10, 0, -14), cape=V(6, 0, 0),
          **glass(b, 0.0, -1.0, 0.2, (0.8, 0.2, -0.6)), **palm(b, 0.55, 0.2, -0.35, (0.4, 0.8, -0.3)))
    k.key(20, 'out', hips_at=V(0, -0.12 * leg, -0.07 * leg), spine=V(14, 0, 22), head=V(-12, 0, -16), cape=V(18, 0, 0))
    for i, f in enumerate(range(23, 38, 2)):
        s = (1 if i % 2 else -1) * (1 - i / 10)
        k.key(f, spine=V(14, 1.5 * s, 22 + 1.5 * s), head=V(-12, 0, -16 - 2 * s), cape=V(12 + 4 * s, 0, 0))
    k.key(44, hips_at=V(0, 0, -0.03 * leg), spine=V(4, 0, 6), head=V(-4, 0, -4), cape=V(2, 0, 0),
          **glass(b, 0.05, -0.6, 0.5, (0.8, 0.2, -0.5)), **palm(b, 0.4, -0.2, -0.55))
    star = into_book(rig, Clip(n, k), 42, seconds=0.7, hold=0.7)

    def pose(f):
        ch = star.pose(f)
        u = max(0.0, min(1.0, (f - 52) / 12))
        ch['head'] = V(*ch['head']) + V(8 * u, 0, 12 * u)
        ch['cape'] = V(*ch['cape']) + V(2 * u * math.sin(math.tau * (f - 52) / 20), 0, 0)
        return ch

    return star.with_pose(pose)


CLIPS = robed(fit({'idle': mirror_idle, 'victory': morning_star_victory}, between=True))

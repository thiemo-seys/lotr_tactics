from clips import Body, Keys, Pole, fit, frames_for, into_book, level, swaying, wave
from rig import Clip, V

from character.book.eomer import BEAT, struck
from character.common import bump, feet, shield_at
from character.hama import spear_at


def spear(b, *aim):
    return {**spear_at(b, *aim), f'hand_{b.hand}_world': 0.0}


def bar_the_doors_idle(rig, hand='r', seconds=3.5):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, -0.05, 0), V(-0.05, 0.05, 0))
    k = Keys(lag={'head': 2, 'cape': 3})
    guard = {**wide, **spear(b, b.near(0.2, -0.35, 0.05), 22, -6), **shield_at(b, -0.05, -0.6, -0.35),
             'hips_at': V(0, -0.01, -0.12 * leg), 'hips': V(3, 0, b.yaw(8)), 'spine': V(8, 0, b.yaw(8)),
             'head': V(-6, 0, b.yaw(-10)), 'cape': V(2, 0, 0)}
    for start in (0, n):
        k.key(start, **guard)
    k.key(12, head=V(-6, 0, b.yaw(6)))
    k.key(22, 'out', **spear(b, b.near(-0.15, -0.72, 0.12), 6, -46), **shield_at(b, 0.15, -0.55, -0.25),
          spine=V(4, 0, b.yaw(-10)), hips=V(2, 0, b.yaw(-4)), head=V(-8, 0, b.yaw(8)), cape=V(9, 0, 0),
          hips_at=V(0, -0.03 * leg, -0.08 * leg))
    k.key(34, head=V(-8, 0, b.yaw(20)), cape=V(3, 0, 0))
    k.key(48, **spear(b, b.near(-0.15, -0.74, 0.14), 6, -48), head=V(-8, 0, b.yaw(-10)))
    k.key(54, spine=V(9, 0, b.yaw(-12)), hips_at=V(0, -0.05 * leg, -0.12 * leg), head=V(-12, 0, b.yaw(4)))
    k.key(66, 'out', **p.lifted(0.22), **shield_at(b, -0.02, -0.58, -0.3),
          spine=V(-5, 0, 0), hips=V(0, 0, 0), hips_at=V(0, 0, -0.03 * leg), head=V(-10, 0, 0), cape=V(6, 0, 0))
    k.key(71, 'in', **p.planted(), spine=V(10, 0, 0), hips_at=V(0, -0.02 * leg, -0.15 * leg), head=V(-8, 0, 0),
          cape=V(12, 0, 0), **shield_at(b, -0.06, -0.72, -0.3))
    k.key(80, **p.planted(), spine=V(3, 0, 0), hips_at=V(0, 0, -0.07 * leg), head=V(-12, 0, 0), cape=V(3, 0, 0))

    def pose(f):
        ch = k(f if f < n else 0)
        ch['spine'] = ch['spine'] + V(-1.4 * wave(f, n, 3), 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def helms_gate_victory(rig, hand='r', seconds=2.95):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, **shield_at(b, -0.15, -0.35, -0.35), hips_at=V(0, 0.04 * leg, -0.14 * leg), spine=V(6, 0, b.yaw(-20)),
          hips=V(2, 0, b.yaw(-6)), head=V(-4, 0, b.yaw(14)), cape=V(-3, 0, 0), **spear(b, b.near(0.35, 0.1, 0.0), 6, 6),
          **feet(b, V(0.02, -0.04, 0.12 * leg), None))
    step = feet(b, V(0.02, -0.14, 0), None)
    k.key(13, 'in', **shield_at(b, -0.2, -1.0, 0.05, (0.8, 0.1, -0.6)), hips_at=V(0, -0.14 * leg, -0.16 * leg),
          spine=V(14, 0, b.yaw(22)), hips=V(4, 0, b.yaw(8)), head=V(-12, 0, b.yaw(-14)), cape=V(12, 0, 0), **step)
    k.key(20, spine=V(12, 0, b.yaw(20)), cape=V(5, 0, 0), **spear(b, b.near(0.45, 0.1, 0.1), 20, 6))
    k.key(27, 'in', **spear(b, b.near(0.25, -0.7, 0.55), 42, 4), **shield_at(b, 0.25, -0.45, -0.3),
          spine=V(12, 0, b.yaw(-20)), hips=V(3, 0, b.yaw(-8)), head=V(-12, 0, b.yaw(14)), cape=V(14, 0, 0))
    k.key(34, 'out', **spear(b, b.near(0.25, -0.72, 0.58), 42, 4), cape=V(6, 0, 0), **step)
    k.key(46, 'out', **spear(b, b.near(0.3, -0.05, 0.98), 0, 4), **shield_at(b, 0.3, -0.35, 0.3, (0.7, 0.3, -0.6)),
          hips_at=V(0, 0, 0.0), hips=V(0, 0, 0), spine=V(-13, 0, 0), head=V(-24, 0, 0), cape=V(16, 0, 0), **feet(b))
    k.key(56, spine=V(-12, 0, 0), head=V(-22, 0, 0), cape=V(6, 0, 0))
    set_down = into_book(rig, Clip(n, k), 55, seconds=0.35, hold=0.7, ease='in')

    def pose(f):
        ch = set_down.pose(f)
        shock = bump(f, 62, 76)
        ch['spine'] = V(*ch['spine']) + V(5 * shock, 0, 0)
        ch['hips_at'] = V(*ch['hips_at']) + V(0, 0, -0.06 * leg * shock)
        ch['cape'] = V(*ch['cape']) + V(6 * shock, 0, 0)
        if f >= 65:
            ch.update(p.planted())
        return ch

    return set_down.with_pose(pose)


def paced(clip, *beats):
    def pose(f):
        for (f0, u0), (f1, u1) in zip(beats, beats[1:]):
            if f <= f1:
                return clip.pose(u0 + (u1 - u0) * (f - f0) / (f1 - f0))
        return clip.pose(f)

    return clip.with_pose(pose)


def beaten(rig, coiled, flourish, start, top, held, landed):
    peak = sum(BEAT) / 2
    clip = struck(rig, coiled, flourish, height=1.0)
    return paced(clip, (0, 0), (start, BEAT[0]), (top, peak), (held, peak), (landed, BEAT[1] - 1), (BEAT[1] - 1, BEAT[1] - 1))


LANDED = 37


def barred_moment(rig, hand='r'):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    leg, arm = b.leg, rig.reach(f'arm_{b.off}')
    braced = dict(rig.book, **shield_at(b, 0.1, -0.45, -0.3), hips_at=V(0, 0, -0.1 * leg), spine=V(8, 0, 0))
    lifted = dict(rig.book, **p.lifted(0.32), **shield_at(b, 0.25, -0.32, -0.15), **feet(b, V(0.01, -0.03, 0.2 * leg), None),
                  hips_at=V(0, 0.03 * leg, 0.0), spine=V(-11, 0, b.yaw(-14)), head=V(-8, 0, b.yaw(10)), cape=V(-3, 0, 0))
    clip = beaten(rig, braced, lifted, 12, 28, 33, LANDED)

    def pose(f):
        ch = clip.pose(f)
        shock = bump(f, LANDED - 3, LANDED + 13)
        ch['hips_at'] = V(*ch['hips_at']) + V(0, -0.05 * leg * shock, -0.17 * leg * shock)
        ch['spine'] = V(*ch['spine']) + V(11 * shock, 0, 0)
        ch['head'] = V(*ch['head']) + V(-9 * shock, 0, 0)
        ch['cape'] = V(*ch['cape']) + V(13 * bump(f, LANDED - 2, LANDED + 17), 0, 0)
        ch[f'hand_{b.off}_at'] = V(*ch[f'hand_{b.off}_at']) + V(0, -0.35 * arm * shock, 0.08 * arm * shock)
        if LANDED <= f <= BEAT[1] - 1:
            ch.update(p.planted())
        return ch

    return clip.with_pose(level(rig, pose))


CLIPS = swaying(fit({'idle': bar_the_doors_idle, 'victory': helms_gate_victory, 'moment': barred_moment}, between=True),
                'plume', share=0.3, lag=3, drag=0.6)

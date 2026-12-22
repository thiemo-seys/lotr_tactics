import math

from clips import EASES, Body, Keys, arc, fit, frames_for, into_book, made
from rig import Clip, V

from character.common import bob, feet
from character.frodo import blade, looped

ASIDE = 0.34


def warded(b, x=0.02, y=-0.6, z=0.26):
    return b.arm(b.off, b.near(x + ASIDE, y, z, b.off), elbow=(0.45, -0.1, -1.0))


def cocked(b, lift=0.0):
    aim, face = arc(-24 - 10 * lift, b.yaw(-6), b.yaw(-14))
    return b.arm(b.hand, b.near(0.5, -0.05, 0.3 + 0.12 * lift), b.rig.aim(b.hand, aim, face), (0.9, 0.3, -0.4))


def stand_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, -0.05, 0), V(-0.06, 0.05, 0))
    low = dict(hips_at=V(0, 0, -0.17 * leg), hips=V(4, 0, b.yaw(8)), spine=V(9, 0, b.yaw(4)), head=V(-8, 0, b.yaw(-8)),
               cape=V(-2, 0, 0))
    k = Keys()
    k.key(0, **cocked(b), **warded(b), **low)
    k.key(16, head=V(-8, 0, b.yaw(26)), spine=V(8, 0, b.yaw(9)))
    k.key(28, **cocked(b), **warded(b), **low)
    k.key(33, 'out', **warded(b, 0.06, -0.38, 0.22), hips_at=V(0, 0.09 * leg, -0.15 * leg), spine=V(-8, 0, b.yaw(-6)),
          hips=V(-2, 0, b.yaw(-4)), head=V(10, 0, b.yaw(6)), cape=V(-10, 0, 0))
    k.key(42, **warded(b, 0.06, -0.42, 0.18), hips_at=V(0, 0.07 * leg, -0.25 * leg), spine=V(16, 0, b.yaw(-4)),
          head=V(10, 0, b.yaw(2)), **cocked(b, -0.4))
    k.key(52, 'in', **cocked(b, 1.0), **warded(b, -0.05, -0.75, 0.3), hips_at=V(0, -0.08 * leg, -0.14 * leg),
          hips=V(4, 0, b.yaw(6)), spine=V(8, 0, b.yaw(10)), head=V(-20, 0, b.yaw(-8)), cape=V(12, 0, 0))
    k.key(56, 'out', head=V(-24, 0, b.yaw(-8)), spine=V(6, 0, b.yaw(8)))
    k.key(68, **cocked(b, 0.8), **warded(b, -0.04, -0.7, 0.28), head=V(-20, 0, b.yaw(-6)), cape=V(4, 0, 0))
    k.key(82, **cocked(b, 0.1), **warded(b), head=V(-8, 0, b.yaw(-40)), spine=V(8, 0, b.yaw(4)), hips_at=V(0, 0, -0.16 * leg))
    k.key(n, **cocked(b), **warded(b), **low)

    def pose(f):
        ch = looped(k, f, n, {'head': 1, 'cape': 3})
        ch.update(wide)
        heave = bob(f, n, 4)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.018 * leg * heave)
        ch['spine'] = ch['spine'] + V(-3.5 * heave, 0, 0)
        return ch

    return Clip(n, pose, loop=True)


BLOWN = 50


def amon_hen_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(6, 'out', **cocked(b, 1.0), **warded(b, 0.0, -0.7, 0.28), hips_at=V(0, 0.03 * leg, -0.08 * leg),
          hips=V(0, 0, b.yaw(8)), spine=V(-6, 0, b.yaw(20)), head=V(-2, 0, b.yaw(-14)), cape=V(-6, 0, 0))
    k.key(10, 'in', **blade(b, 96, b.near(0.0, -0.84, -0.05), (0.6, 0.5, -0.5), yaw=-14), **warded(b, 0.35, -0.25, 0.1),
          hips_at=V(0, -0.1 * leg, -0.2 * leg), hips=V(6, 0, b.yaw(-8)), spine=V(20, 0, b.yaw(-18)),
          head=V(-14, 0, b.yaw(10)), cape=V(16, 0, 0))
    k.key(13, 'out', **blade(b, 108, b.near(-0.05, -0.85, -0.12), (0.6, 0.5, -0.5), yaw=-14), spine=V(21, 0, b.yaw(-19)))
    k.key(18, **blade(b, 30, b.near(0.0, -0.55, 0.25), (0.7, 0.4, -0.5), yaw=-24), spine=V(8, 0, b.yaw(-14)),
          hips_at=V(0, -0.05 * leg, -0.12 * leg), **warded(b, 0.0, -0.65, 0.26))
    k.key(21, **cocked(b, 0.6), spine=V(0, 0, b.yaw(8)))
    k.key(24, 'in', **warded(b, 0.0, -0.92, 0.24), hips_at=V(0, -0.14 * leg, -0.16 * leg), hips=V(4, 0, b.yaw(8)),
          spine=V(14, 0, b.yaw(22)), head=V(-12, 0, b.yaw(-16)), cape=V(12, 0, 0))
    k.key(29, 'out', **warded(b, 0.02, -0.84, 0.24), spine=V(11, 0, b.yaw(18)), **cocked(b, 0.5))
    k.key(36, **warded(b, 0.1, -0.5, 0.3), hips_at=V(0, 0, -0.1 * leg), hips=V(0, 0, 0), spine=V(8, 0, 0), head=V(2, 0, 0),
          cape=V(0, 0, 0))
    blast = into_book(rig, Clip(n, k), 36, seconds=0.45, hold=1.1, ease='out')

    def pose(f):
        ch = blast.pose(f)
        if f > BLOWN:
            u = min(1.0, (f - BLOWN) / 6)
            tremble = math.sin(math.tau * f / 4)
            ch['spine'] = V(*ch['spine']) + V((-9 + 0.7 * tremble) * u, 0, 0)
            ch['hips_at'] = V(*ch['hips_at']) + V(0, 0, 0.01 * leg * u)
            ch['cape'] = V(*ch.get('cape', (0, 0, 0))) + V((8 + 2 * math.sin(math.tau * f / 11)) * u, 0, 0)
        return ch

    return blast.with_pose(pose)


def shielded(clip_name, spec, lowered, after=-1, over=1):
    def braced(rig):
        clip = made(rig, clip_name, spec)
        b = Body(rig)
        arm = warded(b, *lowered)

        def pose(f):
            ch = dict(clip.pose(f))
            u = EASES['smooth'](min(1.0, max(0.0, (f - after) / over)))
            for name, value in arm.items():
                now = ch.get(name, rig.rest.get(name))
                ch[name] = now.slerp(value, u) if hasattr(now, 'slerp') and len(now) == 4 else V(*now).lerp(value, u)
            return ch

        return clip.with_pose(pose)

    return braced


CLIPS = fit({
    'idle': stand_idle,
    'victory': amon_hen_victory,
    'stun': shielded('stun', ('dazed', {'off_low': 1.0}), (0.1, -0.45, -0.12)),
    'death': shielded('death', ('knees', {'dropped': True}), (0.05, -0.5, 0.1), 2, 6),
}, between=True)

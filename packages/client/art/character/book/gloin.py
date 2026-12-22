from clips import Body, Keys, fit, frames_for, into_book, made, resting
from rig import Clip, V

from character.common import axe_up, bob, feet
from character.gimli import looped
from character.gloin import axe_at


def fist(b, x, y, z, elbow=(0.9, 0.2, -0.5)):
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def on_hip(rig, ch):
    hips = rig.solve(ch)['hips']
    return {'hand_l_at': hips(rig.joint('wrist_l')), 'hand_l_aim': hips.turn.copy(), 'hand_l_world': 1.0,
            'elbow_l': hips.turn @ rig.rest['elbow_l']}


def with_hip(rig, k, free):
    def pose(f):
        ch = k(f)
        u, chest = free(f), rig.solve(ch)['spine']
        hip = on_hip(rig, ch)
        ch['hand_l_at'] = hip['hand_l_at'].lerp(chest(ch['hand_l_at']), u)
        ch['hand_l_aim'] = hip['hand_l_aim'].slerp(chest.turn, u)
        ch['elbow_l'] = hip['elbow_l'].lerp(chest.turn @ ch['elbow_l'], u)
        ch['hand_l_world'] = 1.0
        return ch

    return pose


def between(f, start, up, down, end):
    if f <= start or f >= end:
        return 0.0
    u = min((f - start) / (up - start), (end - f) / (end - down), 1.0)
    return u * u * (3 - 2 * u)


def dare_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, -0.02, 0), V(-0.05, 0.02, 0))
    level = axe_at(b, 58, b.near(0.22, -0.7, 0.0), (0.7, 0.4, -0.5), yaw=-6)
    cocked = axe_up(b, 0.5, -14, out=0.42, ahead=0.05)
    bull = dict(hips_at=V(0, -0.03 * leg, -0.16 * leg), hips=V(4, 0, b.yaw(6)), spine=V(12, 0, b.yaw(12)),
                head=V(-14, 0, b.yaw(-14)), cape=V(4, 0, 0))
    k = Keys()
    k.key(0, **level, **bull, **fist(b, 0.2, -0.75, 0.0))
    for f in (12, 23):
        k.key(f, 'out', **fist(b, 0.15, -0.95, 0.12), spine=V(13, 0, b.yaw(6)), head=V(-16, 0, b.yaw(-10)))
        k.key(f + 5, 'in', **fist(b, 0.1, -0.5, 0.18), spine=V(7, 0, b.yaw(14)), head=V(-22, 0, b.yaw(-12)))
    k.key(38, **level, hips_at=V(0, -0.02 * leg, -0.14 * leg), spine=V(10, 0, b.yaw(10)), head=V(-12, 0, b.yaw(-12)))
    k.key(48, 'out', **cocked, hips_at=V(0.03 * leg, 0.01 * leg, -0.02 * leg), hips=V(-2, 0, b.yaw(-2)),
          spine=V(-8, 0, b.yaw(-4)), head=V(-10, 0, b.yaw(4)), cape=V(10, 0, 0))
    k.key(62, **cocked, head=V(-12, 0, b.yaw(28)), spine=V(-8, 0, b.yaw(2)), cape=V(3, 0, 0))
    k.key(74, **cocked, head=V(-12, 0, b.yaw(24)), hips_at=V(0.04 * leg, 0, -0.05 * leg))
    k.key(81, **axe_at(b, 22, b.near(0.24, -0.4, 0.3), (0.8, 0.3, -0.4), yaw=-4))
    k.key(86, 'in', **axe_at(b, 74, b.near(0.2, -0.72, -0.1), (0.7, 0.4, -0.5), yaw=-6), **bull)
    k.key(91, 'out', **level, hips_at=V(0, -0.02 * leg, -0.13 * leg), spine=V(9, 0, b.yaw(10)))
    k.key(n, **level, **bull, **fist(b, 0.2, -0.75, 0.0))

    def free(f):
        return between(f, 0, 8, 28, 40)

    def body(f):
        ch = looped(k, f, n, {'head': 1, 'cape': 3})
        ch.update(wide)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.014 * leg * bob(f, n, 4))
        return ch

    return Clip(n, with_hip(rig, body, free), loop=True)


def companion_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    ground = axe_at(b, 118, b.near(0.12, -0.75, -0.35), (0.6, 0.5, -0.5), yaw=-6)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(7, 'out', **axe_at(b, -46, b.near(0.25, 0.0, 0.72), (0.9, 0.2, -0.3)), hips_at=V(0, 0.03 * leg, -0.03 * leg),
          hips=V(-2, 0, b.yaw(6)), spine=V(-10, 0, b.yaw(18)), head=V(2, 0, b.yaw(-12)), cape=V(-4, 0, 0))
    k.key(9, 'in', **axe_at(b, 40, b.near(0.2, -0.45, 0.45), (0.8, 0.4, -0.3), yaw=-6))
    k.key(11, 'in', **ground, hips_at=V(0, -0.05 * leg, -0.24 * leg), hips=V(6, 0, b.yaw(-4)), spine=V(22, 0, b.yaw(-12)),
          head=V(-12, 0, b.yaw(8)), cape=V(14, 0, 0))
    k.key(20, **ground, spine=V(18, 0, b.yaw(-10)), hips_at=V(0, -0.05 * leg, -0.2 * leg), **fist(b, 0.1, -0.5, 0.2))
    for f in (27, 34):
        k.key(f - 3, 'out', **fist(b, 0.45, -0.62, 0.16), spine=V(-2, 0, b.yaw(-4)), head=V(-14, 0, b.yaw(4)))
        k.key(f, 'in', **fist(b, -0.35, -0.42, 0.02), spine=V(4, 0, b.yaw(2)), head=V(-8, 0, 0),
              hips_at=V(0, -0.01 * leg, -0.1 * leg))
    k.key(21, **axe_at(b, 98, b.near(0.2, -0.52, -0.26), (0.7, 0.4, -0.5)))
    k.key(24, **axe_at(b, 40, b.near(0.35, -0.42, 0.0), (0.8, 0.3, -0.4)))
    k.key(36, **axe_at(b, 20, b.near(0.4, -0.35, 0.05), (0.8, 0.3, -0.4)))
    k.key(45, 'out', **axe_up(b, 0.6, -10, out=0.62), **fist(b, 0.75, -0.3, 0.4), hips_at=V(0, 0.02 * leg, -0.02 * leg),
          spine=V(-14, 0, 0), head=V(-22, 0, 0), cape=V(12, 0, 0))
    k.key(54, **axe_up(b, 0.56, -10, out=0.6), **fist(b, 0.72, -0.32, 0.36), spine=V(-12, 0, 0), head=V(-18, 0, 0))
    arms = Clip(n, with_hip(rig, k, lambda f: between(f, 11, 19, 200, 201)))
    return into_book(rig, arms, 54, seconds=0.45, hold=0.6, ease='out')


def envoy(rig):
    b = Body(rig)
    leg = b.leg
    ch = {**axe_up(b, 0.78, -6, out=0.4), **feet(b, V(0.03, -0.03, 0), V(-0.03, 0.02, 0)),
          'hips_at': V(0, 0.01 * leg, -0.03 * leg), 'hips': V(-3, 0, b.yaw(-4)), 'spine': V(-8, 0, b.yaw(-6)),
          'head': V(-10, 0, b.yaw(8)), 'cape': V(9, 0, 0)}
    return {**ch, **on_hip(rig, ch)}


def draped(clips):
    def worn(rig, name, spec):
        clip = made(rig, name, spec)

        def pose(f):
            ch = clip.pose(f)
            nod = float(V(*ch.get('head', (0, 0, 0))).x)
            return {**ch, 'chain': V(min(max(1.1 * nod, -14.0), 42.0), 0, 0)}

        return clip.with_pose(pose)

    return {name: (lambda rig, name=name, spec=spec: worn(rig, name, spec)) for name, spec in clips.items()}


CLIPS = draped({**fit({'idle': dare_idle, 'victory': companion_victory}, between=True),
                **resting(fit({'moment': 'pose'}, between=True), held=('moment',))})

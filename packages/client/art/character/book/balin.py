import math

import numpy as np
from clips import Body, Keys, Pole, degrees_of, fit, frames_for, hanging, into_book, made
from mathutils import Quaternion
from rig import FPS, Clip, V

from character.balin import standard
from character.common import axe_up, bob, feet
from character.frodo import blade, looped

ACROSS = V(1, 0, 0)
DOWN = V(0, 0, -1)
BREEZE, GUST = 0.1, 0.09
SPRING, DAMPING = 8.0, 0.32
SETTLED = 12.0
JERK = 45.0
FOLDED, LIFTING = 100.0, 7.0


class Cloth:
    def __init__(self, bone, axis=ACROSS, low=-30.0, high=45.0, heave=1.0, breeze=1.0, stream=0.6, clear=None):
        self.bone, self.axis, self.low, self.high, self.heave = bone, axis.normalized(), low, high, heave
        self.breeze, self.stream, self.clear = breeze, stream, clear

    def turned(self, angle):
        return degrees_of(Quaternion(self.axis, math.radians(angle)))

    def kept(self, angle):
        return min(max(angle, self.low), self.high)

    def off_ground(self, rig, ch, angle):
        best, highest = angle, -math.inf
        while angle < FOLDED:
            low = rig.lowest({**ch, self.bone: self.turned(angle)}, [self.bone])
            if low >= self.clear:
                return angle
            if low > highest:
                best, highest = angle, low
            angle += 1.5
        return best


class Tail:
    def __init__(self, bone, after, axis=ACROSS, trail=0.8, lag=3, flutter=6.0, cycle=0.6, phase=0.0, low=-60.0, high=60.0):
        self.after, self.trail, self.lag = after, trail, lag
        self.flutter, self.cycle, self.phase = flutter, cycle, phase
        self.cloth = Cloth(bone, axis, low, high)


def swung(rig, name, clip, cloth):
    n, loop = clip.frames, clip.loop
    parent, head, _ = rig.bones[cloth.bone]
    head = rig.joint(head)
    held = [rig.solve(clip.pose(f))[parent] for f in range(n + 1)]
    at = np.array([m(head)[:] for m in held])

    def near(f):
        return f % n if loop else min(max(f, 0), n)

    def pulled(f):
        jerk = (at[near(f + 1)] - 2 * at[near(f)] + at[near(f - 1)]) * JERK * cloth.heave
        jerk *= min(1.0, 1.2 / max(np.linalg.norm(jerk), 1e-9))
        gust = GUST * math.sin(math.tau * (max(1, round(n / 40)) * f / n if loop else f / 40))
        wind = V(0, {'move': cloth.stream, 'death': 0.0}.get(name, cloth.breeze * (BREEZE + gust)), 0)
        way = held[near(f)].turn.inverted() @ (DOWN + wind - V(*jerk))
        way = way - way.dot(cloth.axis) * cloth.axis
        return math.degrees(math.atan2(cloth.axis.dot(DOWN.cross(way)), DOWN.dot(way)))

    wanted = [pulled(f) for f in range(n + 1)]
    angle, speed = wanted[0], 0.0
    out = [angle] * (n + 1)
    steps = 4
    run = math.ceil(SETTLED * FPS / n) * n if loop else n
    for f in range(run):
        for step in range(steps):
            goal = wanted[near(f)] + (wanted[near(f + 1)] - wanted[near(f)]) * step / steps
            speed += (SPRING ** 2 * (goal - angle) - 2 * DAMPING * SPRING * speed) / (FPS * steps)
            angle += speed / (FPS * steps)
        out[near(f + 1)] = angle
    out = [cloth.kept(a) for a in out]
    if cloth.clear is not None:
        clear = [cloth.off_ground(rig, clip.pose(f), a) for f, a in enumerate(out)]
        reach = range(-n, 2 * n + 1) if loop else range(n + 1)
        out = [max(clear[near(g)] - LIFTING * abs(f - g) for g in reach) for f in range(n + 1)]
    return out


def hung(clips, cloths, tails=()):
    def flown(rig, name, spec):
        clip = made(rig, name, spec)
        n, loop = clip.frames, clip.loop
        angles = {}

        def pose(f):
            if not angles:
                angles.update({c.bone: swung(rig, name, clip, c) for c in cloths})
            ch = dict(clip.pose(f))
            now = f % n if loop else f
            for c in cloths:
                ch[c.bone] = c.turned(angles[c.bone][now])
            for t in tails:
                row = angles[t.after]
                then = row[(now - t.lag) % n if loop else max(now - t.lag, 0)]
                turns = max(1, round(n / FPS / t.cycle)) * f / n if loop else f / FPS / t.cycle
                angle = t.trail * (then - row[now]) + t.flutter * math.sin(math.tau * (turns - t.phase))
                ch[t.cloth.bone] = t.cloth.turned(t.cloth.kept(angle))
            return ch

        return clip.with_pose(pose)

    return {name: (lambda rig, name=name, spec=spec: flown(rig, name, spec)) for name, spec in clips.items()}


CLOTHS = [Cloth('flag', low=-34, high=34, stream=0.24)]
TAILS = [Tail('flag_tail', 'flag', V(0.3, 0, 1), trail=1.4, flutter=13, low=-45, high=45)]


def drums_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.02, -0.02, 0), V(-0.05, 0.03, 0))
    cocked = axe_up(b, 0.5, -16, out=0.5, ahead=0.12)
    guard = blade(b, 48, b.near(0.36, -0.82, 0.02), (0.7, 0.4, -0.4))
    low = dict(hips_at=V(0, 0, -0.14 * leg), hips=V(3, 0, b.yaw(6)), spine=V(9, 0, b.yaw(10)), head=V(-10, 0, b.yaw(-12)))
    k = Keys()
    k.key(0, **cocked, **low, **p.planted())
    for f in (8, 20):
        k.key(f, 'out', **standard(p, 0.11), hips_at=V(0, 0, -0.03 * leg), spine=V(0, 0, b.yaw(4)), head=V(-14, 0, b.yaw(-4)))
        k.key(f + 3, 'in', **p.planted(), hips_at=V(0, 0, -0.17 * leg), spine=V(12, 0, b.yaw(8)), head=V(-4, 0, b.yaw(-8)))
        k.key(f + 6, 'out', hips_at=V(0, 0, -0.13 * leg), spine=V(9, 0, b.yaw(10)), head=V(-9, 0, b.yaw(-10)))
    k.key(32, **cocked, **p.planted(), head=V(-8, 0, b.yaw(-34)), spine=V(8, 0, b.yaw(2)))
    k.key(44, 'out', **guard, hips_at=V(0, -0.05 * leg, -0.17 * leg), hips=V(5, 0, b.yaw(10)), spine=V(15, 0, b.yaw(18)),
          head=V(-14, 0, b.yaw(-20)))
    k.key(62, **blade(b, 52, b.near(0.5, -0.78, 0.04), (0.7, 0.4, -0.4), yaw=-22), hips_at=V(0, -0.04 * leg, -0.16 * leg),
          spine=V(14, 0, b.yaw(-6)), head=V(-14, 0, b.yaw(26)))
    k.key(78, **blade(b, 44, b.near(0.4, -0.7, 0.1), (0.8, 0.3, -0.4)), spine=V(11, 0, b.yaw(2)), head=V(-12, 0, b.yaw(18)))
    k.key(92, 'out', **cocked, **low)
    k.key(n, **cocked, **low, **p.planted())

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch.update(wide)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * bob(f, n, 3))
        return ch

    return Clip(n, pose, loop=True)


def hewing(b, p, k, start, side):
    leg = b.leg
    k.key(start + 6, 'out', **blade(b, -50, b.near(0.4, 0.02, 0.72), (0.9, 0.2, -0.3)), hips_at=V(0, 0.03 * leg, -0.05 * leg),
          hips=V(-2, 0, b.yaw(6)), spine=V(-8, 0, b.yaw(18)), head=V(-2, 0, b.yaw(-14)))
    k.key(start + 10, 'in', **blade(b, 96, b.near(0.2, -0.95, -0.15), (0.6, 0.5, -0.5), yaw=side),
          hips_at=V(0, -0.05 * leg, -0.2 * leg), hips=V(6, 0, b.yaw(-4)), spine=V(22, 0, b.yaw(-8)), head=V(-12, 0, b.yaw(4)))
    k.key(start + 13, 'out', **blade(b, 104, b.near(0.2, -0.8, -0.2), (0.6, 0.5, -0.5), yaw=side), spine=V(23, 0, b.yaw(-9)))
    k.key(start + 15, **blade(b, 62, b.near(0.32, -0.42, -0.05), (0.8, 0.4, -0.4)), spine=V(17, 0, b.yaw(-3)))
    k.key(start + 17, **blade(b, 10, b.near(0.38, -0.3, 0.2), (0.8, 0.4, -0.4)), spine=V(6, 0, b.yaw(6)))


def moria_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **{**b.still(), **p.planted()})
    hewing(b, p, k, 0, 4)
    hewing(b, p, k, 13, 4)
    k.key(28, **p.planted())
    k.key(37, 'out', **standard(p, 0.24), **blade(b, 20, b.near(0.5, -0.4, 0.1), (0.9, 0.3, -0.4)), hips_at=V(0, 0, 0),
          hips=V(0, 0, 0), spine=V(-8, 0, b.yaw(-8)), head=V(-14, 0, b.yaw(-10)))
    k.key(41, **standard(p, 0.25), spine=V(-9, 0, b.yaw(-8)))
    k.key(45, 'in', **p.planted(), hips_at=V(0, -0.02 * leg, -0.22 * leg), spine=V(16, 0, b.yaw(-4)), head=V(4, 0, 0))
    k.key(49, 'out', hips_at=V(0, -0.02 * leg, -0.19 * leg), spine=V(13, 0, b.yaw(-3)))
    return into_book(rig, Clip(n, k), 50, seconds=0.5, hold=0.6, ease='out')


def lord_of_moria(rig):
    b = Body(rig)
    p = Pole(rig, 'l')
    leg = b.leg
    return {**p.planted(), **axe_up(b, 0.88, -8, out=0.42), **feet(b, None, V(-0.05, 0.02, 0)),
            'hips_at': V(0.03 * leg, 0, -0.06 * leg), 'hips': V(-2, 0, b.yaw(4)), 'spine': V(-7, 0, b.yaw(10)),
            'head': V(-10, 0, b.yaw(-10))}


CLIPS = hung(hanging(fit({'idle': drums_idle, 'victory': moria_victory, 'moment': 'pose'}, pole='l',
                         free=('idle', 'victory', 'moment'), between=True)), CLOTHS, TAILS)

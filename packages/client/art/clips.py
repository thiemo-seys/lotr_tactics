import math
import re

import numpy as np
from mathutils import Quaternion, Vector
from rig import ACTIONS, BETWEEN, CLIPS, FPS, LIMBS, MOMENT, Clip, V, aligning, measured, turn_of

BLOW = 3

STYLES = {name: {} for name in (*CLIPS, MOMENT)}


def style(clip: str, name: str):
    def register(fn):
        STYLES[clip][name] = fn
        return fn

    return register


EASES = {
    'linear': lambda u: u,
    'smooth': lambda u: u * u * (3 - 2 * u),
    'in': lambda u: u * u,
    'in3': lambda u: u * u * u,
    'out': lambda u: 1 - (1 - u) ** 2,
    'out3': lambda u: 1 - (1 - u) ** 3,
}

DIRECTION = re.compile(r'^(elbow|knee)_[lr]$')


def mix(name, a, b, u):
    if isinstance(a, (int, float)):
        return a + (b - a) * u
    if isinstance(a, Quaternion):
        b = Quaternion(b)
        return a.slerp(-b if a.dot(b) < 0 else b, u)
    a, b = Vector(a), Vector(b)
    if DIRECTION.search(name):
        a, b = a.normalized(), b.normalized()
        if a.angle(b) < 1e-6:
            return a
        return a.slerp(b, u, a.lerp(b, u).normalized())
    return a.lerp(b, u)


class Keys:
    def __init__(self, lag=None):
        self.channels = {}
        self.lag = dict(lag or {})

    def key(self, frame, ease='smooth', **channels):
        for name, value in channels.items():
            keys = [k for k in self.channels.get(name, []) if k[0] != frame]
            keys.append((frame, value, ease))
            keys.sort(key=lambda k: k[0])
            self.channels[name] = keys
        return self

    def value(self, name, frame):
        keys = self.channels[name]
        f = frame - self.lag.get(name, 0)
        if f <= keys[0][0]:
            return keys[0][1]
        for (f0, v0, _), (f1, v1, ease) in zip(keys, keys[1:]):
            if f <= f1:
                return mix(name, v0, v1, EASES[ease]((f - f0) / (f1 - f0)))
        return keys[-1][1]

    def __call__(self, frame):
        return {name: self.value(name, frame) for name in self.channels}


def wave(frame, frames, cycles=1, phase=0.0):
    return math.sin(math.tau * (cycles * frame / frames + phase))


def turned(direction, degrees):
    return turn_of(degrees) @ Vector(direction)


def arc(theta, yaw=0.0, tilt=0.0):
    t = math.radians(theta)
    aim = V(0, -math.sin(t), math.cos(t))
    face = V(0, -math.cos(t), -math.sin(t))
    return turned(aim, (0, tilt, yaw)), turned(face, (0, tilt, yaw))


def sweep_dir(phi, rise=0.0):
    p, r = math.radians(phi), math.radians(rise)
    aim = V(math.cos(p) * math.cos(r), math.sin(p) * math.cos(r), math.sin(r))
    face = V(-math.sin(p), math.cos(p), 0)
    return aim, face


def leading(aims):
    faces = []
    for i, aim in enumerate(aims):
        ahead = Vector(aims[min(i + 1, len(aims) - 1)]) - Vector(aims[max(i - 1, 0)])
        aim = Vector(aim).normalized()
        faces.append((ahead - ahead.dot(aim) * aim).normalized())
    return faces


class Body:
    def __init__(self, rig, hand='r'):
        self.rig = rig
        self.hand = hand
        self.off = 'l' if hand == 'r' else 'r'
        self.side = 1 if hand == 'l' else -1
        self.rest = rig.rest
        self.leg = min(rig.reach('leg_l'), rig.reach('leg_r'))

    def sign(self, hand=None):
        return self.side if (hand or self.hand) == self.hand else -self.side

    def out(self, x, y, z, hand=None):
        return V(self.sign(hand) * x, y, z)

    def yaw(self, degrees):
        return self.side * degrees

    def near(self, x, y, z, hand=None):
        hand = hand or self.hand
        return self.rig.joint(f'shoulder_{hand}') + self.rig.reach(f'arm_{hand}') * self.out(x, y, z, hand)

    def wrist(self, hand=None, x=0.0, y=0.0, z=0.0):
        hand = hand or self.hand
        return self.rest[f'hand_{hand}_at'] + self.rig.reach(f'arm_{hand}') * self.out(x, y, z, hand)

    def aim(self, axis, face, hand=None):
        hand = hand or self.hand
        return self.rig.aim(hand, self.out(*axis, hand), self.out(*face, hand))

    @staticmethod
    def tip(degrees):
        return turn_of((degrees, 0, 0))

    def arm(self, hand, at, aim=None, elbow=None, world=None):
        ch = {f'hand_{hand}_at': at}
        if aim is not None:
            ch[f'hand_{hand}_aim'] = aim
        if elbow is not None:
            ch[f'elbow_{hand}'] = self.out(*elbow, hand)
        if world is not None:
            ch[f'hand_{hand}_world'] = world
        return ch

    def held(self, hand=None):
        hand = hand or self.hand
        return {k: self.rest[k] for k in (f'hand_{hand}_at', f'hand_{hand}_aim', f'elbow_{hand}', f'hand_{hand}_world')}

    def planted(self, **channels):
        out = {f'foot_{s}_at': self.rest[f'foot_{s}_at'] for s in ('l', 'r')}
        out.update(channels)
        return out

    def still(self):
        ch = self.planted(**self.held(self.hand), **self.held(self.off))
        ch['hips_at'] = V(0, 0, 0)
        for bone in self.rig.bones:
            if bone != 'root':
                ch[bone] = V(0, 0, 0)
        for s in ('l', 'r'):
            ch[f'knee_{s}'] = self.rest[f'knee_{s}']
        return ch


def frames_for(seconds):
    return round(seconds * FPS)


TOUCH = 1e-6


def sole_lift(rig, s, pitch):
    ankle = rig.joint(f'ankle_{s}')
    pitched = turn_of((pitch, 0, 0))
    points = rig.points(f'foot_{s}')
    if len(points):
        row = np.array(pitched.to_matrix())[2]
        return max(0.0, -ankle.z - float(((points - np.array(ankle)) @ row).min()))
    toe = rig.joint(f'toe_{s}')
    ahead = V(toe.x - ankle.x, toe.y - ankle.y, 0)
    heel = V(ankle.x, ankle.y, 0) - 0.55 * ahead
    tip = V(toe.x, toe.y, 0) + 0.15 * ahead
    return max(0.0, max(-(ankle + pitched @ (p - ankle)).z for p in (heel, tip)))


def grounded(rig, pose):
    def lifted(frame):
        ch = pose(frame)
        for s in ('l', 'r'):
            if f'foot_{s}_at' in ch:
                low = rig.lowest(ch, [f'foot_{s}'])
                if low < -TOUCH:
                    ch[f'foot_{s}_at'] = Vector(ch[f'foot_{s}_at']) + V(0, 0, -low)
        low = rig.lowest(ch, rig.trunk)
        if low < -TOUCH:
            ch['hips_at'] = Vector(ch.get('hips_at', (0, 0, 0))) + V(0, 0, -low)
        return ch

    return lifted


@style('idle', 'ready')
def ready(rig, hand='r', seconds=2.4, breath=1.0, sway=1.0, crouch=0.04):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        inhale = breath * wave(f, n, 2)
        shift = sway * wave(f, n, 1)
        ch = b.planted()
        ch['hips_at'] = V(0.045 * leg * shift, 0, -crouch * leg + 0.008 * leg * inhale)
        ch['hips'] = V(0, -1.6 * shift, 1.5 * sway * wave(f, n, 1, 0.12))
        ch['spine'] = V(-1.6 * inhale, 2.0 * shift, -1.0 * sway * wave(f, n, 1, 0.12))
        ch['head'] = V(1.3 * inhale, -0.6 * shift, 3.0 * wave(f, n, 1, 0.3))
        if 'cape' in rig.bones:
            ch['cape'] = V(1.2 * breath * wave(f, n, 2, -0.1), -1.0 * shift, 0)
        for s in (hand, b.off):
            weapon = s == hand
            rise = (0.03 if weapon else 0.02) * inhale
            ch.update(b.arm(s, b.wrist(s, 0, 0, rise)))
            if weapon:
                ch[f'hand_{s}_aim'] = b.tip(2.5 * breath * wave(f, n, 2, 0.15))
        return ch

    return Clip(n, pose, loop=True)


HEX_SPACING = math.sqrt(3)


def running_cycle(leg, stride, n):
    contact = min(0.36, leg * (0.78 + 0.24 * stride) / HEX_SPACING)
    return max(3, round(n * contact)) / n


def support(rig, ch, parent, limbs):
    joint = rig.joint
    pivot = joint(rig.bones[parent][1])
    rotation = turn_of(ch[parent])
    offset = ch[f'{parent}_at']
    for limb, target in limbs:
        upper = rig.limbs[limb][0]
        top = pivot + offset + rotation @ (joint(rig.bones[upper][1]) - pivot)
        gap = top - target
        vertical = math.sqrt(max(0.0, (0.985 * rig.reach(limb)) ** 2 - gap.x ** 2 - gap.y ** 2))
        offset.z -= max(0.0, gap.z - vertical)


@style('move', 'run')
def run(rig, hand='r', seconds=0.5, heavy=0.5, stride=0.34, lift=0.3, lean=12.0, carry='high', off='pump', lead='l'):
    b = Body(rig, hand)
    n = max(24 if lift >= 0.4 else 18, frames_for(seconds))
    leg = b.leg
    ground = running_cycle(leg, stride, n)
    reach = HEX_SPACING * ground / 2
    centres = {}
    for s in ('l', 'r'):
        ankle = rig.joint(f'ankle_{s}')
        hip = rig.joint(f'hip_{s}')
        centres[s] = V(0.6 * ankle.x + 0.4 * hip.x, hip.y, ankle.z)

    def foot(s, u):
        if u <= ground:
            return centres[s] + V(0, HEX_SPACING * u - reach, sole_lift(rig, s, 0)), 0
        k = (u - ground) / (1 - ground)
        arc_height = math.sin(math.pi * k)
        y = reach * (1 - 2 * EASES['smooth'](k))
        pitch = arc_height * (32 * math.cos(math.pi * k) + 12)
        z = lift * leg * arc_height + sole_lift(rig, s, pitch)
        return centres[s] + V(0, y, z), pitch

    def pose(f):
        phase = (f + 2) / n + (0.5 if lead == 'r' else 0)
        angle = math.tau * (phase - ground / 2)
        low = math.cos(2 * angle)
        weight = math.cos(angle)
        twist = math.sin(angle)
        ch = {}
        for s, offset in (('l', 0), ('r', 0.5)):
            at, pitch = foot(s, (phase + offset) % 1)
            ch[f'foot_{s}_at'] = at
            ch[f'foot_{s}'] = V(pitch, 0, 0)
            ch[f'knee_{s}'] = V(0.28 * b.sign(s), -1, 0)
        crouch = 0.075 + 0.05 * heavy
        ch['hips_at'] = V(0.05 * leg * weight, 0, -leg * (crouch + (0.07 - 0.02 * heavy) * low))
        ch['hips'] = V(1, -3 * weight, 8 * twist)
        ch['spine'] = V(lean + 3 * low, 5 * weight, -18 * twist)
        ch['head'] = V(-0.7 * lean - 2 * low, -2 * weight, 8 * twist)
        support(rig, ch, 'hips', [(f'leg_{s}', ch[f'foot_{s}_at']) for s in ('l', 'r')])
        if 'cape' in rig.bones:
            ch['cape'] = V(16 + 6 * math.cos(2 * angle - 1.1), 4 * weight, -4 * twist)
        for s in ('l', 'r'):
            pump = math.sin(angle - 0.35) * b.sign(s)
            style = carry if s == hand else off
            if style == 'high':
                ch.update(b.arm(s, b.wrist(s, 0.05, -0.07 - 0.14 * pump, 0.12 - 0.045 * low), b.tip(-7 + 7 * pump)))
            elif style == 'brace':
                ch.update(b.arm(s, b.wrist(s, 0.06, -0.19 - 0.05 * pump, 0.08 - 0.035 * low), b.tip(-3 + 3 * pump)))
            elif style == 'steady':
                ch.update(b.arm(s, b.wrist(s)))
            else:
                ch.update(b.arm(s, b.wrist(s, 0.04, -0.34 * pump, 0.09 + 0.09 * pump - 0.025 * low), b.tip(14 * pump)))
        return ch

    return Clip(n, pose, loop=True)


@style('attack', 'overhand')
def overhand(rig, hand='r', *, wide=0.35, reach=1.36, slant=14, drop=15, rally=False):
    b = Body(rig, hand)
    hit = 4
    end = hit + (20 if rally else 15)
    k = Keys()
    k.key(0, **b.still())

    def cut(x, y, z, angle, roll=0, tilt=1):
        axis, edge = arc(angle, b.yaw(-slant * 0.7), b.yaw(slant * tilt))
        aim = rig.aim(hand, axis, edge.lerp(b.side * axis.cross(edge), roll))
        return b.arm(hand, b.near(x, y, z), aim, (0.85, 0.25, -0.65), world=1.0)

    k.key(0, **cut(wide + 0.1, -0.21, 0.39, -34 if rally else -24, 0.45, 0.4),
          hips=V(-2, 0, b.yaw(5)), spine=V(-7, 0, b.yaw(13)), head=V(5, 0, b.yaw(-12)), cape=V(-4, 0, 0))
    k.key(0, **b.arm(b.off, b.wrist(b.off, 0, -0.08, 0.04)))
    k.key(2, 'in', **cut(wide, -0.5, 0.52, 20, 0.2, 0.6),
          hips=V(1, 0, b.yaw(-2)), spine=V(0, 0, b.yaw(3)), head=V(1, 0, b.yaw(-4)))
    k.key(3, 'linear', **cut(wide * 0.8, -reach * 0.73, 0.39, 54))
    k.key(hit, 'linear', **cut(0.06, -reach, 0.08, 91),
          hips=V(3, 0, b.yaw(-5)), spine=V(9, 0, b.yaw(-10)), head=V(-7, 0, b.yaw(10)), cape=V(8, 0, 0))
    k.key(hit, 'in', **b.arm(b.off, b.wrist(b.off, 0.06, 0.1, -0.03)))
    k.key(hit + 1, 'out', **cut(-0.02, -reach, -0.13, 91 + drop),
          spine=V(12, 0, b.yaw(-13)), head=V(-9, 0, b.yaw(12)), cape=V(11, 0, 0))
    k.key(hit + 5, **cut(0.0, -reach + 0.07, -0.16, 93 + drop))
    k.key(hit + 9, 'linear', **cut(wide * 0.65, -0.77, -0.14, 86, 0.25, 0.4),
          hips=V(1, 0, b.yaw(-2)), spine=V(6, 0, b.yaw(-4)), head=V(-3, 0, b.yaw(3)), cape=V(4, 0, 0))
    k.key(hit + 12, 'linear', **cut(wide, -0.58, 0.04, 35, 0.45, 0))
    if rally:
        k.key(hit + 15, 'linear', **cut(wide, -0.32, 0.66, -5, 0.9, 0.3),
              spine=V(-7, 0, b.yaw(3)), head=V(-10, 0, 0), cape=V(5, 0, 0))
    k.key(end, **b.still())
    k.key(end, **{f'hand_{hand}_world': 1.0})
    return Clip(end, k, marks={'height' if rally else 'strike': hit})


@style('cast', 'overhand')
def overhand_rally(rig, hand='r', **options):
    return overhand(rig, hand, rally=True, **options)


@style('attack', 'chop')
def chop(rig, hand='r', seconds=0.6, low=1.0, steep=0.0, out=0.0, wide=0.0, clear=0.0, lift=36.0,
         elbow=0.0, early=0.0, slow=0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def blow(theta, at, elbow, yaw=0.0):
        aim, face = arc(theta, b.yaw(yaw))
        return b.arm(hand, at, b.rig.aim(hand, aim, face), elbow, world=1.0)

    k.key(0, **blow(-35, b.near(0.0 + wide, 0.12, 0.72), (0.8, 0.2, -0.4), yaw=-8),
          hips_at=V(0, 0.01, -0.03 * leg), hips=V(-2, 0, b.yaw(5)), spine=V(-8, 0, b.yaw(14)),
          head=V(5, 0, b.yaw(-8)), cape=V(-4, 0, 0))
    k.key(0, **b.arm(off, b.wrist(off, 0.0, -0.1, 0.04)))
    k.key(1, 'in', **blow(25, b.near(-0.05 + wide, -0.25, 0.85), (0.8, 0.3, -0.2), yaw=-4),
          hips=V(0, 0, b.yaw(2)), spine=V(-2, 0, b.yaw(4)))
    k.key(2, 'in', **blow(72 + steep / 2 + early, b.near(-0.15 + clear, -0.55, 0.5), leading_elbow(elbow),
                          yaw=out / 2),
          hips=V(2, 0, b.yaw(-3)), spine=V(8, 0, b.yaw(-6)), hips_at=V(0, -0.01, -0.06 * leg))
    k.key(BLOW, 'in', **blow(100 + 8 * low + steep, b.near(-0.25, -0.95, -0.3 * low), (0.6, 0.5, -0.5), yaw=6 + out),
          hips=V(4, 0, b.yaw(-6)), spine=V(16, 0, b.yaw(-12)), hips_at=V(0, -0.02, -0.09 * leg),
          head=V(-9, 0, b.yaw(6)), cape=V(10, 0, 0))
    k.key(BLOW, 'in', **b.arm(off, b.wrist(off, 0.06, 0.14, -0.04)))
    k.key(BLOW + 2, 'out', **blow(96 + 6 * low + steep, b.near(-0.25, -0.86, -0.22 * low), (0.6, 0.5, -0.5),
                                    yaw=6 + out),
          spine=V(14, 0, b.yaw(-11)), hips_at=V(0, -0.02, -0.08 * leg))
    k.key(BLOW + 5, 'smooth', **blow(95 + 6 * low + steep, b.near(-0.24, -0.84, -0.2 * low), (0.6, 0.5, -0.5),
                                       yaw=6 + out),
          spine=V(13, 0, b.yaw(-10)), hips_at=V(0, -0.02, -0.075 * leg), head=V(-6, 0, b.yaw(4)))
    k.key(BLOW + 8, 'smooth', **blow(94 + steep, b.near(0.09 + clear * 0.32, -0.35, -0.14), (0.8, 0.4, -0.5),
                                     yaw=8 + out * 0.85),
          spine=V(9, 0, b.yaw(-6)), hips_at=V(0, -0.01, -0.05 * leg))
    k.key(BLOW + 12 + slow, 'smooth', **blow(lift, b.near(0.14 + clear * 0.22, -0.12, 0.02), (0.8, 0.4, -0.5),
                                             yaw=8 + out / 2),
          spine=V(4, 0, b.yaw(-2)), hips_at=V(0, 0, -0.02 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


@style('attack', 'swing')
def swing(rig, hand='r', seconds=0.55, wide=0.0, ahead=0.0, draw_back=False):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    path = [
        (0, 'smooth', (0.15 + wide, 0.15, 0.55), (0.35, 0.45, 0.82), 18),
        (1, 'in', (0.3 + wide, -0.35, 0.5), (0.65, -0.35, 0.67), 10),
        (2, 'in', (0.15, -0.8, 0.2), (0.35, -0.93, 0.1), 0),
        (BLOW, 'in', (-0.25, -0.85, -0.1), (-0.45, -0.82, -0.35), -14),
        (BLOW + 3, 'out', (-0.45, -0.6 - ahead, -0.25), (-0.8, -0.35, -0.48), -20),
        (BLOW + 6, 'smooth', (-0.4, -0.62 - ahead, -0.2), (-0.75, -0.42, -0.5), -18),
    ]
    faces = leading([b.out(*aim) for _, _, _, aim, _ in path])
    for (f, ease, at, aim, yaw), face in zip(path, faces):
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, b.out(*aim), face), (0.7, 0.4, -0.5), world=1.0),
              spine=V(4 if f >= BLOW else -4, 0, b.yaw(yaw)), hips=V(0, 0, b.yaw(yaw / 2)))
    k.key(BLOW, 'in', hips_at=V(0, -0.02, -0.07 * leg), head=V(-4, 0, b.yaw(8)),
          **b.arm(off, b.wrist(off, 0.08, 0.12, -0.02)))
    if draw_back:
        k.key(BLOW + 9, **b.arm(hand, b.near(0.61, -0.56, -0.22), b.aim((-0.6, -0.49, -0.39), (0.25, 0.5, -0.9)),
                                (0.8, 0.35, -0.4), world=1.0), spine=V(5, 0, b.yaw(-10)))
        k.key(BLOW + 12, **b.arm(hand, b.near(0.62, 0.12, -0.18), b.aim((0.2, -0.92, -0.1), (0.1, 0.3, -1)),
                                 (0.85, 0.3, -0.4), world=1.0), spine=V(3, 0, b.yaw(-4)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


@style('attack', 'thrust')
def thrust(rig, hand='r', seconds=0.55, guard=False, out=0.0, wide=0.0, rise=0.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    axis = V(0, -1, 0.04)
    if rise:
        axis = turned(axis, (-rise, 0, 0))
    ahead = b.rig.aim(hand, axis, b.out(1, 0, 0))
    near = b.near
    if out:
        ahead = b.rig.aim(hand, turned(axis, (0, 0, b.yaw(out))), b.out(1, 0, 0))
        shoulder, reach = rig.joint(f'shoulder_{hand}'), rig.reach(f'arm_{hand}')

        def near(x, y, z):
            return shoulder + reach * turned(b.out(x, y, z), (0, 0, b.yaw(out)))

    k.key(0, **b.arm(hand, near(0.1 + wide, 0.35, -0.45), ahead, (0.6, 0.6, -0.4), world=1.0),
          spine=V(-2, 0, b.yaw(16)), hips=V(0, 0, b.yaw(8)), hips_at=V(0, 0.02, -0.04 * leg))
    k.key(BLOW, 'in', **b.arm(hand, near(-0.05, -0.95, -0.15), ahead, (0.6, 0.5, -0.5), world=1.0),
          spine=V(8, 0, b.yaw(-18)), hips=V(2, 0, b.yaw(-8)), hips_at=V(0, -0.08 * leg, -0.08 * leg),
          head=V(-6, 0, b.yaw(10)), cape=V(8, 0, 0), **({} if guard else b.arm(off, b.wrist(off, 0.1, 0.15, -0.02))))
    k.key(BLOW + 4, 'out', **b.arm(hand, near(-0.05, -0.88, -0.17), ahead, (0.6, 0.5, -0.5), world=1.0),
          spine=V(7, 0, b.yaw(-15)), hips_at=V(0, -0.07 * leg, -0.07 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


@style('attack', 'shot')
def shot(rig, bow='l', seconds=0.6, drawn=False, **drawn_options):
    if drawn:
        return drawn_shot(rig, bow, seconds, BLOW, **{'jolt': 0.65, **drawn_options})
    if drawn_options:
        raise TypeError(f'shot takes {", ".join(drawn_options)} only with drawn=True')
    draw = 'r' if bow == 'l' else 'l'
    b = Body(rig, bow)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    upright = b.rig.aim(bow, b.out(0.12, 0.0, 1), V(0, -1, 0))
    k.key(0, **b.arm(bow, b.near(-0.1, -0.95, 0.12), upright, (0.9, 0.1, -0.3), world=1.0),
          **b.arm(draw, b.near(-0.55, -0.45, 0.42, draw), None, (0.9, 0.2, 0.1), world=1.0),
          spine=V(0, 0, b.yaw(-25)), hips=V(0, 0, b.yaw(-12)), head=V(-2, 0, b.yaw(22)), hips_at=V(0, 0, -0.04 * leg))
    k.key(2, **b.arm(draw, b.near(-0.5, -0.4, 0.42, draw)))
    k.key(BLOW, 'in', **b.arm(draw, b.near(-0.2, -0.1, 0.48, draw)), **b.arm(bow, b.near(-0.1, -1.0, 0.1), upright),
          head=V(-3, 0, b.yaw(22)))
    k.key(BLOW + 5, 'out', **b.arm(draw, b.near(-0.15, -0.05, 0.42, draw)), **b.arm(bow, b.near(-0.1, -0.97, 0.08)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{bow}_world': 1.0, f'hand_{draw}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


@style('attack', 'throw')
def throw(rig, hand='r', seconds=0.55):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    path = [
        (0, 'smooth', (0.15, 0.4, 0.55), (0.1, 0.7, 0.7), -8, 24),
        (2, 'in', (0.12, -0.05, 0.75), (0.05, -0.2, 0.98), 0, 8),
        (BLOW, 'in', (0.0, -0.9, 0.35), (0.0, -0.9, 0.42), 12, -15),
        (BLOW + 3, 'out', (-0.2, -0.75, -0.25), (-0.1, -0.7, -0.7), 16, -20),
    ]
    faces = leading([b.out(*aim) for _, _, _, aim, _, _ in path])
    for (f, ease, at, aim, pitch, yaw), face in zip(path, faces):
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, b.out(*aim), face), (0.8, 0.3, -0.4), world=1.0),
              spine=V(pitch, 0, b.yaw(yaw)), hips=V(0, 0, b.yaw(yaw / 2)))
    k.key(0, **b.arm(off, b.wrist(off, 0.1, -0.2, 0.1)))
    k.key(BLOW, 'in', hips_at=V(0, -0.05 * leg, -0.06 * leg), head=V(-6, 0, b.yaw(10)),
          **b.arm(off, b.wrist(off, 0.1, 0.15, -0.05)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


@style('cast', 'staff')
def staff(rig, hand='r', seconds=0.7, height=5):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **{f'hand_{hand}_world': 1.0})
    k.key(2, **b.arm(hand, b.wrist(hand, 0.0, 0.0, -0.06), b.tip(6)), hips_at=V(0, 0, -0.06 * leg),
          spine=V(5, 0, 0))
    up = b.rig.aim(hand, V(0, -0.12, 1), b.out(1, 0, 0))
    k.key(height, 'out', **b.arm(hand, b.near(-0.05, -0.25, 0.95), up, (0.9, 0.2, -0.2)), hips_at=V(0, 0, 0.02 * leg),
          spine=V(-7, 0, 0), head=V(-12, 0, 0), cape=V(6, 0, 0))
    k.key(n - 7, **b.arm(hand, b.near(-0.05, -0.24, 0.92), up), spine=V(-6, 0, 0), head=V(-10, 0, 0))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


@style('cast', 'sweep')
def sweep(rig, hand='r', seconds=0.8, height=4, guard=True):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def level(phi, at, elbow, rise=0.0):
        aim, face = sweep_dir(270 - b.side * phi, rise)
        if b.side > 0:
            face = -face
        return b.arm(hand, at, b.rig.aim(hand, aim, face), elbow, world=1.0)

    ring = b.rig.joint(f'shoulder_{hand}').z - 0.1 * b.rig.reach(f'arm_{hand}')

    def round_(phi, radius):
        p = math.radians(270 - b.side * phi)
        return V(radius * math.cos(p), radius * math.sin(p), ring)

    k.key(0, **level(-110, round_(-92, 0.27), (0.2, 0.6, -0.8), 24), hips_at=V(0, 0, -0.06 * leg),
          hips=V(0, 0, b.yaw(18)), spine=V(4, 0, b.yaw(30)), head=V(4, 0, b.yaw(-20)), cape=V(4, 0, b.yaw(-6)))
    k.key(height - 2, 'in', **level(-55, round_(-50, 0.26), (0.4, 0.5, -0.7), 14), spine=V(6, 0, b.yaw(14)),
          hips=V(0, 0, b.yaw(8)))
    k.key(height, 'linear', **level(0, round_(-12, 0.26), (0.6, 0.4, -0.6), 6), spine=V(8, 0, b.yaw(-10)),
          hips=V(0, 0, b.yaw(-6)), hips_at=V(0, -0.01, -0.08 * leg), head=V(-4, 0, 0), cape=V(6, 0, b.yaw(6)))
    k.key(height + 2, 'out', **level(50, round_(30, 0.26), (0.7, 0.2, -0.5), 4), spine=V(8, 0, b.yaw(-28)),
          hips=V(0, 0, b.yaw(-15)))
    k.key(height + 4, 'out', **level(80, round_(55, 0.25), (0.7, 0.2, -0.4), 2), spine=V(6, 0, b.yaw(-34)),
          hips=V(0, 0, b.yaw(-17)))
    if guard:
        k.key(height + 7, **b.arm(hand, b.wrist(hand, -0.15, -0.15, 0.15), b.tip(28), (0.8, 0.3, -0.4), world=1.0),
              spine=V(7, 0, b.yaw(-14)), hips=V(0, 0, b.yaw(-8)))
        shield = b.aim((0.15, 0.05, 1), (-0.3, -1, 0.1), off)
        brace = b.arm(off, b.near(-0.25, -0.85, -0.05, off), shield, (0.8, 0.1, -0.6))
        brace.update(b.arm(hand, b.wrist(hand, 0.0, 0.05, 0.6), Quaternion(), (0.8, 0.3, -0.4), world=1.0))
        k.key(height + 10, **brace, spine=V(8, 0, b.yaw(-4)), hips=V(0, 0, b.yaw(-2)), hips_at=V(0, 0, -0.1 * leg),
              head=V(-6, 0, 0), cape=V(2, 0, 0))
        k.key(n - 6, **{f'hand_{off}_at': b.near(-0.25, -0.83, -0.08, off)}, spine=V(7, 0, b.yaw(-3)),
              hips_at=V(0, 0, -0.095 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


@style('cast', 'duck')
def duck(rig, hand='r', seconds=0.7, height=4, away=1.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    aside = b.out(1, 0, 0, off)
    k.key(0, hips_at=V(0, 0.01 * leg, 0.02 * leg), spine=V(-4, 0, b.yaw(-6)), head=V(-2, 0, b.yaw(-24)),
          **b.arm(hand, b.wrist(hand, -0.05, 0.05, 0.05), b.tip(-10)), **b.arm(off, b.wrist(off, 0.05, 0.0, 0.08)))
    hood = b.arm(off, b.near(-0.15, 0.2, 0.85, off), None, (0.9, -0.2, 0.3))
    tuck = b.arm(hand, b.wrist(hand, -0.15, 0.1, 0.1), b.aim((-1, -0.25, 0.05), (0, -0.3, 1)), (0.8, 0.4, -0.2))
    k.key(height, 'out', **hood, **tuck, hips_at=0.14 * leg * away * aside + V(0, 0.08 * leg, -0.34 * leg),
          hips=V(8, 0, b.yaw(-28 * away)), spine=V(30, b.yaw(-8), b.yaw(-18 * away)), head=V(16, 0, b.yaw(-8)),
          cape=V(28, b.yaw(14), b.yaw(20 * away)))
    k.key(height + 7, 'smooth', hips_at=0.15 * leg * away * aside + V(0, 0.08 * leg, -0.36 * leg),
          spine=V(32, b.yaw(-8), b.yaw(-18 * away)), cape=V(20, b.yaw(10), b.yaw(14 * away)))
    k.key(n, **b.still())
    return Clip(n, grounded(rig, k), marks={'height': height})


@style('cast', 'brace')
def brace(rig, hand='r', seconds=0.8, height=4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    up = b.aim((0.0, 0.05, 1), (-0.1, -1, 0.1), off)
    k.key(0, **b.arm(off, b.wrist(off, -0.12, 0.08, 0.02)), **b.arm(hand, b.wrist(hand, 0.05, 0.1, -0.05)),
          spine=V(-3, 0, b.yaw(12)), hips=V(0, 0, b.yaw(6)), hips_at=V(0, 0.01 * leg, -0.02 * leg))
    k.key(height, 'out', **b.arm(off, b.near(-0.6, -0.85, 0.05, off), up, (0.8, 0.1, -0.6)),
          **b.arm(hand, b.wrist(hand, 0.05, 0.1, 0.35), b.tip(-15), (0.8, 0.3, -0.3)),
          spine=V(10, 0, b.yaw(-16)), hips=V(4, 0, b.yaw(-8)), hips_at=V(0, -0.04 * leg, -0.13 * leg),
          head=V(-6, 0, b.yaw(6)), cape=V(6, 0, 0))
    k.key(height + 4, 'smooth', **{f'hand_{off}_at': b.near(-0.6, -0.92, 0.02, off)},
          hips_at=V(0, -0.05 * leg, -0.14 * leg), spine=V(12, 0, b.yaw(-16)))
    k.key(n - 7, **{f'hand_{off}_at': b.near(-0.6, -0.88, 0.0, off)}, hips_at=V(0, -0.04 * leg, -0.13 * leg),
          spine=V(10, 0, b.yaw(-14)))
    k.key(n, **b.still())
    return Clip(n, k, marks={'height': height})


@style('cast', 'lunge')
def lunge(rig, hand='r', seconds=0.7, height=4, reach=1.0, rise=0.0, wide=0.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    up = math.radians(rise)
    axis = V(0, -math.cos(up), math.sin(up))
    ahead = b.rig.aim(hand, axis, b.out(1, 0, 0))
    twist = b.rig.aim(hand, axis, V(0, math.sin(up), math.cos(up)))
    k.key(0, **b.arm(hand, b.near(0.12 + wide, 0.3, -0.5), ahead, (0.6, 0.6, -0.4), world=1.0),
          **b.arm(off, b.wrist(off, 0.0, -0.12, 0.08)), spine=V(-4, 0, b.yaw(20)), hips=V(0, 0, b.yaw(10)),
          hips_at=V(0, 0.05 * leg, -0.08 * leg), head=V(4, 0, b.yaw(-14)))
    k.key(2, 'in', **b.arm(hand, b.near(0.02 + wide / 2, -0.4, -0.38), ahead, (0.6, 0.5, -0.5), world=1.0),
          spine=V(6, 0, b.yaw(4)), hips=V(2, 0, b.yaw(2)), hips_at=V(0, -0.06 * leg, -0.12 * leg))
    k.key(height, 'in', **b.arm(hand, b.near(-0.08, -1.15 * reach, -0.32), ahead, (0.6, 0.5, -0.5), world=1.0),
          **b.arm(off, b.wrist(off, 0.2, 0.35, 0.05)), spine=V(20, 0, b.yaw(-20)), hips=V(6, 0, b.yaw(-10)),
          hips_at=V(0, -0.22 * leg * reach, -0.17 * leg), head=V(-12, 0, b.yaw(12)), cape=V(14, 0, 0))
    k.key(height + 3, 'out', **b.arm(hand, b.near(-0.08, -1.1 * reach, -0.33), twist, (0.6, 0.5, -0.5), world=1.0),
          hips_at=V(0, -0.21 * leg * reach, -0.17 * leg))
    k.key(n - 7, **b.arm(hand, b.near(0.0, -0.6, -0.3), twist, (0.6, 0.5, -0.5), world=1.0),
          spine=V(8, 0, b.yaw(-6)), hips_at=V(0, -0.08 * leg, -0.08 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height, 'off': 2})


@style('stun', 'dazed')
def dazed(rig, hand='r', seconds=1.2, droop=1.0, low=0.0, off_low=0.0, off_back=0.08, off_ahead=0.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off

    def pose(f):
        sway = wave(f, n, 1)
        bob = wave(f, n, 1, 0.25)
        ch = b.planted()
        ch['hips_at'] = V(0.05 * leg * sway, 0.03 * leg * bob, -0.11 * leg + 0.02 * leg * wave(f, n, 2))
        ch['hips'] = V(2 + 2 * bob, -3 * sway, 3 * bob)
        ch['spine'] = V(10 + 3 * wave(f, n, 2, 0.2), 4 * wave(f, n, 1, 0.1), 4 * bob)
        ch['head'] = V(14 + 7 * wave(f, n, 1, 0.1), 10 * wave(f, n, 1, 0.35), 6 * wave(f, n, 1, 0.2))
        if 'cape' in rig.bones:
            ch['cape'] = V(-2 + 2 * wave(f, n, 1, -0.1), -3 * sway, 0)
        hang = turned(V(0.1, -0.9, -0.2 * droop - low), (0, 0, 4 * sway))
        at = b.wrist(hand, 0.05, 0.08, -0.2 * droop)
        if low:
            at = at.lerp(b.near(0.12, -0.12, -0.85), low)
        ch.update(b.arm(hand, at + V(0, 0, 0.01 * wave(f, n, 1, 0.3)), b.aim(hang, (-1, 0, -0.15))))
        swing = wave(f, n, 1, -0.15)
        at, aim, elbow = b.wrist(off, 0.04, off_back + 0.08 * swing, -0.3 * droop), b.tip(14 * droop + 6 * swing), None
        if off_ahead:
            at, aim, elbow = let_down(rig, b, off, off_ahead, droop, swing)
        if off_low:
            at = at.lerp(b.near(0.1, 0.03 + 0.06 * swing, -0.85, off), off_low)
            aim = aim.slerp(b.aim(turned(V(0.15, -0.3, -1), (8 * swing, 0, 0)), (0, -1, 0), off), off_low)
            elbow = (0.35, 0.9, 0.0)
        ch.update(b.arm(off, at, aim, elbow))
        return ch

    return Clip(n, pose, loop=True)


@style('death', 'knees')
def knees(rig, hand='r', seconds=0.5, slump=1.0, lay=0.3, dropped=False, behind=0.15, back=0.0,
          fall=(0.1, -0.1, -0.15)):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 1})
    k.key(0, **b.still())
    k.key(2, 'out', spine=V(-12, 0, b.yaw(4)), head=V(-14, 0, 0), hips_at=V(0, 0.01, -0.02 * leg),
          **b.arm(hand, b.wrist(hand, 0.1, 0.05, 0.05)), **b.arm(off, b.wrist(off, 0.1, 0.05, 0.04)))
    thigh = rig.length('thigh_r')
    knee_z = 0.3 * leg
    drop = rig.joint('hip_r').z - (knee_z + thigh)
    pelvis = rig.joint('pelvis')
    down = {}
    for s in ('l', 'r'):
        down[f'foot_{s}_at'] = V(1.15 * rig.joint(f'hip_{s}').x, pelvis.y + behind * leg,
                                 knee_z + 0.3 * leg + sole_lift(rig, s, 40) - 0.1 * leg)
        down[f'foot_{s}'] = V(40, 0, 0)
        down[f'knee_{s}'] = V(0, -1, -0.6)
    k.key(7, 'in', **down, hips_at=V(0, (back - 0.18) * leg, -drop), hips=V(-6, 0, 0), spine=V(2, 0, 0),
          head=V(6, 0, 0), cape=V(-6, 0, 0), **b.arm(hand, b.wrist(hand, *fall)),
          **b.arm(off, b.wrist(off, 0.08, 0, -0.15)))
    k.key(n, 'out', hips_at=V(0, (back - 0.1) * leg, -drop - 0.05 * leg), hips=V(10 * slump, 0, 0),
          spine=V(36 * slump, 0, b.yaw(4)), head=V(26 * slump, b.side * 6, 0), cape=V(-12, 0, 0))
    ground = b.rig.joint(f'wrist_{hand}')
    laid = b.aim((-0.7, -0.7, 0), (0.7, -0.7, 0))
    k.key(n, 'out', **b.arm(hand, V(ground.x * 0.75, pelvis.y - 0.9 * leg, lay * leg), laid, (0.5, 0.6, 0.3),
                            world=1.0))
    shield = b.rig.joint(f'wrist_{off}')
    if dropped:
        k.key(n, 'out', **b.arm(off, V(shield.x * 0.85, pelvis.y - 0.3 * leg, 0.45 * leg),
                                b.aim((0.75, -0.35, -0.55), (0, 0, 1), off), (0.6, 0.6, 0.2), world=1.0))
    else:
        k.key(n, 'out', **b.arm(off, V(shield.x * 0.8, pelvis.y - 0.5 * leg, 0.95 * leg),
                                b.aim((0.3, 0.1, 0.95), (0.5, -0.85, 0.1), off), (0.6, 0.6, 0.2), world=1.0))
    return Clip(n, grounded(rig, k))


@style('victory', 'raise')
def raise_(rig, hand='r', seconds=0.8, out=0.08, lean=0.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **{f'hand_{hand}_world': 1.0})
    k.key(3, hips_at=V(0, 0, -0.08 * leg), spine=V(6, 0, 0), head=V(4, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.02, 0.02, -0.08), b.tip(-6)))

    def up(theta, height):
        aim, _ = arc(theta, 0.0, b.yaw(lean)) if lean else arc(theta)
        return b.arm(hand, b.near(out, -0.05, height), b.rig.aim(hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))

    k.key(10, 'out', **up(-10, 0.98), hips_at=V(0, 0, 0.015 * leg), spine=V(-8, 0, b.yaw(3)), head=V(-12, 0, 0),
          cape=V(8, 0, 0), **b.arm(off, b.wrist(off, 0.14, 0.04, 0.08)))
    k.key(16, **up(2, 0.94), hips_at=V(0, 0, -0.01 * leg), spine=V(-6, 0, b.yaw(2)), head=V(-9, 0, 0), cape=V(2, 0, 0))
    k.key(n, **up(0, 0.95), hips_at=V(0, 0, -0.008 * leg), spine=V(-6, 0, b.yaw(2)), head=V(-9, 0, 0), cape=V(0, 0, 0),
          **b.arm(off, b.wrist(off, 0.12, 0.04, 0.06)))
    return Clip(n, k)


class Steed:
    def __init__(self, rig):
        if rig.mount is None:
            raise RuntimeError('a mounted style needs a Rig with a mount')
        self.rig = rig
        self.rest = rig.rest
        self.legs = dict(rig.mount.legs)
        self.raised = rig.mount.raised
        self.centre = rig.joint(rig.bones['mount_body'][1])
        self.top = {leg: rig.joint(rig.bones[chain[0]][1]) for leg, chain in self.legs.items()}
        self.fetlock = {leg: rig.joint(rig.bones[chain[2]][1]) for leg, chain in self.legs.items()}
        self.reach = {leg: rig.reach(f'mount_{leg}') for leg in self.legs}
        self.height = min(t.z for t in self.top.values())
        self.fore = [leg for leg in self.legs if leg.startswith('fore')]
        self.hind = [leg for leg in self.legs if leg.startswith('hind')]
        self.parts = [b for b in ('mount_neck', 'mount_head', 'mount_tail', 'mount_jaw') if b in rig.bones]

    def lift(self, leg, pitch):
        head = self.fetlock[leg]
        points = self.rig.points(self.legs[leg][2])
        row = np.array(turn_of((pitch, 0, 0)).to_matrix())[2]
        return -head.z - float(((points - np.array(head)) @ row).min())

    def foot(self, leg, at=(0, 0, 0), pitch=0.0, bend=None):
        limb = f'mount_{leg}'
        way = self.rest[f'{limb}_bend']
        return {f'{limb}_at': self.fetlock[leg] + Vector(at), self.legs[leg][2]: V(pitch, 0, 0),
                f'{limb}_bend': turned(way, bend) if bend else way}

    def planted(self, leg, dy=0.0, pitch=0.0, dx=0.0):
        return self.foot(leg, V(dx, dy, self.lift(leg, pitch)), pitch)

    def held_up(self, leg, k=1.0):
        r = self.reach[leg]
        return self.foot(leg, V(0, -0.33 * r * k, 0.4 * r * k), 75 * k)

    def folded(self, leg, top, low=0.06):
        upper, lower, _ = self.legs[leg]
        l1, l2 = self.rig.length(upper), self.rig.length(lower)
        way = self.rest[f'mount_{leg}_bend']
        way = V(way.x, way.y, 0).normalized()
        rise = low * self.height
        d = math.sqrt(max(0.0, l1 * l1 - (top.z - rise) ** 2))
        end = V(top.x, top.y, rise) + way * (d - l2)
        pitch = 110 if leg in self.fore and way.y < 0 else -80
        return self.foot(leg, end - self.fetlock[leg] + V(0, 0, 0.02), pitch)

    def body(self, pitch=0.0, tilt=0.0, yaw=0.0, at=(0, 0, 0), about=None):
        turn = turn_of((pitch, tilt, yaw))
        pivot = self.centre if about is None else Vector(about)
        offset = pivot + turn @ (self.centre - pivot) - self.centre + Vector(at)
        return {'mount_body': V(pitch, tilt, yaw), 'mount_body_at': offset}

    def stance(self, legs=True, raised=1.0):
        ch = self.body()
        for leg in self.legs:
            if leg == self.raised:
                ch.update(self.held_up(leg, raised))
            elif legs:
                ch.update(self.planted(leg))
        for bone in self.parts:
            ch[bone] = V(0, 0, 0)
        return ch


def rider(rig, hand):
    return None if rig.beast else Body(rig, hand)


def seated(b, m, legs=True, **channels):
    ch = {bone: V(0, 0, 0) for bone in m.rig.bones if bone != 'root'}
    if b is not None:
        ch['hips_at'] = V(0, 0, 0)
        ch.update(b.held(b.hand))
        ch.update(b.held(b.off))
    ch.update(m.stance(legs))
    ch.update(channels)
    return ch


@style('idle', 'saddle')
def saddle(rig, hand='r', seconds=2.0, breath=1.0, sway=1.0, pant=0.0, jaw='mount_jaw'):
    b = rider(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height

    def pose(f):
        inhale = breath * wave(f, n, 2)
        shift = sway * wave(f, n, 1)
        nod = wave(f, n, 1, 0.3)
        ch = m.stance()
        ch.update(m.body(0.5 * nod, 1.0 * shift, 0.6 * sway * wave(f, n, 1, 0.15),
                         at=V(0.01 * h * shift, 0, 0.004 * h * (inhale + 1))))
        if m.raised:
            ch.update(m.held_up(m.raised, 1 + 0.05 * wave(f, n, 1, 0.6)))
        ch['mount_neck'] = V(2.5 * nod - 1.0 * inhale, 0, 2.0 * sway * wave(f, n, 1, 0.1))
        ch['mount_head'] = V(1.5 * wave(f, n, 2, 0.4), 0, 4.0 * wave(f, n, 1, 0.45))
        if 'mount_tail' in rig.bones:
            ch['mount_tail'] = V(2.0 * inhale, 6.0 * wave(f, n, 2, 0.2), 0)
        if pant and jaw in rig.bones:
            ch[jaw] = hinged(rig, jaw, pant * wave(f, n, 4))
        if b is None:
            return ch
        ch['hips'] = V(-0.5 * nod, -0.8 * shift, 0)
        ch['spine'] = V(-1.4 * inhale, 1.0 * shift, -1.2 * sway * wave(f, n, 1, 0.12))
        ch['head'] = V(1.2 * inhale, -0.5 * shift, 3.0 * wave(f, n, 1, 0.3))
        if 'cape' in rig.bones:
            ch['cape'] = V(1.2 * breath * wave(f, n, 2, -0.1), -1.0 * shift, 0)
        ch.update(b.arm(hand, b.wrist(hand, 0, 0, 0.03 * inhale), b.tip(2.5 * breath * wave(f, n, 2, 0.15))))
        ch.update(b.arm(b.off, b.wrist(b.off, 0, -0.04 * nod, 0.02 * inhale - 0.02 * nod)))
        return ch

    return Clip(n, pose, loop=True)


@style('move', 'gallop')
def gallop(rig, hand='r', seconds=16 / 30, stride=0.55, fold=1.0, bob=1.0, bound=0.0, lean=10.0, carry=8.0,
            tail=16.0):
    b = rider(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    duty = round(n * min(0.36, min(m.reach.values()) * (0.75 + stride * 0.4) / HEX_SPACING)) / n
    lead = 0.08 * (1 - 0.6 * bound)
    lands = {'hind_l': 0.75, 'hind_r': 0.75 + lead, 'fore_l': 0.37, 'fore_r': 0.37 + lead}

    def leg_at(leg, f):
        u = ((f - round(n * lands[leg])) % n) / n
        reach = HEX_SPACING * duty / 2
        fore = leg.startswith('fore')
        if u < duty:
            return V(0, -reach + HEX_SPACING * u, m.lift(leg, 0)), 0
        k = (u - duty) / (1 - duty)
        y = reach * (1 - 2 * EASES['smooth'](k)) + 0.12 * reach * math.sin(math.tau * k)
        high = (0.36 if fore else 0.24) * fold * m.reach[leg]
        z = high * math.sin(math.pi * k) ** 0.85
        flip = (82 if fore else 58) * fold
        pitch = flip * math.sin(math.pi * min(1.0, k / 0.75)) - 14 * math.sin(math.pi * max(0.0, (k - 0.75) / 0.25))
        return V(0, y, z + max(0.0, m.lift(leg, pitch))), pitch

    def pose(f):
        u = (f % n) / n
        rock = math.cos(math.tau * (u - 0.56))
        rise = math.cos(math.tau * (u - 0.25))
        ch = {}
        for leg in m.legs:
            at, pitch = leg_at(leg, f)
            at.y += m.top[leg].y - m.fetlock[leg].y
            ch.update(m.foot(leg, at, pitch))
        crouch = (0.06 + 0.04 * bound) * h
        pitch = (4 + 3 * bound) * rock
        ch.update(m.body(pitch, 0, 1.5 * math.sin(math.tau * (u - 0.4)),
                         at=V(0, 0, -crouch + (0.035 + 0.01 * bound) * h * bob * rise)))
        support(rig, ch, 'mount_body', [(f'mount_{leg}', ch[f'mount_{leg}_at']) for leg in m.legs])
        ch['mount_neck'] = V(7 * rock - 4, 0, 0)
        ch['mount_head'] = V(-4 * rock + 3, 0, 0)
        if 'mount_tail' in rig.bones:
            ch['mount_tail'] = V(tail - pitch + 5 * math.cos(math.tau * (u - 0.1)), 5 * math.sin(math.tau * u), 0)
        if b is None:
            return ch
        ch['hips'] = V(-2.5 * rock, 0, 0)
        ch['spine'] = V(lean - 4 * rock + 2.5 * rise, 1.5 * rise, 0)
        ch['head'] = V(-0.6 * lean - 1.5 * rock, 0, 0)
        if 'cape' in rig.bones:
            ch['cape'] = V(18 + 6 * math.cos(math.tau * (u - 0.2)), 2 * math.sin(math.tau * u), 0)
        ch.update(b.arm(hand, b.wrist(hand, 0.02, -0.04, 0.05 + 0.03 * rise), b.tip(carry + 4 * rock)))
        ch.update(b.arm(b.off, b.wrist(b.off, 0, -0.06 - 0.05 * rock, 0.02 - 0.03 * rock)))
        return ch

    return Clip(n, pose, loop=True)


def mount_grounded(rig, m, pose):
    lower = {leg: [chain[1], chain[2]] for leg, chain in m.legs.items()}
    tail = [b for b in rig.bones if b.startswith('mount_tail')]
    held = {b for s in ('l', 'r') for b in LIMBS[f'arm_{s}']}
    below = {b for bones in lower.values() for b in bones}
    trunk = [b for b in rig.bones if b not in ('root', *tail, *held, *below, *rig.mount.free)]

    def lifted(frame):
        ch = pose(frame)
        for _ in range(8):
            for leg, bones in lower.items():
                key = f'mount_{leg}_at'
                for _ in range(4):
                    low = rig.lowest(ch, bones) if key in ch else 0.0
                    if low >= -TOUCH:
                        break
                    ch[key] = Vector(ch[key]) + V(0, 0, -low + TOUCH)
            for bone in tail[:1]:
                for _ in range(12):
                    if rig.lowest(ch, tail) >= -TOUCH:
                        break
                    ch[bone] = Vector(ch.get(bone, (0, 0, 0))) + V(4, 0, 0)
            low = min(rig.lowest(ch, trunk), *(rig.lowest(ch, bones) for bones in lower.values()))
            if low >= -TOUCH:
                break
            ch['mount_body_at'] = Vector(ch.get('mount_body_at', (0, 0, 0))) + V(0, 0, -low + TOUCH)
        return ch

    return lifted


def spear_clip(rig, hand, seconds, strike, charge):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m, legs=charge))

    def spear(at, axis, elbow):
        aim = b.rig.aim(hand, b.out(*axis), b.out(1, 0, 0))
        return b.arm(hand, b.near(*at), aim, elbow, world=1.0)

    if charge:
        hind = sum((m.fetlock[leg] for leg in m.hind), Vector()) / len(m.hind) + V(0, 0, 0.15 * m.height)
        rising = {}
        for i, leg in enumerate(m.fore):
            rising.update(m.foot(leg, V(0, -0.05 * m.height, (0.22 + 0.06 * i) * m.height), 60 + 15 * i))
        for leg in m.hind:
            rising.update(m.planted(leg))
        k.key(0, **rising, **m.body(-7, 0, 0, at=V(0, 0.02, 0), about=hind), mount_neck=V(-10, 0, 4),
              mount_head=V(6, 0, 0), mount_tail=V(6, 0, 0))
        k.key(0, **spear((0.25, 0.2, 0.92), (0.2, -0.38, -0.9), (0.8, 0.4, 0.5)), spine=V(-9, 0, b.yaw(14)),
              hips=V(-3, 0, b.yaw(5)), head=V(6, 0, b.yaw(-6)), cape=V(-4, 0, 0), **b.arm(off, b.wrist(off, 0.0, 0.06, 0.06)))
        k.key(2, 'in', **spear((0.27, 0.0, 0.6), (0.24, -0.42, -0.88), (0.8, 0.4, 0.2)), spine=V(-2, 0, b.yaw(8)))
        k.key(strike, 'in', **{c: v for leg in m.fore for c, v in m.planted(leg).items()},
              **m.body(4, 0, 0, at=V(0, -0.015, -0.03)), mount_neck=V(6, 0, 14), mount_head=V(-4, 0, 0),
              mount_tail=V(14, 0, 0))
        k.key(strike, 'in', **spear((0.38, -0.5, -0.4), (0.3, -0.42, -0.86), (0.6, 0.4, -0.3)),
              spine=V(20, 0, b.yaw(-10)), hips=V(5, 0, b.yaw(-5)), head=V(-10, 0, b.yaw(8)), cape=V(14, 0, 0),
              **b.arm(off, b.wrist(off, 0.0, 0.1, -0.02)))
        k.key(strike + 4, 'out', **spear((0.38, -0.46, -0.37), (0.3, -0.43, -0.85), (0.6, 0.4, -0.3)),
              **m.body(3, 0, 0, at=V(0, -0.01, -0.025)), spine=V(18, 0, b.yaw(-9)))
    else:
        k.key(0, **spear((0.3, 0.33, 0.55), (0.08, -0.83, -0.56), (0.8, 0.4, 0.4)),
              spine=V(-6, 0, b.yaw(12)), hips=V(-2, 0, b.yaw(4)), head=V(6, 0, b.yaw(-6)), cape=V(-2, 0, 0),
              mount_neck=V(-3, 0, 0), **b.arm(off, b.wrist(off, 0.0, 0.04, 0.03)))
        k.key(1, 'in', **spear((0.31, 0.28, 0.42), (0.1, -0.86, -0.51), (0.8, 0.4, 0.3)), spine=V(-3, 0, b.yaw(8)))
        k.key(strike, 'in', **spear((0.27, -0.56, -0.15), (0.1, -0.88, -0.46), (0.6, 0.4, -0.3)),
              spine=V(16, 0, b.yaw(-8)), hips=V(3, 0, b.yaw(-4)), head=V(-6, 0, b.yaw(6)), cape=V(10, 0, 0),
              mount_neck=V(-6, 0, 4), mount_head=V(-5, 0, 0), mount_tail=V(8, 0, 0),
              **b.arm(off, b.wrist(off, 0.0, 0.08, 0.0)))
        k.key(strike + 2, 'out', **spear((0.29, -0.49, -0.23), (0.13, -0.81, -0.55), (0.6, 0.4, -0.3)),
              spine=V(14, 0, b.yaw(-7)))
    recover = ((0.36, -0.28, -0.28), (0.28, -0.6, -0.75)) if charge else ((0.25, 0.18, -0.16), (0.04, -0.93, -0.36))
    k.key(strike + (6 if charge else 5), 'smooth', **spear(*recover, (0.8, 0.4, 0.1)),
          spine=V(5, 0, b.yaw(-2)))
    k.key(strike + (10 if charge else 9), 'smooth', **spear((0.15, 0.6, -0.25), (-0.1, -0.99, 0.05), (0.8, 0.4, -0.3)),
          spine=V(2, 0, b.yaw(-1)))
    k.key(strike + (14 if charge else 12), 'smooth', **spear((0.1, 0.4, -0.15), (-0.05, -0.6, 0.8), (0.8, 0.4, -0.3)))
    k.key(n, **seated(b, m, legs=charge))
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height' if charge else 'strike': strike})


@style('attack', 'spear')
def spear_thrust(rig, hand='r', seconds=0.6):
    return spear_clip(rig, hand, seconds, BLOW, False)


@style('cast', 'spear')
def spear_charge(rig, hand='r', seconds=0.7, height=4):
    return spear_clip(rig, hand, seconds, height, True)


@style('attack', 'cut')
def cut(rig, hand='r', seconds=0.55, out=1.0, across=0.0, early=0.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m, legs=False))

    def blow(theta, at, elbow, yaw, inward=0.0):
        aim, face = arc(theta, b.yaw(yaw * out - inward))
        return b.arm(hand, b.near(*at), b.rig.aim(hand, aim, face), elbow, world=1.0)

    k.key(0, **blow(-40, (0.2 * out, 0.3, 0.7), (0.8, 0.3, 0.2), 30), spine=V(-6, 0, b.yaw(16)),
          hips=V(-2, 0, b.yaw(5)), head=V(4, 0, b.yaw(-8)), cape=V(-4, 0, 0), mount_neck=V(-4, 0, 0),
          **b.arm(off, b.wrist(off, 0.0, 0.04, 0.03)))
    k.key(1, 'in', **blow(20, (0.25 * out, 0.1, 0.8), (0.8, 0.3, 0.1), 25), spine=V(-2, 0, b.yaw(8)))
    k.key(2, 'in', **blow(75 + early, (0.32 * out, -0.08, 0.5), (0.7, 0.4, -0.2), 20, across),
          spine=V(6, 0, b.yaw(-2)))
    k.key(BLOW, 'in', **blow(135, (0.45 * out, -0.1, -0.2), (0.6, 0.4, -0.4), 20), spine=V(14, 0, b.yaw(-8)),
          hips=V(3, 0, b.yaw(-4)), head=V(-6, 0, b.yaw(6)), cape=V(10, 0, 0), mount_neck=V(-8, 0, 5),
          mount_head=V(-6, 0, 0), mount_tail=V(8, 0, 0), **b.arm(off, b.wrist(off, 0.0, 0.08, 0.0)))
    k.key(BLOW + 2, 'out', **blow(128, (0.45 * out, -0.02, -0.15), (0.6, 0.4, -0.4), 20), spine=V(12, 0, b.yaw(-7)))
    k.key(BLOW + 7, 'smooth', **blow(30, (0.3 * out, 0.25, 0.4), (0.7, 0.4, -0.3), 15), spine=V(4, 0, b.yaw(-2)))
    k.key(n, **seated(b, m, legs=False))
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


def hinged(rig, bone, degrees):
    _, head, tail = rig.bones[bone]
    along = rig.joint(tail) - rig.joint(head)
    axis = along.cross(V(0, 0, 1)).normalized()
    if axis.x < 0:
        axis = -axis
    e = Quaternion(axis, math.radians(degrees)).to_euler('XYZ')
    return V(*(math.degrees(a) for a in e))


@style('cast', 'bite')
def bite(rig, hand='r', seconds=0.7, height=4, jaw='mount_jaw'):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    opened = {jaw: hinged(rig, jaw, 16)} if jaw in rig.bones else {}
    shut = {jaw: hinged(rig, jaw, -36)} if jaw in rig.bones else {}
    k.key(0, **m.body(-3, 0, 0, at=V(0, 0.03, -0.02)), mount_neck=V(-14, 0, -8), mount_head=V(-10, 0, 0), **opened,
          spine=V(-6, 0, b.yaw(-6)), head=V(4, 0, 0), **b.arm(hand, b.wrist(hand, 0.04, 0.04, 0.06), b.tip(-8)),
          **b.arm(off, b.wrist(off, 0.0, 0.08, 0.06)))
    k.key(height, 'in', **m.body(4, 0, 0, at=V(0, -0.03, -0.03)), mount_neck=V(16, 0, 14), mount_head=V(6, 0, 6),
          **shut, spine=V(-10, 0, b.yaw(4)), head=V(-6, 0, b.yaw(8)), mount_tail=V(10, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0.08, 0.1), b.tip(-14)), **b.arm(off, b.wrist(off, 0.0, -0.08, -0.02)))
    k.key(height + 3, 'out', mount_head=V(4, 10, 0), mount_neck=V(14, 0, 18))
    k.key(height + 6, 'smooth', mount_head=V(5, -8, 4), mount_neck=V(13, 0, 10), **m.body(3, 0, 0, at=V(0, -0.025, -0.025)))
    k.key(n, **seated(b, m))
    return Clip(n, k, marks={'height': height})


@style('stun', 'reel')
def reel(rig, hand='r', seconds=1.2, droop=1.0, low=0.0):
    b = rider(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)

    def pose(f):
        sway = wave(f, n, 1)
        bob = wave(f, n, 1, 0.25)
        ch = m.stance(legs=False)
        if m.raised:
            ch.update(m.planted(m.raised))
        ch['mount_neck'] = V(16 * droop + 3 * bob, 0, 9 * sway)
        ch['mount_head'] = V(10 * droop + 4 * wave(f, n, 2, 0.2), 6 * wave(f, n, 1, 0.35), 4 * wave(f, n, 1, 0.2))
        if 'mount_tail' in rig.bones:
            ch['mount_tail'] = V(-3, 3 * wave(f, n, 1, 0.1), 0)
        if b is None:
            return ch
        off = b.off
        ch['hips'] = V(2 + 1.5 * bob, -2.5 * sway, 2 * bob)
        ch['spine'] = V(12 + 3 * wave(f, n, 2, 0.2), 4 * wave(f, n, 1, 0.1), 4 * bob)
        ch['head'] = V(16 + 6 * wave(f, n, 1, 0.1), 9 * wave(f, n, 1, 0.35), 5 * wave(f, n, 1, 0.2))
        if 'cape' in rig.bones:
            ch['cape'] = V(-2 + 2 * wave(f, n, 1, -0.1), -3 * sway, 0)
        slack = turned(V(0.45, 0.3, 0.84), (0, 0, 5 * sway))
        at = b.wrist(hand, 0.06, 0.04, -0.12 * droop) + V(0, 0, 0.01 * wave(f, n, 1, 0.3))
        aim = b.aim(slack, (-0.3, -1, 0))
        if low:
            hanging_ = turned(V(0.4, -0.25, -0.88), (0, 0, 5 * sway))
            at = at.lerp(b.near(0.25, -0.1, -0.6) + V(0, 0, 0.01 * wave(f, n, 1, 0.3)), low)
            aim = aim.slerp(b.aim(hanging_, (0.3, -1, 0)), low)
        ch.update(b.arm(hand, at, aim))
        ch.update(b.arm(off, b.wrist(off, 0.02, 0.06, -0.12 * droop), b.tip(10 * droop + 4 * sway)))
        return ch

    return Clip(n, pose, loop=True)


@style('death', 'fall')
def fall(rig, hand='r', seconds=0.5, roll=1.0):
    b = rider(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    k = Keys(lag={'head': 1, 'cape': 1, 'mount_head': 1, 'mount_tail': 1})
    k.key(0, **seated(b, m))

    def fold(body, leg):
        return m.folded(leg, rig.solve(body)[m.legs[leg][0]].at)

    def riding(make):
        return {} if b is None else make(b, b.off)

    k.key(2, 'out', **m.body(-3, 0, 0, at=V(0, 0.01, 0.0)), mount_neck=V(-12, 0, 0), mount_head=V(-8, 0, 0),
          **riding(lambda b, off: dict(spine=V(-14, 0, b.yaw(6)), head=V(-12, 0, 0),
                                       **b.arm(hand, b.wrist(hand, 0.1, 0.05, 0.06)),
                                       **b.arm(off, b.wrist(off, 0.1, 0.05, 0.05)))))
    hind = sum((m.fetlock[leg] for leg in m.hind), Vector()) / len(m.hind) + V(0, 0, 0.2 * h)
    body = m.body(22, 0, 0, at=V(0, 0.06 * h, -0.06 * h), about=hind)
    knelt = dict(body)
    for leg in m.fore:
        knelt.update(fold(body, leg))
    for leg in m.hind:
        knelt.update(m.planted(leg))
    k.key(7, 'in', **knelt, mount_neck=V(-14, 0, 40 * roll), mount_head=V(4, 0, 0),
          **riding(lambda b, off: dict(spine=V(8, 0, 0), head=V(10, 0, 0),
                                       **b.arm(hand, b.wrist(hand, 0.15, -0.1, -0.2)),
                                       **b.arm(off, b.wrist(off, 0.1, 0.0, -0.15)))))
    body = m.body(3, 7 * roll, 0, at=V(0, 0.02 * h, -0.5 * h))
    down = dict(body)
    for leg in m.legs:
        down.update(fold(body, leg))
    k.key(n, 'out', **down, mount_neck=V(14, 0, 50 * roll), mount_head=V(24, 0, 12 * roll), mount_tail=V(10, 0, 0),
          **riding(lambda b, off: dict(spine=V(38, b.side * 4, 0), hips=V(6, 0, 0), head=V(24, b.side * 8, 0),
                                       cape=V(-10, 0, 0))))
    if b is not None:
        off = b.off
        seat = rig.solve(body)[rig.seat]
        shoulder = b.rig.joint(f'shoulder_{hand}')
        rest = V(shoulder.x * 1.5, shoulder.y - 0.3, 0.3)
        at = seat.head + seat.turn.inverted() @ (rest - seat.at)
        held = rig.held(hand)
        reach = (held[1] - b.rest[f'hand_{hand}_at']).length if held else 0.3
        slope = math.asin(min(0.9, 0.24 / max(reach, 0.3)))
        lay = b.aim((0.1, math.cos(slope), -math.sin(slope)), (1, 0, 0))
        k.key(n, 'out', **b.arm(hand, at, lay, (0.6, 0.4, 0.3), world=1.0))
        k.key(n, 'out', **b.arm(off, b.wrist(off, 0.05, -0.1, -0.4), b.tip(30)))
    return Clip(n, mount_grounded(rig, m, k))


@style('victory', 'rear')
def rear(rig, hand='r', seconds=1.2, rear=1.0, out=0.08):
    b = rider(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    hind = sum((m.fetlock[leg] for leg in m.hind), Vector()) / len(m.hind) + V(0, 0, 0.15 * h)

    def up(theta, height):
        if b is None:
            return {}
        aim, _ = arc(theta)
        return b.arm(hand, b.near(out, -0.05, height), b.rig.aim(hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))

    def riding(make):
        return {} if b is None else make(b, b.off)

    def merged(*parts, **channels):
        out = {}
        for p in parts:
            out.update(p)
        out.update(channels)
        return out

    planted = merged(*(m.planted(leg) for leg in m.legs))
    k.key(4, **merged(planted, m.body(-4 * rear, 0, 0, at=V(0, 0.02, -0.03 * h), about=hind)),
          mount_neck=V(-6, 0, 0),
          **riding(lambda b, off: dict(spine=V(6, 0, 0), **b.arm(hand, b.wrist(hand, 0.02, 0.02, -0.06), b.tip(-6)))))
    pawing = merged(*(m.foot(leg, V(0, -0.12 * h + 0.06 * h * i, 0.5 * h + 0.06 * h * i), 95)
                      for i, leg in enumerate(m.fore)))
    k.key(12, 'out', **merged(pawing, m.body(-24 * rear, 0, 0, at=V(0, 0.02, 0.0), about=hind)), mount_neck=V(14, 0, 0),
          mount_head=V(10, 0, 0), mount_tail=V(10, 0, 0),
          **riding(lambda b, off: dict(spine=V(22 * rear, 0, b.yaw(3)), hips=V(4, 0, 0), head=V(-8, 0, 0),
                                       cape=V(10, 0, 0), **up(-10, 0.98), **b.arm(off, b.wrist(off, 0.0, -0.1, 0.06)))))
    pawing = merged(*(m.foot(leg, V(0, -0.06 * h - 0.06 * h * i, 0.45 * h - 0.05 * h * i), 70)
                      for i, leg in enumerate(m.fore)))
    k.key(17, **merged(pawing, m.body(-20 * rear, 0, 0, at=V(0, 0.02, 0.0), about=hind)),
          **riding(lambda b, off: dict(spine=V(18 * rear, 0, b.yaw(2)))))
    k.key(24, 'in', **merged(*(m.planted(leg) for leg in m.fore), m.body(2, 0, 0, at=V(0, 0, -0.02 * h))),
          mount_neck=V(4, 0, 0), mount_head=V(0, 0, 0),
          **riding(lambda b, off: dict(spine=V(-2, 0, b.yaw(2)), hips=V(0, 0, 0), **up(2, 0.94))))
    proud = m.stance()
    proud.update(mount_neck=V(-6, 0, 0), mount_head=V(6, 0, 0), mount_tail=V(4, 0, 0))
    k.key(n, **proud,
          **riding(lambda b, off: dict(spine=V(-5, 0, b.yaw(2)), head=V(-8, 0, 0), cape=V(2, 0, 0), **up(0, 0.95),
                                       **b.arm(off, b.wrist(off, 0.0, -0.04, 0.04)))))
    return Clip(n, mount_grounded(rig, m, k))


def together(*parts, **channels):
    out = {}
    for part in parts:
        out.update(part)
    out.update(channels)
    return out


def hoof(m, leg, dy, dz, pitch):
    r = m.reach[leg]
    return m.foot(leg, V(0, dy * r, dz * r + max(0.0, m.lift(leg, pitch))), pitch)


def haunches(m):
    return sum((m.fetlock[leg] for leg in m.hind), Vector()) / len(m.hind) + V(0, 0, 0.15 * m.height)


@style('cast', 'charge')
def charge(rig, hand='r', seconds=0.7, height=4, stretch=1.0, out=16.0, wide=0.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    hind = haunches(m)

    def blade(theta, at, elbow, yaw=0.0, flat=False):
        aim, face = arc(theta, b.yaw(yaw))
        if flat:
            face = b.out(1, 0, 0)
        return b.arm(hand, b.near(*at), b.rig.aim(hand, aim, face), elbow, world=1.0)

    gathered = together(*(m.planted(leg, -0.12 * m.reach[leg]) for leg in m.hind),
                        *(hoof(m, leg, -0.08, 0.3 + 0.08 * i, 70 + 15 * i) for i, leg in enumerate(m.fore)))
    k.key(0, **gathered, **m.body(-7, 0, 0, at=V(0, 0.03, -0.02 * h), about=hind), mount_neck=V(-4, 0, 0),
          mount_head=V(6, 0, 0), mount_tail=V(4, 0, 0))
    k.key(0, **blade(-30, (0.15 + wide, 0.2, 0.85), (0.8, 0.3, 0.2), 10), spine=V(5, 0, b.yaw(12)), hips=V(-2, 0, b.yaw(4)),
          head=V(-4, 0, b.yaw(-6)), cape=V(8, 0, 0), **b.arm(off, b.wrist(off, 0.0, 0.04, 0.05)))
    stretched = together(*(hoof(m, leg, -0.4 * stretch + 0.08 * i, 0.22, -12) for i, leg in enumerate(m.fore)),
                         *(hoof(m, leg, 0.38 * stretch - 0.06 * i, 0.2, 60) for i, leg in enumerate(m.hind)))
    k.key(2, 'out', **stretched, **m.body(1, 0, 1.5, at=V(0, -0.01, 0.07 * h)), mount_neck=V(0, 0, 0),
          mount_head=V(-3, 0, 0), mount_tail=V(16, 0, 0))
    k.key(2, 'in', **blade(50, (0.25 + wide, -0.1, 0.6), (0.8, 0.3, 0.0), 12), spine=V(14, 0, b.yaw(4)), hips=V(2, 0, 0),
          head=V(-10, 0, 0), cape=V(22, 0, 0), **b.arm(off, b.wrist(off, 0.0, -0.08, 0.0)))
    landing = together(*(m.planted(leg, (-0.28 * stretch + 0.12 * i) * m.reach[leg], -8) for i, leg in enumerate(m.fore)),
                       *(hoof(m, leg, 0.3 * stretch - 0.06 * i, 0.26, 85) for i, leg in enumerate(m.hind)))
    k.key(height, 'in', **landing, **m.body(5, 0, 0, at=V(0, 0.0, -0.02 * h)), mount_neck=V(3, 0, 4),
          mount_head=V(-4, 0, 0), mount_tail=V(14, 0, 0))
    k.key(height, 'in', **blade(102, (0.28, -0.34, 0.05), (0.7, 0.4, -0.2), out, True), spine=V(20, 0, b.yaw(-6)),
          hips=V(4, 0, b.yaw(-3)), head=V(-12, 0, b.yaw(4)), cape=V(26, 0, 0),
          **b.arm(off, b.wrist(off, 0.0, -0.1, -0.02)))
    k.key(height + 2, 'out', **blade(108, (0.3, -0.32, 0.0), (0.7, 0.4, -0.2), out, True), spine=V(18, 0, b.yaw(-5)))
    under = together(*(m.planted(leg, -0.08 * m.reach[leg]) for leg in m.fore),
                     *(m.planted(leg, -0.14 * m.reach[leg]) for leg in m.hind))
    k.key(height + 4, 'out', **under, **m.body(-3, 0, 0, at=V(0, 0.01, -0.03 * h), about=hind),
          mount_neck=V(-6, 0, 0), mount_head=V(4, 0, 0), mount_tail=V(8, 0, 0))
    k.key(height + 9, 'smooth', **blade(20, (0.25 + wide, 0.1, 0.55), (0.8, 0.3, 0.0), 8), spine=V(4, 0, b.yaw(2)),
          head=V(-3, 0, 0), cape=V(8, 0, 0))
    k.key(n, **seated(b, m))
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, mount_grounded(rig, m, k), marks={'height': height, 'off': 1})


@style('cast', 'leap')
def leap(rig, hand='r', seconds=0.8, height=4, spring=1.0, out=1.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    hind = haunches(m)

    def blow(theta, at, elbow, yaw):
        aim, face = arc(theta, b.yaw(yaw * out))
        return b.arm(hand, b.near(at[0] * out, at[1], at[2]), b.rig.aim(hand, aim, face), elbow, world=1.0)

    crouched = together(*(m.planted(leg, -0.1 * m.reach[leg], -6) for leg in m.hind),
                        *(hoof(m, leg, 0.0, 0.42 + 0.06 * i, 100) for i, leg in enumerate(m.fore)))
    k.key(0, **crouched, **m.body(-12, 0, 0, at=V(0, 0.04, -0.06 * h), about=hind), mount_neck=V(6, 0, 0),
          mount_head=V(6, 0, 0), mount_tail=V(-4, 0, 0))
    k.key(0, **blow(-55, (0.32, 0.28, 0.7), (0.8, 0.3, 0.2), 25), spine=V(-4, 0, b.yaw(16)), hips=V(-3, 0, b.yaw(5)),
          head=V(6, 0, b.yaw(-8)), cape=V(-4, 0, 0), **b.arm(off, b.wrist(off, 0.0, 0.06, 0.06)))
    flying = together(*(hoof(m, leg, -0.1, 0.5 + 0.05 * i, 105) for i, leg in enumerate(m.fore)),
                      *(hoof(m, leg, 0.35 + 0.05 * i, 0.3, 60) for i, leg in enumerate(m.hind)))
    k.key(2, 'out', **flying, **m.body(-4, 0, 0, at=V(0, -0.02, 0.18 * spring * h)), mount_neck=V(0, 0, 0),
          mount_head=V(2, 0, 0), mount_tail=V(14, 0, 0))
    k.key(2, 'in', **blow(10, (0.3, 0.05, 0.92), (0.8, 0.3, 0.1), 22), spine=V(4, 0, b.yaw(8)), hips=V(0, 0, b.yaw(2)),
          head=V(-2, 0, 0), cape=V(14, 0, 0))
    k.key(height - 1, 'in', **blow(80, (0.32, -0.15, 0.5), (0.7, 0.4, -0.2), 20), spine=V(14, 0, b.yaw(-2)))
    crash = together(*(m.planted(leg, (-0.18 + 0.08 * i) * m.reach[leg], -10) for i, leg in enumerate(m.fore)),
                     *(hoof(m, leg, 0.25, 0.22, 70) for leg in m.hind))
    k.key(height, 'in', **crash, **m.body(5, 0, 0, at=V(0, 0.0, -0.05 * h)), mount_neck=V(-4, 0, 4),
          mount_head=V(-2, 0, 0), mount_tail=V(16, 0, 0))
    k.key(height, 'in', **blow(140, (0.45, -0.15, -0.3), (0.6, 0.4, -0.4), 20), spine=V(24, 0, b.yaw(-10)),
          hips=V(5, 0, b.yaw(-4)), head=V(-12, 0, b.yaw(6)), cape=V(16, 0, 0),
          **b.arm(off, b.wrist(off, 0.0, 0.1, -0.04)))
    k.key(height + 2, 'out', **blow(132, (0.45, -0.08, -0.25), (0.6, 0.4, -0.4), 20), spine=V(21, 0, b.yaw(-9)))
    landed = together(*(m.planted(leg, -0.06 * m.reach[leg]) for leg in m.fore),
                      *(m.planted(leg, -0.1 * m.reach[leg]) for leg in m.hind))
    k.key(height + 5, 'out', **landed, **m.body(3, 0, 0, at=V(0, -0.01, -0.03 * h)), mount_neck=V(2, 0, 2),
          mount_head=V(2, 0, 0), mount_tail=V(6, 0, 0))
    k.key(height + 10, 'smooth', **blow(35, (0.3, 0.25, 0.4), (0.7, 0.4, -0.3), 15), spine=V(5, 0, b.yaw(-2)),
          head=V(-2, 0, 0), cape=V(4, 0, 0))
    k.key(n, **seated(b, m))
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, mount_grounded(rig, m, k), marks={'height': height, 'off': 1})


@style('attack', 'trample')
def trample(rig, hand='r', seconds=0.6, rear=1.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    hind = haunches(m)
    pawing = together(*(m.planted(leg, -0.04 * m.reach[leg]) for leg in m.hind),
                      *(hoof(m, leg, -0.12 + 0.08 * i, (0.55 + 0.08 * i) * rear, 100) for i, leg in enumerate(m.fore)))
    k.key(0, **pawing, **m.body(-14 * rear, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(10 * rear, 0, 0),
          mount_head=V(6, 0, 0), mount_tail=V(6, 0, 0))
    k.key(0, spine=V(10 * rear, 0, 0), hips=V(3, 0, 0), head=V(-6, 0, 0), cape=V(10, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.02, 0.0, 0.04)), **b.arm(off, b.wrist(off, 0.0, 0.04, 0.08)))
    striking = together(*(hoof(m, leg, -0.3 + 0.06 * i, (0.25 + 0.04 * i) * rear, 40) for i, leg in enumerate(m.fore)))
    k.key(2, 'in', **striking, **m.body(-5 * rear, 0, 0, at=V(0, 0.01, 0.0), about=hind), mount_neck=V(6, 0, 0))
    struck = together(*(m.planted(leg, (-0.3 + 0.08 * i) * m.reach[leg], -8) for i, leg in enumerate(m.fore)))
    k.key(BLOW, 'in', **struck, **m.body(5, 0, 0, at=V(0, -0.02, -0.03 * h)), mount_neck=V(12, 0, 0),
          mount_head=V(8, 0, 0), mount_tail=V(10, 0, 0))
    k.key(BLOW, 'in', spine=V(-4, 0, 0), hips=V(-2, 0, 0), head=V(6, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.02, 0.0, 0.0)), **b.arm(off, b.wrist(off, 0.0, -0.08, -0.03)))
    k.key(BLOW + 2, 'out', **m.body(3, 0, 0, at=V(0, -0.015, -0.02 * h)), mount_neck=V(9, 0, 0), spine=V(-2, 0, 0))
    k.key(BLOW + 8, 'smooth', **together(*(m.planted(leg, -0.06 * m.reach[leg]) for leg in m.fore)),
          **m.body(0, 0, 0), mount_neck=V(2, 0, 0), mount_head=V(2, 0, 0), spine=V(1, 0, 0))
    k.key(n, **seated(b, m))
    return Clip(n, mount_grounded(rig, m, k), marks={'strike': BLOW})


@style('cast', 'sound')
def sound(rig, hand='l', seconds=0.8, height=5, rear=1.0, lift=0.0):
    if 'mouth' not in rig.joints or 'mouthpiece' not in rig.joints:
        raise RuntimeError('the sound style needs the joints "mouth" and "mouthpiece" marked')
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    off = b.off
    mouth, piece, wrist = rig.joint('mouth'), rig.joint('mouthpiece'), rig.joint(f'wrist_{hand}')
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    hind = haunches(m)
    k.key(2, **m.body(-2 * rear, 0, 0, at=V(0, 0.01, -0.01 * h), about=hind), spine=V(5, 0, 0), head=V(5, 0, 0),
          cape=V(-2, 0, 0), **b.arm(off, b.wrist(off, 0.0, 0.03, 0.02)))
    rising = together(*(m.planted(leg) for leg in m.hind),
                      *(hoof(m, leg, -0.1 + 0.06 * i, (0.36 + 0.08 * i) * rear, 85 + 10 * i) for i, leg in enumerate(m.fore)))
    k.key(height, 'out', **rising, **m.body(-10 * rear, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-4, 0, 0),
          mount_head=V(-8, 0, 0), mount_tail=V(8, 0, 0), hips=V(-2, 0, 0), spine=V(10 * rear - 9, 0, b.yaw(-4)),
          head=V(-14, 0, b.yaw(-6)), cape=V(6, 0, 0), **b.arm(off, b.wrist(off, 0.0, -0.06, 0.04)))
    k.key(n - 9, **m.body(-8 * rear, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(8 * rear - 8, 0, b.yaw(-3)),
          head=V(-12, 0, b.yaw(-5)), cape=V(3, 0, 0))
    k.key(n - 5, 'in', **together(*(m.planted(leg) for leg in m.fore)), **m.body(2, 0, 0, at=V(0, 0.0, -0.015 * h)),
          mount_neck=V(4, 0, 0), mount_head=V(2, 0, 0), mount_tail=V(4, 0, 0), spine=V(2, 0, 0), head=V(-4, 0, 0))
    k.key(n, **seated(b, m))
    at_lips = Keys().key(1, u=0.0).key(height, 'out', u=1.0).key(n - 7, u=1.0).key(n, 'smooth', u=0.0)
    lifted = turn_of((-lift, 0, 0))
    kept = mount_grounded(rig, m, k)

    def pose(f):
        ch = kept(f)
        u = at_lips.value('u', f)
        if u > 0:
            motions = rig.solve(ch)
            chest, head, seat = motions['spine'], motions['head'], motions[rig.seat]
            sounding = head.turn @ lifted
            at = chest(wrist).lerp(head(mouth) - sounding @ (piece - wrist), u)
            back = seat.turn.inverted()
            ch[f'hand_{hand}_at'] = seat.head + back @ (at - seat.at)
            ch[f'hand_{hand}_aim'] = back @ chest.turn.slerp(sounding, u)
            ch[f'hand_{hand}_world'] = 1.0
            ch[f'elbow_{hand}'] = back @ (chest.turn @ b.rest[f'elbow_{hand}'])
        return ch

    return Clip(n, pose, marks={'height': height})


def haunches_point(m):
    return sum((m.fetlock[leg] for leg in m.hind), Vector()) / len(m.hind) + V(0, 0, 0.15 * m.height)


@style('attack', 'maul')
def maul(rig, seconds=0.53, reach=1.0, leap=1.0, heavy=1.0, jaw='mount_jaw'):
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    g = heavy
    k = Keys(lag={'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(None, m))
    opened = {jaw: hinged(rig, jaw, 14)} if jaw in rig.bones else {}
    shut = {jaw: hinged(rig, jaw, -36)} if jaw in rig.bones else {}
    hind = haunches_point(m)
    planted = together(*(m.planted(leg) for leg in m.legs))

    def sprung(lift, ahead):
        return together(*(m.foot(leg, V(0, -ahead * h, (lift + 0.04 * i) * h), (55 + 10 * i) * leap)
                          for i, leg in enumerate(m.fore)))

    k.key(0, **planted, **m.body(-5 * g, 0, 0, at=V(0, 0.06 * h * reach, -0.05 * h), about=hind),
          mount_neck=V(-14 * g, 0, 0), mount_head=V(-10 * g, 0, 0), mount_tail=V(-8 * g, 0, 0), **opened)
    k.key(2, 'in', **together(planted, sprung(0.24 * leap, 0.08) if leap else {}),
          **m.body(-9 * g * leap + 3 * g * (1 - leap), 0, 0, at=V(0, -0.16 * h * reach, 0.04 * h * leap), about=hind),
          mount_neck=V(6 * g, 0, 0), mount_head=V(-4 * g, 0, 0), **opened)
    k.key(BLOW, 'in', **together(planted, sprung(0.2 * leap, 0.12) if leap else {}),
          **m.body(-4 * g * leap + 5 * g * (1 - leap), 0, 0, at=V(0, -0.26 * h * reach, 0.03 * h * leap), about=hind),
          mount_neck=V(12 * g, 0, 0), mount_head=V(4 * g, 0, 0), mount_tail=V(10 * g, 0, 0), **shut)
    k.key(BLOW + 2, 'out', **planted, **m.body(5 * g, 0, 0, at=V(0, -0.14 * h * reach, -0.03 * h)),
          mount_neck=V(16 * g, 0, 6 * g), mount_head=V(6 * g, 14 * g, 4 * g))
    k.key(BLOW + 4, 'smooth', mount_neck=V(14 * g, 0, -6 * g), mount_head=V(6 * g, -12 * g, -4 * g))
    k.key(BLOW + 6, 'smooth', **m.body(3 * g, 0, 0, at=V(0, -0.08 * h * reach, -0.02 * h)),
          mount_neck=V(8 * g, 0, 2 * g), mount_head=V(4 * g, 4 * g, 0), **(
              {jaw: hinged(rig, jaw, -20)} if jaw in rig.bones else {}))
    k.key(n, **seated(None, m))
    return Clip(n, mount_grounded(rig, m, k), marks={'strike': BLOW})


@style('victory', 'howl')
def howl(rig, seconds=1.0, sit=1.0, heavy=1.0, jaw='mount_jaw'):
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    g = heavy
    k = Keys(lag={'mount_head': 2, 'mount_tail': 2})
    k.key(0, **seated(None, m))
    hind = haunches_point(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    opened = {jaw: hinged(rig, jaw, 8)} if jaw in rig.bones else {}
    closed = {jaw: hinged(rig, jaw, -30)} if jaw in rig.bones else {}
    k.key(8, 'smooth', **planted, **m.body(-8 * g * sit, 0, 0, at=V(0, 0.05 * h * sit, -0.12 * h * sit), about=hind),
          mount_neck=V(8 * g, 0, 0), mount_head=V(6 * g, 0, 0), mount_tail=V(-6 * g, 0, 0), **closed)
    howling = dict(**planted, **m.body(-14 * g * sit, 0, 0, at=V(0, 0.08 * h * sit, -0.2 * h * sit), about=hind),
                   mount_neck=V(-50 * g, 0, 0), mount_head=V(-38 * g, 0, 0), mount_tail=V(-10 * g, 0, 0), **opened)
    k.key(16, 'out', **howling)
    k.key(n, 'smooth', **{**howling, 'mount_neck': V(-54 * g, 0, 0), 'mount_head': V(-42 * g, 0, 0)})
    return Clip(n, mount_grounded(rig, m, k))


@style('cast', 'stampede')
def stampede(rig, seconds=0.6, height=4, rear=1.0, heavy=1.0, surge=1.0):
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    g = heavy
    k = Keys(lag={'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(None, m))
    hind = haunches_point(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k.key(0, **planted, **m.body(-3 * g * rear, 0, 0, at=V(0, 0.03 * h, -0.02 * h), about=hind),
          mount_neck=V(-8 * g, 0, 0), mount_head=V(-6 * g, 0, 0), mount_tail=V(-4 * g, 0, 0))
    up = together(*(m.planted(leg) for leg in m.hind),
                  *(hoof(m, leg, -0.04, (0.2 + 0.03 * i) * rear, 40 + 10 * i) for i, leg in enumerate(m.fore)))
    k.key(2, 'out', **up, **m.body(-9 * g * rear, 0, 0, at=V(0, 0.03 * h, 0), about=hind),
          mount_neck=V(-16 * g, 0, 0), mount_head=V(-12 * g, 0, 0), mount_tail=V(6 * g, 0, 0))
    down = together(*(m.planted(leg, -0.1 * m.reach[leg]) for leg in m.fore),
                    *(m.planted(leg, 0.03 * m.reach[leg], 8) for leg in m.hind))
    k.key(height, 'in', **down, **m.body(5 * g, 0, 0, at=V(0, -0.1 * h * surge, -0.03 * h)),
          mount_neck=V(10 * g, 0, 0), mount_head=V(6 * g, 0, 0), mount_tail=V(10 * g, 0, 0))
    k.key(height + 3, 'out', **planted, **m.body(2 * g, 0, 0, at=V(0, -0.06 * h * surge, -0.01 * h)),
          mount_neck=V(6 * g, 0, 0), mount_head=V(3 * g, 0, 0), mount_tail=V(4 * g, 0, 0))
    k.key(n, **seated(None, m))
    return Clip(n, mount_grounded(rig, m, k), marks={'height': height, 'off': height})


@style('death', 'founder')
def founder(rig, seconds=0.5, kneel=10.0, roll=14.0, sink=0.5, heavy=1.0):
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    g = heavy
    k = Keys(lag={'mount_head': 1, 'mount_tail': 1})
    k.key(0, **seated(None, m))

    def fold(body, legs):
        out = dict(body)
        for leg in legs:
            out.update(m.folded(leg, rig.solve(body)[m.legs[leg][0]].at))
        return out

    hind = haunches_point(m)
    k.key(2, 'out', **together(*(m.planted(leg) for leg in m.legs)), **m.body(-2, 0, 0, at=V(0, 0.01 * h, 0)),
          mount_neck=V(-10 * g, 0, 0), mount_head=V(-8 * g, 0, 0), mount_tail=V(-4, 0, 0))
    body = m.body(kneel, 0.3 * roll, 0, at=V(0, 0.02 * h, -0.25 * h * sink / 0.5), about=hind)
    k.key(7, 'in', **together(fold(body, m.fore), *(m.planted(leg) for leg in m.hind)),
          mount_neck=V(4 * g, 0, 0), mount_head=V(6 * g, 0, 0))
    body = m.body(2, roll, 0, at=V(0, 0.02 * h, -sink * h))
    k.key(n, 'out', **fold(body, m.legs), mount_neck=V(12 * g, 0, 6 * g), mount_head=V(14 * g, 0, 4 * g),
          mount_tail=V(10, 0, 0))
    return Clip(n, mount_grounded(rig, m, k))


ROOM = 0.92
SUNK = -0.005
GIVE = 0.005


def bounding_step(rig, clip):
    hit = clip.marks['strike']
    mount = Steed(rig) if rig.mount else None
    if mount:
        feet = [(f'mount_{leg}_at', leg in mount.fore) for leg in mount.legs]
        root = 'mount_body_at'
    else:
        front = min(('l', 'r'), key=lambda side: rig.joint(f'ankle_{side}').y)
        feet = [(f'foot_{side}_at', side == front) for side in ('l', 'r')]
        root = 'hips_at'
    rest = rig.rest
    contact = clip.pose(hit)
    keys = Keys()
    keys.key(hit - 4, body=0, front=V(0, 0, 0), rear=V(0, 0, 0))
    keys.key(hit - 2, body=0.035, front=V(0, -0.07, 0.085), rear=V(0, 0.1, 0.065))
    keys.key(hit, body=0, front=V(0, 0, 0), rear=V(0, 0, 0))
    keys.key(hit + 5, body=-0.03, rear=V(0, 0, 0))
    keys.key(hit + 6, front=V(0, 0, 0))
    keys.key(hit + 7, front=V(0, -0.1, 0.02), rear=V(0, 0.075, 0.12))
    keys.key(hit + 9, body=0.055, front=V(0, -0.055, 0.15), rear=V(0, 0.125, 0.17))
    keys.key(hit + 11, front=V(0, 0.035, 0.1))
    keys.key(hit + 12, body=-0.025, rear=V(0, 0.1, 0.01))
    keys.key(hit + 13, body=0, front=V(0, 0, 0), rear=V(0, 0, 0))

    def pose(f):
        ch = clip.pose(f)
        motion = keys(f)
        ch[root] = Vector(ch[root]) + V(0, 0, motion['body'])
        target = contact if hit <= f <= hit + 6 else ch
        for key, leading in feet:
            ch[key] = Vector(target.get(key, rest[key])) + motion['front' if leading else 'rear']
        return ch

    clip.marks['landing'] = hit + 13
    return clip.with_pose(mount_grounded(rig, mount, pose) if mount else grounded(rig, pose))


def made(rig, clip, spec):
    if callable(spec):
        return spec(rig)
    name, options = (spec, {}) if isinstance(spec, str) else spec
    styles = STYLES.get(clip, {})
    if name not in styles:
        raise RuntimeError(f'no "{name}" style for {clip}; the library has {", ".join(sorted(styles))}')
    options = dict(options)
    long_step = clip == 'attack' and options.pop('long_step', False)
    begin = options.pop('begin', None) if clip in ('attack', 'cast') else None
    made_clip = styles[name](rig, **options)
    if begin is not None:
        made_clip.begin = begin
    result = timed(rig, clip, made_clip)
    return bounding_step(rig, result) if long_step else result


BEGIN = 0.35
FAST = 2
FOLLOW = 4
LONGEST = {'attack': 27, 'cast': 30}


def at_rest(rig, name, value):
    if name in rig.rest:
        return rig.rest[name]
    if isinstance(value, Quaternion):
        return Quaternion()
    if isinstance(value, (int, float)):
        return 0.0
    return V(0, 0, 0)


def recoil(rig, clip):
    hit = clip.marks['strike']
    leg = min(rig.reach('leg_l'), rig.reach('leg_r'))
    k = Keys()
    k.key(0, shift=V(0, 0.02, -0.02))
    k.key(hit - 1, shift=V(0, 0.055, -0.06))
    k.key(hit, 'in', shift=V(0, 0, 0))
    k.key(hit + 2, 'out', shift=V(0, -0.045, -0.035))
    k.key(clip.frames, shift=V(0, 0, 0))

    def loose(f):
        ch = clip.pose(f)
        ch['hips_at'] = Vector(ch.get('hips_at', (0, 0, 0))) + leg * k.value('shift', f)
        return ch

    return clip.with_pose(grounded(rig, loose))


def braced(rig, clip):
    hit = clip.marks['strike']
    n = clip.frames
    if rig.mount:
        def mounted(f):
            ch = clip.pose(f)
            load = EASES['smooth'](min(f / (hit - 2), 1.0))
            release = EASES['smooth'](min(1.0, max(0.0, (f - hit + 2) / 3)))
            settle = EASES['smooth'](min(1.0, max(0.0, (f - hit - 2) / (n - hit - 2))))
            ch['mount_neck'] = Vector(ch.get('mount_neck', (0, 0, 0))) + V(-5 * load + 9 * release - 4 * settle, 0, 0)
            return ch
        return clip.with_pose(mounted)

    leg = min(rig.reach('leg_l'), rig.reach('leg_r'))
    side = min(('l', 'r'), key=lambda s: rig.joint(f'ankle_{s}').y)
    direction = 1 if side == 'l' else -1
    foot = f'foot_{side}_at'
    plant = rig.joint(f'ankle_{side}')
    step = min(0.13, 0.23 * leg)
    k = Keys()
    k.key(0, shift=V(0, 0, 0), step=V(0, 0, 0))
    k.key(hit - 3, shift=V(-0.065 * direction, 0.04, -0.06), step=V(0, 0, 0))
    k.key(hit - 1, step=V(0, -0.45, 0.53))
    k.key(hit, 'in', shift=V(0.055 * direction, -0.055, -0.07), step=V(0, -1, 0))
    k.key(hit + 2, 'out', shift=V(0.065 * direction, -0.065, -0.09))
    k.key(hit + 5, step=V(0, -1, 0))
    k.key(hit + 8, step=V(0, -0.48, 0.32))
    k.key(hit + 11, step=V(0, 0, 0))
    k.key(n, shift=V(0, 0, 0))

    def planted(f):
        ch = clip.pose(f)
        ch['hips_at'] = Vector(ch.get('hips_at', (0, 0, 0))) + min(leg, 0.55) * k.value('shift', f)
        ch[foot] = plant + step * k.value('step', f)
        return ch

    return clip.with_pose(grounded(rig, planted))


def timed(rig, clip, made_clip):
    t = rig.timing
    if t is None or clip not in ('attack', 'cast'):
        return made_clip
    marks = made_clip.marks
    if clip == 'attack':
        keyed = marks['strike']
        if not t.melee:
            if keyed != t.strike:
                raise RuntimeError(f'a ranged attack is keyed to loose on frame {t.strike}, not {keyed}')
            return made_clip if 'string' in rig.bones else recoil(rig, made_clip)
        strike = retimed(rig, made_clip, keyed, t.strike, lead=t.strike - keyed, fast=keyed, last=keyed,
                         longest=LONGEST[clip], marks={'strike': t.strike})
        return braced(rig, strike)
    keyed = marks.get('off') if t.dash else marks['height']
    if keyed is None:
        raise RuntimeError(f'{t.unit}\'s ability sets off on a dash or charge at its release, so its cast style '
                           f'must mark the frame it springs on (`off`)')
    hits = made_clip.hits if made_clip.hits is not None else [keyed]
    if len(hits) != len(t.hits) or hits[0] != keyed or any(b - a != t.hits[1] - t.hits[0] for a, b in zip(hits, hits[1:])):
        raise RuntimeError(f'{t.unit}\'s cast must strike or loose {len(t.hits)} times, every '
                           f'{t.hits[1] - t.hits[0] if len(t.hits) > 1 else 0} frames, not on frames {hits}')
    fast = min(FAST, keyed)
    new = {'height': t.release, **({'off': t.release} if t.dash else {})}
    return retimed(rig, made_clip, keyed, t.release, lead=round(0.5 * (t.release - fast)), fast=fast,
                   last=hits[-1], longest=LONGEST[clip], marks=new, hits=[t.release + h - keyed for h in hits])


def retimed(rig, made_clip, keyed, at, lead, fast, last, longest, marks, hits=None):
    n = made_clip.frames
    pose = made_clip.pose
    end = min(last + FOLLOW, n)
    frames = min(longest, at + n - keyed)
    knots = [(lead, 0.0), (at - fast, keyed - fast), (at, keyed), (at + end - keyed, end), (frames, n)]
    if not lead <= at - fast or knots[3][0] > frames:
        raise RuntimeError(f'a clip keyed to {keyed} can\'t be retimed to {at} within {longest} frames')
    first = pose(0)
    start = {name: at_rest(rig, name, value) for name, value in first.items()}

    def keyed_frame(f):
        for (f0, s0), (f1, s1) in zip(knots, knots[1:]):
            if f <= f1:
                return s0 if f1 == f0 else s0 + (s1 - s0) * (f - f0) / (f1 - f0)
        return float(n)

    melee = 'strike' in marks
    hold = 0.045 if rig.kind == 'large' else 0.12
    share = (0.12 if melee else BEGIN) if made_clip.begin is None else made_clip.begin

    def drawing_back(f):
        u = share + (1 - share) * EASES['smooth' if melee else 'out'](f / lead)
        return {name: mix(name, start[name], value, u) for name, value in first.items()}

    drawing_back = mount_grounded(rig, Steed(rig), drawing_back) if rig.mount else grounded(rig, drawing_back)

    def retimed_pose(f):
        if melee and at < f < frames:
            u = (f - at) / (frames - at)
            f = at + (frames - at) * (u - hold * math.sin(math.tau * u))
        return pose(keyed_frame(f)) if f >= lead else drawing_back(f)

    return Clip(frames, retimed_pose, made_clip.loop, marks, hits, muzzle=made_clip.muzzle)


def fit(clips, room=ROOM, pole=None, free=(), bow=None, between=False, **holding_options):
    def fitted(rig, clip, spec):
        clip_ = made(rig, clip, spec)
        pose = clip_.pose
        ahead = clip in ACTIONS
        if pole is not None and clip not in free:
            pose = holding(rig, clip, clip_, pole, **holding_options)
        limit = room - 0.025 if clip == 'attack' and rig.kind == 'large' else room
        pose = kept(rig, pose, limit, ahead)
        if between:
            pose = kept_between(rig, clip_.with_pose(pose), limit, ahead=ahead)
        if bow is not None:
            pose = strung(rig, clip, clip_.with_pose(pose), bow)
        return clip_.with_pose(pose)

    return {clip: (lambda rig, clip=clip, spec=spec: fitted(rig, clip, spec)) for clip, spec in clips.items()}


def posed(rig, motions, bone):
    points = rig.points(bone)
    if not len(points):
        return points
    m = motions[bone]
    return (points - np.array(m.head)) @ np.array(m.turn.to_matrix()).T + np.array(m.at)


def moving_hand(rig, motions, ch, s, shift):
    w = float(ch.get(f'hand_{s}_world', 0.0))
    chest = np.array(motions['spine'].turn.to_matrix())
    seat = np.array(motions[rig.seat].turn.to_matrix())
    return Vector(np.linalg.solve((1 - w) * chest + w * seat, np.array(shift)))


def below(rig, bone):
    out = [bone]
    for name, (parent, _, _) in rig.bones.items():
        if parent in out and name not in out:
            out.append(name)
    return out


def kept(rig, pose, room=ROOM, ahead=False):
    held = {s: below(rig, f'hand_{s}') for s in ('l', 'r')}

    def fitted(frame):
        ch = pose(frame)
        for s in ('l', 'r'):
            key = f'hand_{s}_at'
            if key not in ch:
                continue
            for _ in range(6):
                motions = rig.solve(ch)
                p = np.concatenate([posed(rig, motions, b).reshape(-1, 3) for b in held[s]])
                if not len(p):
                    break
                radii = measured(p, ahead)
                i = int(radii.argmax())
                far = float(radii[i])
                shift = V(0, 0, 0)
                if far > room + 1e-6:
                    shift -= (far - room + 1e-4) / far * V(float(p[i, 0]), float(p[i, 1]), 0)
                low = float(p[:, 2].min())
                if low < -TOUCH:
                    shift += V(0, 0, -low)
                if shift.length < 1e-6:
                    break
                ch[key] = Vector(ch[key]) + moving_hand(rig, motions, ch, s, shift)
        return ch

    return fitted


def hull_of(points):
    import bmesh

    bm = bmesh.new()
    for p in points:
        bm.verts.new(tuple(p))
    bmesh.ops.convex_hull(bm, input=bm.verts)
    bm.normal_update()
    middle = Vector(np.asarray(points).mean(axis=0))
    normals, offsets = [], []
    for face in bm.faces:
        normal = face.normal.normalized()
        if normal.length < 0.5:
            continue
        offset = normal.dot(face.verts[0].co)
        if offset - normal.dot(middle) < 0:
            normal, offset = -normal, -offset
        normals.append(tuple(normal))
        offsets.append(offset)
    bm.free()
    return np.array(normals), np.array(offsets)


def kept_between(rig, clip, room=ROOM, steps=BETWEEN, floor=SUNK, bend=150.0, ahead=False):
    from kit import HEX_RADIUS

    n = clip.frames
    held = {s: below(rig, f'hand_{s}') for s in ('l', 'r')}
    legs = {} if rig.mount is None else {leg: list(chain[1:]) for leg, chain in rig.mount.legs.items()}
    frames = [clip.pose(f) for f in range(n + 1)]
    motions = [rig.solve(ch) for ch in frames]

    def hands(f):
        return [s for s in ('l', 'r') if all(f'hand_{s}_at' in frames[g] for g in (f, f + 1))]

    def held_at(between, s):
        return np.concatenate([posed(rig, between, b).reshape(-1, 3) for b in held[s]])

    def model_at(m, ch, s):
        target = Vector(ch[f'hand_{s}_at'])
        seat = m[rig.seat](target) if rig.seat != 'root' else target
        return m['spine'](target).lerp(seat, float(ch.get(f'hand_{s}_world', 0.0)))

    def frame_of(m, ch, s):
        seat = m[rig.seat].turn if rig.seat != 'root' else Quaternion()
        return m['spine'].turn.slerp(seat, float(ch.get(f'hand_{s}_world', 0.0)))

    def turned_arm(g, s, kind, degrees):
        upper, lower, end = LIMBS[f'arm_{s}']
        m, ch = motions[g], frames[g]
        hinge = m[upper].turn @ rig._hinge(f'arm_{s}')
        if kind == 'tuck':
            along, ahead = m[lower].at - m[upper].at, m[end].at - m[lower].at
            now = math.degrees(along.angle(ahead)) if along.length > 1e-9 and ahead.length > 1e-9 else 0.0
            if now + degrees > bend:
                return False
            to = m[lower].at + Quaternion(hinge, math.radians(degrees)) @ ahead
            ch[f'hand_{s}_at'] = Vector(ch[f'hand_{s}_at']) + moving_hand(rig, m, ch, s, to - model_at(m, ch, s))
        else:
            axis = hinge if kind == 'wrist' else m['spine'].turn @ V(0, 0, 1)
            q = Quaternion(axis, math.radians(degrees))
            frame = frame_of(m, ch, s)
            aim = Quaternion(ch.get(f'hand_{s}_aim', Quaternion()))
            ch[f'hand_{s}_aim'] = frame.inverted() @ q @ frame @ aim
            if kind == 'swing':
                shoulder = m[upper].at
                at = model_at(m, ch, s)
                ch[f'hand_{s}_at'] = Vector(ch[f'hand_{s}_at']) + moving_hand(rig, m, ch, s, shoulder + q @ (at - shoulder) - at)
                pole = Vector(ch.get(f'elbow_{s}', rig.rest[f'elbow_{s}']))
                ch[f'elbow_{s}'] = pole + moving_hand(rig, m, ch, s, q @ (frame @ pole) - frame @ pole)
        motions[g] = rig.solve(ch)
        return True

    hulls = [(b, hull_of(rig.points(b))) for b in ('head', 'spine') if len(rig.points(b)) >= 4]

    def gap(f, s):
        deep = -math.inf
        for pose in (motions[f], rig.between(motions[f], motions[f + 1], 0.5), motions[f + 1]):
            p = held_at(pose, s)
            for b, (normals, offsets) in hulls:
                m = pose[b]
                q = (p - np.array(m.at)) @ np.array(m.turn.to_matrix()) + np.array(m.head)
                deep = max(deep, float((offsets[None, :] - q @ normals.T).min(axis=1).max()))
        return deep

    def reach(f, s):
        far = 0.0
        for step in range(steps + 1):
            between = motions[f + step // steps] if step in (0, steps) else rig.between(motions[f], motions[f + 1], step / steps)
            p = held_at(between, s)
            if len(p):
                far = max(far, float(measured(p, ahead).max()))
        return far

    limits = {'tuck': bend, 'wrist': 40.0, 'swing': 30.0}
    used = {}
    first = {}
    stuck = set()
    for _ in range(200):
        over = [(reach(f, s), f, s) for f in range(n) for s in hands(f) if (f, s) not in stuck]
        over = [o for o in over if o[0] > HEX_RADIUS]
        if not over:
            break
        far, f, s = max(over)
        near = [i for i in (f - 1, f + 1) if 0 <= i < n and s in hands(i)]
        before = {i: reach(i, s) for i in near}
        clear = {i: max(first.setdefault((i, s), gap(i, s)), 0.0) + GIVE for i in (f - 1, f, f + 1)
                 if 0 <= i < n and s in hands(i)}
        saved = [(g, dict(frames[g]), motions[g]) for g in (f, f + 1)]
        best = None
        for step in (min(6.0, max(2.0, 50.0 * (far - room))), 1.5, 0.5):
            for kind, degrees in (('tuck', step), ('wrist', step), ('wrist', -step), ('swing', step), ('swing', -step)):
                if any(abs(used.get((g, s, kind), 0.0) + degrees) > limits[kind] for g in (f, f + 1)):
                    continue
                if all(turned_arm(g, s, kind, degrees) for g in (f, f + 1)):
                    now = reach(f, s)
                    if now < far - 1e-4 and all(reach(i, s) <= max(before[i], HEX_RADIUS) for i in near) \
                            and all(gap(i, s) <= c for i, c in clear.items()):
                        if best is None or now < best[0]:
                            best = (now, kind, degrees, [(g, dict(frames[g]), motions[g]) for g in (f, f + 1)])
                for g, ch, m in saved:
                    frames[g], motions[g] = dict(ch), m
            if best is not None:
                break
        if best is None:
            stuck.add((f, s))
            continue
        _, kind, degrees, done = best
        for g, ch, m in done:
            frames[g], motions[g] = ch, m
            used[(g, s, kind)] = used.get((g, s, kind), 0.0) + degrees

    for _ in range(24):
        shifts = {}

        def push(f, u, key, rise):
            for g, share in ((f, 2 * (1 - u)), (f + 1, 2 * u)):
                if min(1.0, share) * rise > shifts.get((g, key), 0.0):
                    shifts[(g, key)] = min(1.0, share) * rise

        for f in range(n):
            for step in range(1, steps):
                u = step / steps
                between = rig.between(motions[f], motions[f + 1], u)
                for s in hands(f):
                    p = held_at(between, s)
                    if len(p) and float(p[:, 2].min()) < floor:
                        push(f, u, f'hand_{s}_at', floor - float(p[:, 2].min()) + 1e-4)
                if legs:
                    low = min(float(posed(rig, between, b)[:, 2].min()) for bones in legs.values() for b in bones)
                    if low < floor:
                        push(f, u, 'mount', floor - low + 1e-4)
        if not shifts:
            break
        if clip.loop:
            for g, key in list(shifts):
                if g in (0, n):
                    shifts[0, key] = shifts[n, key] = max(shifts.get((0, key), 0), shifts.get((n, key), 0))
        for (g, key), rise in sorted(shifts.items()):
            ch = frames[g]
            if key.startswith('hand_'):
                ch[key] = Vector(ch[key]) + moving_hand(rig, motions[g], ch, key[5], V(0, 0, rise))
                kept(rig, lambda _, ch=ch: ch, room, ahead)(g)
            else:
                for name in ['mount_body_at'] + [f'mount_{leg}_at' for leg in legs if f'mount_{leg}_at' in ch]:
                    ch[name] = Vector(ch.get(name, (0, 0, 0))) + V(0, 0, rise)
            motions[g] = rig.solve(ch)

    def fitted(frame):
        if frame == int(frame) and 0 <= frame <= n:
            return {name: value.copy() if hasattr(value, 'copy') else value for name, value in frames[int(frame)].items()}
        return clip.pose(frame)

    return fitted


def tweened(clips, only=None, room=ROOM):
    def wrapped(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        if only is not None and clip not in only:
            return made_clip
        return made_clip.with_pose(kept_between(rig, made_clip, room, ahead=clip in ACTIONS))

    return {clip: (lambda rig, clip=clip, spec=spec: wrapped(rig, clip, spec)) for clip, spec in clips.items()}


class Pole:
    def __init__(self, rig, hand):
        held = rig.held(hand)
        if held is None:
            raise RuntimeError(f'hand_{hand} holds no pole: say what it holds with hold()')
        self.hand = hand
        self.grip, self.top, self.axis, _ = held
        points = rig.points(f'hand_{hand}')
        low = float(points[:, 2].min())
        self.butt = self.grip + self.axis * ((low - self.grip.z) / self.axis.z)
        self.length = float(((points - np.array(self.butt)) @ np.array(self.axis)).max())
        self.wrist = rig.joint(f'wrist_{hand}')
        self.elbow = rig.rest[f'elbow_{hand}']

    def channels(self, at, turn, world=1.0):
        h = self.hand
        return {f'hand_{h}_at': Vector(at), f'hand_{h}_aim': Quaternion(turn), f'hand_{h}_world': world,
                f'elbow_{h}': self.elbow.copy()}

    def planted(self):
        return self.channels(self.wrist, Quaternion())

    def lifted(self, rise):
        return self.channels(self.wrist + V(0, 0, rise), Quaternion())

    def carried(self, rise, tip):
        return self.channels(self.wrist + V(0, 0, rise), turn_of((tip, 0, 0)), world=0.0)

    def leaning(self, butt, lean, way):
        way = V(way[0], way[1], 0).normalized()
        axis = math.cos(math.radians(lean)) * V(0, 0, 1) + math.sin(math.radians(lean)) * way
        turn = self.axis.rotation_difference(axis)
        return self.channels(Vector(butt) + turn @ (self.wrist - self.butt), turn)


def holding(rig, clip, made_clip, hand, rise=0.12, tip=8.0, clear=0.05, fall=48.0, ahead=0.95, aside=0.42):
    p = Pole(rig, hand)
    pose, n = made_clip.pose, made_clip.frames

    def with_(f, channels):
        ch = pose(f)
        ch.update(channels)
        return ch

    if clip == 'move':
        lift = rise
        for _ in range(4):
            low = min(rig.lowest(with_(f, p.carried(lift, tip)), [f'hand_{hand}']) for f in range(n + 1))
            if low >= clear - 1e-4:
                break
            lift += clear - low
        return lambda f: with_(f, p.carried(lift, tip))
    if clip == 'death':
        side = 1.0 if p.butt.x >= 0 else -1.0
        way = V(-side * math.sqrt(max(0.0, 1 - ahead * ahead)), -ahead, 0)
        beside = side * V(-way.y, way.x, 0)
        span = p.length * math.sin(math.radians(fall))
        butt = aside * beside - span / 2 * way
        struck = 2

        def falling(f):
            u = EASES['in'](min(max((f - struck) / (n - struck), 0.0), 1.0))
            return with_(f, p.leaning(p.butt.lerp(butt, u), fall * u, way))

        return falling
    if clip == 'victory':
        return lambda f: with_(f, p.lifted(rise * EASES['smooth'](min(max((f - 3) / 7, 0.0), 1.0))))
    return lambda f: with_(f, p.planted())


@style('cast', 'rally')
def rally(rig, hand='r', seconds=0.8, height=4, low=1.0, steep=0.0, out=0.0, lead=0.0, elbow=0.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def blow(theta, at, elbow, yaw=0.0):
        aim, face = arc(theta, b.yaw(yaw))
        return b.arm(hand, at, b.rig.aim(hand, aim, face), elbow, world=1.0)

    def up(theta, height_, out_=0.08):
        aim, _ = arc(theta)
        return b.arm(hand, b.near(out_, -0.05, height_), b.rig.aim(hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3),
                     world=1.0)

    k.key(0, **blow(-50, b.near(0.0, 0.16, 0.74), (0.8, 0.2, -0.4), yaw=-10), hips_at=V(0, 0.015, -0.035 * leg),
          hips=V(-3, 0, b.yaw(7)), spine=V(-12, 0, b.yaw(18)), head=V(6, 0, b.yaw(-10)), cape=V(-6, 0, 0),
          **b.arm(off, b.wrist(off, 0.0, -0.1, 0.05)))
    k.key(height - 2, 'in', **blow(15, b.near(-0.05, -0.2, 0.88), (0.8, 0.3, -0.2), yaw=-4), hips=V(0, 0, b.yaw(2)),
          spine=V(-4, 0, b.yaw(5)))
    k.key(height - 1, 'in', **blow(66 + lead * steep, b.near(-0.15, -0.55, 0.55), leading_elbow(elbow), yaw=lead * out),
          hips=V(2, 0, b.yaw(-3)),
          spine=V(9, 0, b.yaw(-6)), hips_at=V(0, -0.01, -0.07 * leg))
    k.key(height, 'in', **blow(110 + 10 * low + steep, b.near(-0.25, -0.95, -0.35 * low), (0.6, 0.5, -0.5),
                               yaw=6 + out),
          hips=V(5, 0, b.yaw(-7)), spine=V(20, 0, b.yaw(-14)), hips_at=V(0, -0.03, -0.12 * leg),
          head=V(-10, 0, b.yaw(6)), cape=V(12, 0, 0), **b.arm(off, b.wrist(off, 0.06, 0.14, -0.04)))
    k.key(height + 2, 'out', **blow(104 + 8 * low + steep, b.near(-0.25, -0.88, -0.28 * low), (0.6, 0.5, -0.5),
                                    yaw=6 + out),
          spine=V(18, 0, b.yaw(-12)), hips_at=V(0, -0.025, -0.11 * leg))
    k.key(height + 8, 'out', **up(-8, 1.0), hips_at=V(0, 0, 0.01 * leg), hips=V(0, 0, 0), spine=V(-9, 0, b.yaw(3)),
          head=V(-14, 0, 0), cape=V(8, 0, 0), **b.arm(off, b.wrist(off, 0.12, 0.02, 0.06)))
    k.key(n - 6, **up(-3, 0.97), hips_at=V(0, 0, 0.005 * leg), spine=V(-7, 0, b.yaw(2)), head=V(-11, 0, 0),
          cape=V(3, 0, 0))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


@style('cast', 'horn')
def horn(rig, hand='l', seconds=0.8, height=5, lift=8.0):
    if 'mouth' not in rig.joints or 'mouthpiece' not in rig.joints:
        raise RuntimeError('the horn style needs the joints "mouth" and "mouthpiece" marked')
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    mouth, piece, wrist = rig.joint('mouth'), rig.joint('mouthpiece'), rig.joint(f'wrist_{hand}')
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(2, hips_at=V(0, 0, -0.04 * leg), spine=V(5, 0, 0), head=V(5, 0, 0), cape=V(-2, 0, 0),
          **b.arm(off, b.wrist(off, 0.02, 0.04, -0.02)))
    k.key(height, 'out', hips_at=V(0, 0, 0.012 * leg), hips=V(-2, 0, 0), spine=V(-9, 0, b.yaw(-4)),
          head=V(-14, 0, b.yaw(-6)), cape=V(6, 0, 0), **b.arm(off, b.wrist(off, 0.16, 0.02, 0.1), b.tip(-14)))
    k.key(n - 7, hips_at=V(0, 0, 0.01 * leg), spine=V(-8, 0, b.yaw(-3)), head=V(-12, 0, b.yaw(-5)), cape=V(3, 0, 0),
          **b.arm(off, b.wrist(off, 0.15, 0.02, 0.09), b.tip(-12)))
    k.key(n, **b.still())
    at_lips = Keys().key(1, u=0.0).key(height, 'out', u=1.0).key(n - 6, u=1.0).key(n, 'smooth', u=0.0)
    lifted = turn_of((-lift, 0, 0))

    def pose(f):
        ch = k(f)
        u = at_lips.value('u', f)
        if u > 0:
            motions = rig.solve(ch)
            chest, head = motions['spine'], motions['head']
            sounding = head.turn @ lifted
            lips = head(mouth)
            at = lips - sounding @ (piece - wrist)
            ch[f'hand_{hand}_at'] = chest(wrist).lerp(at, u)
            ch[f'hand_{hand}_aim'] = chest.turn.slerp(sounding, u)
            ch[f'hand_{hand}_world'] = 1.0
            ch[f'elbow_{hand}'] = chest.turn @ b.rest[f'elbow_{hand}']
        return ch

    return Clip(n, pose, marks={'height': height})


@style('cast', 'bash')
def bash(rig, hand='r', seconds=0.7, height=4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    square = b.aim((0.08, 0.0, 1.0), (0.0, -1.0, 0.0), off)
    k.key(0, **b.arm(off, b.near(-0.05, -0.35, -0.45, off), b.aim((0.1, 0.15, 1.0), (0.8, -0.6, 0.0), off),
                     (0.9, 0.2, -0.5), world=1.0),
          **b.arm(hand, b.wrist(hand, 0.05, 0.16, 0.08), b.tip(-14)), hips_at=V(0, 0.06 * leg, -0.08 * leg),
          hips=V(-2, 0, b.yaw(-12)), spine=V(-6, 0, b.yaw(-24)), head=V(6, 0, b.yaw(16)), cape=V(-6, 0, 0))
    k.key(height, 'in', **b.arm(off, b.near(-0.25, -0.98, -0.3, off), square, (0.8, 0.1, -0.6), world=1.0),
          hips_at=V(0, -0.17 * leg, -0.09 * leg), hips=V(4, 0, b.yaw(10)), spine=V(18, 0, b.yaw(20)),
          head=V(-12, 0, b.yaw(-12)), cape=V(12, 0, 0))
    k.key(height + 3, 'out', **b.arm(off, b.near(-0.25, -0.92, -0.28, off), square), hips_at=V(0, -0.15 * leg, -0.085 * leg),
          spine=V(15, 0, b.yaw(17)))
    k.key(n - 6, **b.arm(off, b.near(-0.2, -0.72, -0.32, off), square), hips_at=V(0, -0.06 * leg, -0.05 * leg),
          spine=V(6, 0, b.yaw(7)), hips=V(1, 0, b.yaw(3)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{off}_world': 1.0})
    return Clip(n, k, marks={'height': height})


def degrees_of(turn):
    return V(*(math.degrees(a) for a in Quaternion(turn).to_euler('XYZ')))


class Bow:
    def __init__(self, rig, hand='l', string='string', arrow='arrow'):
        if rig.held(hand) is None:
            raise RuntimeError(f'hand_{hand} holds no bow: say what it holds with hold()')
        self.rig = rig
        self.hand, self.draw = hand, ('r' if hand == 'l' else 'l')
        self.string = string if string in rig.bones else None
        self.arrow = arrow if arrow in rig.bones else None
        grip, tip, axis, face = rig.held(hand)
        if self.arrow:
            _, head, tail = rig.bones[self.arrow]
            face = rig.joint(tail) - rig.joint(head)
        self.aim = face.normalized()
        self.nock, self.slack = rig.joint(f'wrist_{self.draw}'), V(0, 0, 0)
        self.chord = axis
        if self.string:
            _, head, tail = rig.bones[self.string]
            self.nock, self.slack = rig.joint(head), rig.joint(tail) - rig.joint(head)
            self.chord = (tip - rig.joint(tail)).normalized()
        self.wrist = rig.joint(f'wrist_{self.draw}')
        self.fist = rig.joint(f'fist_{self.draw}')
        self.elbow = rig.rest[f'elbow_{self.draw}']
        self.head = rig.joint(rig.bones[self.arrow][1]) if self.arrow else None
        self.shoulder = rig.joint(f'shoulder_{hand}')
        self.bow_rest = rig.rest[f'hand_{hand}_at']
        self.bow_elbow = rig.rest[f'elbow_{hand}']
        level = V(self.aim.x, self.aim.y, 0).normalized()
        self.across = level.cross(V(0, 0, 1)).normalized()
        self.worn = 'spine'
        self.quiver = None
        if self.arrow and 'quiver_mouth' in rig.joints and 'quiver_foot' in rig.joints:
            mouth, foot = rig.joint('quiver_mouth'), rig.joint('quiver_foot')
            down = (foot - mouth).normalized()
            _, head, tail = rig.bones[self.arrow]
            length = (rig.joint(tail) - rig.joint(head)).length
            turn = self.aim.rotation_difference(down)
            self.quiver = (turn, foot - down * (length + 0.06))

    def strung(self, ch, s, nocked=False):
        if self.string:
            ch[f'{self.string}_at'] = s * self.slack
        if self.arrow and nocked:
            ch[f'{self.arrow}_at'] = s * self.slack

    def on_string(self, ch, s, motions=None):
        motions = motions or self.rig.solve(ch)
        bow, chest = motions[f'hand_{self.hand}'], motions['spine']
        at = bow(self.wrist) + bow.turn @ (s * self.slack)
        h = self.draw
        return {f'hand_{h}_at': at, f'hand_{h}_aim': bow.turn.copy(), f'hand_{h}_world': 1.0,
                f'elbow_{h}': chest.turn @ self.elbow}

    def stowed(self, motions):
        worn = motions[self.worn]
        turn, at = self.quiver
        return worn.turn @ turn, worn(at)

    def arrow_to(self, ch, motions, turn, at):
        parent = motions[self.rig.bones[self.arrow][0]]
        back = parent.turn.inverted()
        ch[self.arrow] = degrees_of(back @ turn)
        ch[f'{self.arrow}_at'] = back @ (Vector(at) - parent(self.head))

    def in_hand(self, ch, motions=None):
        motions = motions or self.rig.solve(ch)
        hand = motions[f'hand_{self.draw}']
        self.arrow_to(ch, motions, hand.turn, hand(self.head))

    def swung(self, degrees, push=0.0, drop=0.0, tip=0.0):
        up = Quaternion(self.across, math.radians(degrees))
        tipped = Quaternion(self.across, math.radians(-tip))
        at = self.shoulder + up @ (self.bow_rest - self.shoulder) + push * (up @ self.aim) - V(0, 0, drop)
        h = self.hand
        return {f'hand_{h}_at': at, f'hand_{h}_aim': up @ tipped, f'elbow_{h}': up @ self.bow_elbow}

    def pointed(self, degrees, push=0.0, drop=0.0, tip=0.0, point=0.0):
        ch = self.swung(degrees, push, drop, tip)
        if point:
            h = self.hand
            more = self.swung(degrees, push, drop, tip + point)
            arm = self.nock - self.bow_rest
            more[f'hand_{h}_at'] = more[f'hand_{h}_at'] + ch[f'hand_{h}_aim'] @ arm - more[f'hand_{h}_aim'] @ arm
            ch = more
        return ch


JOLT_DRAW = 0.2


def drawn_shot(rig, bow, seconds, loose, rise=0.0, recoil=1.0, string='string', arrow='arrow', mark='strike',
               deeper=0.1, quiver='back', anchor='cheek', snap=None, point=0.0, gather=1.0, wide=1.0, jolt=0.0):
    if quiver not in ('back', 'hip'):
        raise ValueError(f'quiver is "back" or "hip", not "{quiver}"')
    if anchor not in ('cheek', 'chin') or (anchor == 'chin' and quiver != 'back'):
        raise ValueError(f'anchor is "cheek", or "chin" with a quiver on the back, not "{anchor}"')
    w = Bow(rig, bow, string, arrow)
    if quiver == 'hip':
        w.worn = 'hips'
    b = Body(rig, bow)
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    bow_arm = w.swung

    j = jolt
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    held = loose - 1 if rise == 0 else max(1, loose - 3)
    if j:
        k.key(0, **bow_arm(rise + 3 * j, 0.012 + 0.012 * j), spine=V(-1.5 - 0.3 * rise + 4 * j, 0, 0),
              head=V(-0.3 * rise + 4 * j, 0, 0), hips_at=V(0, -0.01 * j, -(0.02 + 0.03 * j) * leg))
    k.key(held, 'smooth', **bow_arm(rise + 4 * j, 0.01 + 0.02 * j), spine=V(-1.5 - 0.3 * rise + 5 * j, 0, 0),
          head=V(-0.3 * rise + 5 * j, 0, 0), hips_at=V(0, 0.005 - 0.015 * j, -(0.02 + 0.035 * j) * leg))
    k.key(loose - 1, **bow_arm(rise + 4 * j, 0.012 + 0.02 * j), spine=V(-1.5 - 0.3 * rise + 5 * j, 0, 0),
          head=V(-0.3 * rise + 5 * j, 0, 0))
    k.key(loose, 'in', **bow_arm(rise + 6 * j, 0.035 * recoil + 0.03 * j, 0.0, 10 * recoil + 22 * j),
          spine=V(-0.5 - 0.3 * rise - 7 * j, 0, b.yaw(4 * j)), hips_at=V(0, 0.01 + 0.03 * j, -(0.025 + 0.01 * j) * leg),
          **({'head': V(-0.3 * rise - 10 * j, 0, b.yaw(-10 * j))} if j else {}))
    k.key(loose + 3, 'out', **bow_arm(rise * 0.8 + 3 * j, 0.02 * recoil + 0.02 * j, 0.02 + 0.02 * j,
                                      14 * recoil + 20 * j),
          spine=V(-5 * j, 0, b.yaw(3 * j)), head=V(-0.2 * rise - 7 * j, 0, b.yaw(-7 * j)),
          **({'hips_at': V(0, 0.03 * j, -0.03 * leg)} if j else {}))
    fetch = loose + 4 + round(j)
    grab = loose + 7
    nocked = loose + 11
    k.key(grab, 'smooth', **w.pointed(-6, -0.14 * gather, 0.04, 6, point), spine=V(2, 0, b.yaw(4)),
          head=V(2, 0, b.yaw(-6)), hips_at=V(0, 0, -0.02 * leg))
    k.key(nocked, 'smooth', **w.pointed(-2, -w.slack.length * gather, 0.015, 2, point), spine=V(1, 0, b.yaw(1)),
          head=V(1, 0, 0))
    k.key(n, **b.still())
    keyed = kept(rig, k, ahead=True)

    deep = deeper + JOLT_DRAW * j
    s_keys = Keys().key(0, s=-0.25 * deep if j else 0.0).key(loose - 1, s=-deep).key(loose, 'linear', s=1.0)
    s_keys.key(nocked, s=1.0)
    s_keys.key(n - 1, 'smooth', s=0.0).key(n, s=0.0)
    released = w.wrist - (0.16 + 0.2 * j) * w.aim + V(0, 0, 0.05 + 0.05 * j) + b.out(0.1 * j, 0, 0, draw)
    if anchor == 'chin':
        released = b.near(0.09 + 0.25 * j, -0.34 + 0.24 * j, 0.01 + 0.1 * j, draw)
    if snap is not None:
        released = w.wrist + b.out(*snap, draw) * (1 + 0.8 * j) + V(0, 0, 0.04 * j)
    hand = Keys()
    hand.key(loose, at=released)
    hand.key(loose + 2 + round(j), 'out', at=released - (0.03 + 0.03 * j) * w.aim + V(0, 0, 0.02))
    if w.quiver and quiver == 'hip':
        turn, nock_q = w.quiver
        reach = nock_q - (w.fist - w.wrist)
        hand.key(fetch, 'smooth', at=released.lerp(reach, 0.5) + b.out(0.12, 0.04, 0.0, draw))
        hand.key(grab, 'smooth', at=reach)
        hand.key(grab + 2, 'smooth', at=reach.lerp(w.wrist, 0.45) + b.out(0.12, -0.06, 0.0, draw))
    elif w.quiver:
        turn, nock_q = w.quiver
        reach = nock_q - (w.fist - w.wrist)
        hand.key(fetch, 'smooth', at=released.lerp(reach, 0.45) + V(0, 0, 0.12))
        hand.key(grab, 'smooth', at=reach)
        hand.key(grab + 2, 'smooth', at=reach.lerp(w.wrist, 0.5) + b.out(0.16, 0.0, 0.08, draw))
        if anchor == 'chin':
            hand.key(fetch, 'smooth', at=b.near(0.24, 0.05, 0.49, draw))
            hand.key(grab + 2, 'smooth', at=b.near(0.3, -0.34, 0.09, draw))
    else:
        hand.key(grab, 'smooth', at=w.wrist - 0.12 * w.aim + V(0, 0, 0.02))
    on = Keys().key(loose - 1, u=1.0).key(loose, 'linear', u=0.0).key(nocked - 2, u=0.0).key(nocked, 'smooth', u=1.0)
    elbow = V(0, 0.4, 1.0) if quiver == 'back' else b.out(0.6, 1.0, -1.0, draw)
    lift = Keys().key(loose, e=V(0, 0, 0)).key(fetch, e=elbow).key(grab, e=elbow)
    lift.key(nocked, 'smooth', e=V(0, 0, 0))
    ways = [(0.4, b.out(0.55 * wide, 0.3, 0.8, draw)), (0.7, b.out(0.45 * wide, -1.0, 0.25, draw))]
    if quiver == 'hip':
        ways = [(0.35, b.out(0.35 * wide, -0.6, -0.7, draw)), (0.7, b.out(0.3 * wide, -1.0, 0.1, draw))]
    cache = {}

    def relation():
        if 'grab' not in cache:
            ch = pose(grab, relate=False)
            motions = rig.solve(ch)
            hand_ = motions[f'hand_{draw}']
            turn_q, at_q = w.stowed(motions)
            back = hand_.turn.inverted()
            cache['grab'] = (back @ turn_q, w.wrist + back @ (at_q - hand_.at))
        return cache['grab']

    def pose(f, relate=True):
        ch = keyed(f)
        s = s_keys.value('s', f)
        w.strung(ch, s, nocked=not loose <= f < nocked)
        motions = rig.solve(ch)
        on_string = w.on_string(ch, s, motions)
        u = on.value('u', f)
        if u >= 1.0:
            ch.update(on_string)
        else:
            chest = motions['spine']
            free_at = chest(hand.value('at', f))
            free_aim = chest.turn.copy()
            pole = chest.turn @ (w.elbow + lift.value('e', f))
            ch[f'hand_{draw}_at'] = free_at.lerp(on_string[f'hand_{draw}_at'], u)
            ch[f'hand_{draw}_aim'] = free_aim.slerp(on_string[f'hand_{draw}_aim'], u)
            ch[f'hand_{draw}_world'] = 1.0
            ch[f'elbow_{draw}'] = pole.lerp(on_string[f'elbow_{draw}'], u)
        if w.arrow and w.quiver and loose <= f < nocked:
            if f < grab or not relate:
                motions = rig.solve(ch)
                w.arrow_to(ch, motions, *w.stowed(motions))
            else:
                motions = rig.solve(ch)
                hand_, chest = motions[f'hand_{draw}'], motions['spine']
                turn_g, at_g = relation()
                t = (f - grab) / (nocked - grab)
                turns = [(0.0, hand_.turn @ turn_g)]
                turns += [(u, w.aim.rotation_difference(chest.turn @ way.normalized())) for u, way in ways]
                turns.append((1.0, motions[f'hand_{bow}'].turn))
                for (u0, q0), (u1, q1) in zip(turns, turns[1:]):
                    if t <= u1:
                        turn = q0.slerp(q1 if q0.dot(q1) >= 0 else -q1, EASES['smooth']((t - u0) / (u1 - u0)))
                        break
                at = at_g.lerp(w.head, EASES['smooth'](t))
                w.arrow_to(ch, motions, turn, hand_(at))
        return ch

    grip = rig.held(bow)[0]
    rest_on = w.nock + w.aim * ((grip - w.nock).dot(w.aim) + 0.04)
    return Clip(n, pose, marks={mark: loose}, muzzle=(f'hand_{bow}', rest_on))


@style('cast', 'shot')
def heavy_shot(rig, bow='l', seconds=0.8, height=6, rise=14.0, recoil=1.4, string='string', arrow='arrow',
               **drawn_options):
    return drawn_shot(rig, bow, seconds, height, rise, recoil, string, arrow, mark='height', **drawn_options)


@style('victory', 'aloft')
def aloft(rig, bow='l', seconds=0.8, out=0.7, height=0.7, lean=10.0, string='string', arrow='arrow',
          clench=(0.06, 0.02, -0.4)):
    w = Bow(rig, bow, string, arrow)
    b = Body(rig, bow)
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw

    def held_up(out_, height_, lean_):
        up = turned(V(0, 0, 1), (0, b.yaw(-lean_), 0))
        face = b.out(1, 0, 0)
        face = (face - face.dot(up) * up).normalized()
        return b.arm(bow, b.near(out_, 0.0, height_), aligning(w.chord, w.aim, up, face), (0.9, 0.3, -0.3))

    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(3, **w.swung(-10, 0.0, 0.02), **b.arm(draw, b.wrist(draw, clench[0] / 2, clench[1], clench[2] / 2)),
          hips_at=V(0, 0, -0.06 * leg),
          spine=V(5, 0, 0), head=V(4, 0, 0))
    k.key(10, 'out', **held_up(out + 0.04, height + 0.06, lean + 4),
          **b.arm(draw, b.wrist(draw, *clench), None, (0.7, 0.4, -0.6)),
          hips_at=V(0, 0, 0.015 * leg), spine=V(-8, 0, 0), head=V(-12, 0, 0), cape=V(8, 0, 0))
    k.key(16, **held_up(out, height - 0.02, lean), hips_at=V(0, 0, -0.01 * leg), spine=V(-6, 0, 0), head=V(-9, 0, 0),
          cape=V(2, 0, 0))
    k.key(n, **held_up(out, height, lean), hips_at=V(0, 0, -0.008 * leg), spine=V(-6, 0, 0), head=V(-9, 0, 0),
          cape=V(0, 0, 0))
    return Clip(n, k)


def strung(rig, clip, made_clip, bow, string='string', arrow='arrow'):
    w = Bow(rig, bow, string, arrow)
    pose = made_clip.pose
    if clip in ('idle', 'move'):
        def drawn(f):
            ch = pose(f)
            ch.update(w.on_string(ch, 0.0))
            return ch

        return drawn
    if clip in ('stun', 'death', 'victory'):
        def let_down(f):
            ch = pose(f)
            w.strung(ch, 1.0 if made_clip.loop else EASES['out'](min(f / 3, 1.0)))
            if w.arrow and clip != 'death':
                w.in_hand(ch)
            return ch

        return let_down
    return pose


@style('cast', 'plant')
def plant(rig, hand='r', pole='l', seconds=0.8, height=4, rise=0.2, out=0.08):
    b = Body(rig, hand)
    p = Pole(rig, pole)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def up(theta, height_):
        aim, _ = arc(theta)
        return b.arm(hand, b.near(out, -0.05, height_), b.rig.aim(hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3),
                     world=1.0)

    k.key(0, **p.lifted(0.55 * rise), **b.arm(hand, b.wrist(hand, -0.06, 0.06, 0.02), b.tip(-12), world=1.0),
          hips_at=V(0, 0.01, -0.05 * leg), hips=V(0, 0, b.yaw(-6)), spine=V(6, 0, b.yaw(-14)),
          head=V(-4, 0, b.yaw(-16)), cape=V(-3, 0, 0))
    k.key(2, 'out', **p.lifted(rise), hips_at=V(0, 0, 0), spine=V(-2, 0, b.yaw(-8)), head=V(-8, 0, b.yaw(-10)))
    k.key(height, 'in', **p.planted(), **up(-8, 0.96), hips_at=V(0, 0, -0.09 * leg), hips=V(2, 0, 0),
          spine=V(-4, 0, b.yaw(2)), head=V(-10, 0, 0), cape=V(8, 0, 0))
    k.key(height + 3, 'out', **up(-12, 0.99), hips_at=V(0, 0, -0.03 * leg), spine=V(-9, 0, b.yaw(3)),
          head=V(-14, 0, 0))
    k.key(n - 7, **up(-4, 0.96), hips_at=V(0, 0, -0.02 * leg), spine=V(-7, 0, b.yaw(2)), head=V(-11, 0, 0))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0, f'hand_{pole}_world': 1.0})
    return Clip(n, k, marks={'height': height})


def hanging(clips, bone='beard', share=0.8):
    def hung(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose

        def with_beard(f):
            ch = pose(f)
            pitch, tilt, _ = ch.get('head', (0, 0, 0))
            back = turn_of((pitch, tilt, 0)).inverted()
            ch[bone] = degrees_of(Quaternion().slerp(back, share))
            if rig.lowest(ch, [bone]) < -TOUCH:
                low, high = 0.0, share
                for _ in range(12):
                    ch[bone] = degrees_of(Quaternion().slerp(back, (low + high) / 2))
                    if rig.lowest(ch, [bone]) < -TOUCH:
                        high = (low + high) / 2
                    else:
                        low = (low + high) / 2
                ch[bone] = degrees_of(Quaternion().slerp(back, low))
            return ch

        return made_clip.with_pose(with_beard)

    return {clip: (lambda rig, clip=clip, spec=spec: hung(rig, clip, spec)) for clip, spec in clips.items()}


class Haft:
    def __init__(self, rig, hand='r'):
        held = rig.held(hand)
        if held is None:
            raise RuntimeError(f'hand_{hand} holds nothing: say what it holds with hold()')
        self.rig = rig
        self.hand, self.off = hand, ('l' if hand == 'r' else 'r')
        self.grip, self.head, self.axis, self.face = held
        self.wrist = rig.joint(f'wrist_{hand}')
        self.off_wrist = rig.joint(f'wrist_{self.off}')
        self.at = (rig.joint(f'fist_{self.off}') - self.grip).dot(self.axis)
        self.top = (self.head - self.grip).length - 0.15
        upper, lower, _ = LIMBS[f'arm_{self.off}']
        self.lengths = (rig.length(upper), rig.length(lower))
        self.elbow = rig.rest[f'elbow_{self.off}']

    def held_at(self, at, axis, face):
        turn = self.rig.aim(self.hand, axis, face)
        return Vector(at) - turn @ (self.grip - self.wrist), turn

    def on(self, ch, low=0.12, motions=None):
        motions = motions or self.rig.solve(ch)
        weapon, chest = motions[f'hand_{self.hand}'], motions['spine']
        shoulder = np.array(chest(self.rig.joint(f'shoulder_{self.off}')))
        along = np.array(weapon.turn @ self.axis)
        held = np.array(weapon(self.off_wrist))
        slide = np.linspace(low - self.at, self.top - self.at, 241)
        far = np.linalg.norm(held + slide[:, None] * along - shoulder, axis=1)
        l1, l2 = self.lengths
        short = np.maximum(far - (l1 + l2) * 0.998, abs(l1 - l2) * 1.002 - far).clip(0.0)
        reached = np.flatnonzero(short == 0)
        i = reached[np.abs(slide[reached]).argmin()] if len(reached) else int(short.argmin())
        o = self.off
        channels = {f'hand_{o}_at': Vector(held + slide[i] * along), f'hand_{o}_aim': weapon.turn.copy(),
                    f'hand_{o}_world': 1.0, f'elbow_{o}': chest.turn @ self.elbow}
        return channels, float(short[i])


def both_hands(clips, hand='r', held=('idle', 'move', 'attack', 'cast'), low=0.12):
    def gripped(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        if clip not in held:
            return made_clip
        h = Haft(rig, hand)
        pose = made_clip.pose

        def holding_on(f):
            ch = pose(f)
            ch.update(h.on(ch, low)[0])
            return ch

        short = [(f, h.on(pose(f), low)[1]) for f in range(made_clip.frames + 1)]
        short = [(f, d) for f, d in short if d > 1e-3]
        if short:
            model = rig.armature.children[0].name if rig.armature and rig.armature.children else 'the model'
            print(f'WARNING {model}: in {clip} hand_{h.off} falls up to {max(d for _, d in short):.3f} short of '
                  f'the haft, in frames {", ".join(str(f) for f, _ in short)}')
        return made_clip.with_pose(holding_on)

    return {clip: (lambda rig, clip=clip, spec=spec: gripped(rig, clip, spec)) for clip, spec in clips.items()}


def haft_blow(rig, hand, seconds, mark, frame, path, body, crouch, apart=0.24):
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    middle = (rig.joint('shoulder_l') + rig.joint('shoulder_r')) / 2
    reach = min(rig.reach('arm_l'), rig.reach('arm_r'))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    aims = [b.out(*aim).normalized() for _, _, _, aim, _ in path]
    swung = [i for i, key in enumerate(path) if key[0] <= frame]
    faces = leading(aims[:len(swung)])
    for i in range(len(swung), len(path)):
        down = faces[len(swung) - 1]
        faces.append((down - down.dot(aims[i]) * aims[i]).normalized())
    for (f, ease, (x, y, z), _, elbow), aim, face in zip(path, aims, faces):
        wrist, turn = h.held_at(middle + reach * b.out(x, y, z) - apart / 2 * aim, aim, face)
        k.key(f, ease, **b.arm(hand, wrist, turn, elbow, world=1.0))
    for f, ease, hips, spine, head in body:
        k.key(f, ease, hips=V(hips[0], 0, b.yaw(hips[1])), spine=V(spine[0], 0, b.yaw(spine[1])),
              head=V(head[0], 0, b.yaw(head[1])))
    for f, ease, low, ahead in crouch:
        k.key(f, ease, hips_at=V(0, -ahead * leg, -low * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={mark: frame})


@style('attack', 'smite')
def smite(rig, hand='r', seconds=0.6, beard=False):
    if beard:
        return haft_blow(rig, hand, seconds, 'strike', BLOW, *beard_smite(BLOW))
    path = [
        (0, 'smooth', (-0.34, -0.46, 0.22), (-0.35, 0.55, 0.76), (0.7, 0.3, -0.5)),
        (1, 'in', (-0.26, -0.56, 0.22), (-0.5, 0.05, 0.86), (0.7, 0.3, -0.5)),
        (2, 'in', (-0.12, -0.66, 0.16), (-0.82, -0.3, 0.48), (0.6, 0.4, -0.5)),
        (BLOW, 'in', (0.0, -0.72, 0.14), (-0.8, -0.36, -0.46), (0.6, 0.4, -0.6)),
        (BLOW + 2, 'out', (-0.02, -0.7, 0.16), (-0.8, -0.34, -0.4), (0.6, 0.4, -0.6)),
        (BLOW + 5, 'smooth', (-0.02, -0.7, 0.17), (-0.8, -0.34, -0.38), (0.6, 0.4, -0.6)),
        (BLOW + 10, 'smooth', (-0.06, -0.66, 0.12), (-0.8, -0.2, 0.2), (0.6, 0.4, -0.5)),
    ]
    body = [
        (0, 'smooth', (-2, -10), (-8, -18), (5, 12)),
        (1, 'in', (0, -6), (-3, -10), (3, 6)),
        (2, 'in', (2, -2), (6, -3), (0, 0)),
        (BLOW, 'in', (4, 0), (16, 0), (-8, -8)),
        (BLOW + 2, 'out', (4, 0), (14, 0), (-7, -7)),
        (BLOW + 5, 'smooth', (3, 0), (13, 0), (-6, -6)),
        (BLOW + 10, 'smooth', (1, -1), (6, -2), (-2, -2)),
    ]
    crouch = [(0, 'smooth', 0.03, -0.02), (2, 'in', 0.06, 0.02), (BLOW, 'in', 0.1, 0.05),
              (BLOW + 2, 'out', 0.09, 0.05), (BLOW + 5, 'smooth', 0.085, 0.045),
              (BLOW + 10, 'smooth', 0.04, 0.02)]
    return haft_blow(rig, hand, seconds, 'strike', BLOW, path, body, crouch)


@style('cast', 'slam')
def slam(rig, hand='r', seconds=0.8, height=4, beard=False):
    if beard:
        return haft_blow(rig, hand, seconds, 'height', height, *beard_slam(height))
    path = [
        (0, 'smooth', (-0.36, -0.42, 0.28), (-0.3, 0.5, 0.82), (0.7, 0.3, -0.4)),
        (height - 2, 'in', (-0.28, -0.52, 0.26), (-0.45, 0.1, 0.89), (0.7, 0.3, -0.4)),
        (height - 1, 'in', (-0.14, -0.64, 0.18), (-0.82, -0.25, 0.5), (0.6, 0.4, -0.5)),
        (height, 'in', (0.0, -0.72, 0.12), (-0.72, -0.3, -0.62), (0.6, 0.4, -0.6)),
        (height + 3, 'out', (-0.01, -0.71, 0.14), (-0.73, -0.3, -0.58), (0.6, 0.4, -0.6)),
        (height + 12, 'smooth', (-0.01, -0.71, 0.15), (-0.73, -0.3, -0.57), (0.6, 0.4, -0.6)),
        (height + 16, 'smooth', (-0.06, -0.66, 0.12), (-0.8, -0.2, 0.1), (0.6, 0.4, -0.5)),
    ]
    body = [
        (0, 'smooth', (-3, -12), (-10, -20), (4, 14)),
        (height - 2, 'in', (-1, -6), (-5, -10), (2, 6)),
        (height - 1, 'in', (3, -2), (8, -3), (-2, 0)),
        (height, 'in', (8, 0), (20, 0), (-10, -8)),
        (height + 3, 'out', (7, 0), (18, 0), (-9, -7)),
        (height + 12, 'smooth', (7, 0), (17, 0), (-8, -6)),
        (height + 16, 'smooth', (3, -1), (8, -1), (-3, -2)),
    ]
    crouch = [(0, 'smooth', -0.02, -0.02), (height - 2, 'in', 0.0, 0.0), (height - 1, 'in', 0.06, 0.03),
              (height, 'in', 0.14, 0.06), (height + 3, 'out', 0.12, 0.06), (height + 12, 'smooth', 0.115, 0.055),
              (height + 16, 'smooth', 0.05, 0.02)]
    return haft_blow(rig, hand, seconds, 'height', height, path, body, crouch)


def beard_smite(strike):
    s = strike
    path = [
        (0, 'smooth', (-0.04, -0.76, 0.33), (-0.56, 0.49, 0.67), (0.7, 0.3, -0.5)),
        (s - 2, 'in', (-0.02, -0.82, 0.31), (-0.73, 0.34, 0.59), (0.7, 0.3, -0.5)),
        (s - 1, 'in', (0.25, -0.89, 0.13), (-0.98, -0.05, 0.21), (0.6, 0.4, -0.5)),
        (s, 'in', (0.23, -0.94, -0.03), (-0.88, -0.27, -0.37), (0.6, 0.4, -0.6)),
        (s + 2, 'out', (0.23, -0.94, 0.0), (-0.87, -0.25, -0.44), (0.6, 0.4, -0.6)),
        (s + 5, 'smooth', (0.23, -0.94, 0.0), (-0.89, -0.23, -0.41), (0.6, 0.4, -0.6)),
        (s + 10, 'smooth', (0.18, -0.89, -0.11), (-0.95, -0.05, 0.32), (0.6, 0.4, -0.5)),
    ]
    body = [
        (0, 'smooth', (-3, -8), (-10, -8), (6, 8)),
        (s - 2, 'in', (-1, -5), (-4, -5), (3, 4)),
        (s - 1, 'in', (2, -2), (4, -2), (0, 0)),
        (s, 'in', (4, 0), (7, 0), (4, -6)),
        (s + 2, 'out', (4, 0), (7, 0), (4, -5)),
        (s + 5, 'smooth', (3, 0), (6, 0), (3, -4)),
        (s + 10, 'smooth', (1, -1), (4, -2), (0, -2)),
    ]
    crouch = [(0, 'smooth', -0.03, -0.02), (s - 1, 'in', 0.06, 0.0), (s, 'in', 0.14, -0.03),
              (s + 2, 'out', 0.13, -0.03), (s + 5, 'smooth', 0.12, -0.03), (s + 10, 'smooth', 0.05, -0.01)]
    return path, body, crouch


def beard_slam(height):
    h = height
    path = [
        (0, 'smooth', (-0.06, -0.76, 0.37), (-0.57, 0.49, 0.66), (0.7, 0.3, -0.4)),
        (h - 2, 'in', (-0.04, -0.8, 0.38), (-0.67, 0.42, 0.61), (0.7, 0.3, -0.4)),
        (h - 1, 'in', (0.26, -0.91, 0.2), (-0.95, -0.05, 0.32), (0.6, 0.4, -0.5)),
        (h, 'in', (0.23, -0.94, 0.05), (-0.9, 0.0, -0.44), (0.6, 0.4, -0.6)),
        (h + 3, 'out', (0.23, -0.94, 0.06), (-0.9, 0.0, -0.43), (0.6, 0.4, -0.6)),
        (h + 12, 'smooth', (0.23, -0.94, 0.06), (-0.91, 0.0, -0.42), (0.6, 0.4, -0.6)),
        (h + 16, 'smooth', (0.18, -0.89, -0.11), (-0.95, -0.05, 0.32), (0.6, 0.4, -0.5)),
    ]
    body = [
        (0, 'smooth', (-4, -8), (-10, -8), (7, 8)),
        (h - 2, 'in', (-2, -5), (-6, -5), (4, 4)),
        (h - 1, 'in', (3, -2), (5, -2), (0, 0)),
        (h, 'in', (7, 0), (8, 0), (5, -6)),
        (h + 3, 'out', (6, 0), (8, 0), (5, -5)),
        (h + 12, 'smooth', (6, 0), (7, 0), (4, -4)),
        (h + 16, 'smooth', (2, -1), (4, -1), (0, -2)),
    ]
    crouch = [(0, 'smooth', -0.05, -0.02), (h - 2, 'in', -0.02, 0.0), (h - 1, 'in', 0.06, 0.0),
              (h, 'in', 0.18, -0.03), (h + 3, 'out', 0.16, -0.03), (h + 12, 'smooth', 0.15, -0.03),
              (h + 16, 'smooth', 0.05, -0.01)]
    return path, body, crouch


def let_down(rig, b, off, ahead, droop, swing):
    across = rig.joint('shoulder_l') - rig.joint('shoulder_r')
    front = V(across.y, -across.x, 0).normalized()
    at = b.wrist(off, 0.0, 0.03 * swing, -0.3 * droop) + ahead * rig.reach(f'arm_{off}') * front
    down = turned(V(-0.45, -0.4, -0.8), (6 * swing, 0, 0))
    return at, b.aim(down, (0.0, -1.0, 0.3), off), (0.6, 0.5, -0.6)


@style('cast', 'flurry')
def flurry(rig, bow='l', seconds=0.8, height=3, shots=5, every=3, deeper=0.5, recoil=0.7, snap=(0.08, 0.1, 0.03),
           sweep=0.0, string='string', arrow='arrow', point=0.0, surf=0.0, apart=0.16, board=0.06):
    w = Bow(rig, bow, string, arrow)
    b = Body(rig, bow)
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    looses = [height + i * every for i in range(shots)]
    last = looses[-1]
    back = last + 4
    if every < 3 or back > n - 3:
        raise ValueError('a flurry needs 3 frames a shot and 3 after the hand is back on the string')

    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(height - 1, 'smooth', **w.swung(0, 0.012), spine=V(-1.5, 0, 0), hips_at=V(0, 0.005, -0.03 * leg))
    for i, f in enumerate(looses):
        k.key(f, 'in', **w.swung(0, 0.03 * recoil, 0.0, 4 * recoil), spine=V(-0.5, 0, 0),
              hips_at=V(0, 0.012, -0.035 * leg))
        if f != last:
            k.key(f + every - 1, 'out', **w.swung(0, 0.012), spine=V(-1.5, 0, 0), hips_at=V(0, 0.005, -0.03 * leg))
        if sweep:
            turn = sweep * (i / max(1, shots - 1) - 0.5)
            k.key(f - 1 if i else 0, 'smooth', spine=V(-1.5, 0, b.yaw(-0.6 * turn)), hips=V(0, 0, b.yaw(-0.4 * turn)))
            k.key(f, 'in', spine=V(-0.5, 0, b.yaw(-0.6 * turn)))
    k.key(last + 3, 'out', **w.swung(-2, 0.02 * recoil, 0.01, 10 * recoil), spine=V(0, 0, 0), head=V(1, 0, 0))
    if point:
        k.key(back, 'smooth', **w.pointed(-2, 0.0, 0.01, 10 * recoil, point))
    k.key(n, **b.still())
    keyed = kept(rig, k, ahead=True)

    s_keys = Keys().key(0, s=0.0).key(height - 1, s=-deeper)
    on = Keys().key(height - 1, u=1.0)
    for f in looses:
        s_keys.key(f, 'linear', s=1.0)
        on.key(f, 'linear', u=0.0)
        if f != last:
            s_keys.key(f + 1, 'linear', s=0.3).key(f + every - 1, 'smooth', s=-deeper)
            on.key(f + 1, 'linear', u=1.0)
    s_keys.key(back, s=1.0).key(n - 1, 'smooth', s=0.0).key(n, s=0.0)
    on.key(last + 2, u=0.0).key(back, 'smooth', u=1.0)
    released = w.wrist + b.out(*snap, draw)
    hand = Keys().key(height, at=released).key(last, at=released)
    hand.key(last + 2, 'out', at=released - 0.05 * w.aim + V(0, 0, 0.04))
    hidden = {f for loose in looses for f in range(loose, loose + 1 if loose != last else back)}
    riding = Keys().key(0, u=0.0).key(height, 'smooth', u=1.0).key(last + 3, u=1.0).key(n, 'smooth', u=0.0)

    def pose(f):
        ch = keyed(f)
        if surf:
            u = riding.value('u', f)
            ch['hips_at'] = ch['hips_at'] + u * V(0, 0, board - surf * leg)
            for side, ahead in ((bow, -1), (draw, 1)):
                ch[f'foot_{side}_at'] = ch[f'foot_{side}_at'] + u * V(0, ahead * apart * leg, board)
        s = s_keys.value('s', f)
        w.strung(ch, s, nocked=f not in hidden)
        motions = rig.solve(ch)
        on_string = w.on_string(ch, s, motions)
        u = on.value('u', f) if f >= height - 1 else 1.0
        if u >= 1.0:
            ch.update(on_string)
        else:
            chest = motions['spine']
            ch[f'hand_{draw}_at'] = chest(hand.value('at', f)).lerp(on_string[f'hand_{draw}_at'], u)
            ch[f'hand_{draw}_aim'] = chest.turn.slerp(on_string[f'hand_{draw}_aim'], u)
            ch[f'hand_{draw}_world'] = 1.0
            ch[f'elbow_{draw}'] = on_string[f'elbow_{draw}']
        if w.arrow and w.quiver and f in hidden:
            w.arrow_to(ch, rig.solve(ch), *w.stowed(rig.solve(ch)))
        return ch

    return Clip(n, pose, marks={'height': height}, hits=looses)


@style('attack', 'bolt')
def bolt(rig, hand='r', seconds=0.6, rise=10.0, reach=1.0, lunge=1.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    ln = lunge
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    up = math.radians(rise)
    facing = V(0, -math.cos(up), math.sin(up))
    raised = b.aim((0.0, -0.25, 1.0), (0.0, -1.0, 0.25))
    k.key(0, **b.arm(hand, b.near(0.28, 0.26, 0.26), raised, (0.8, 0.4, -0.4), world=1.0),
          **b.arm(off, b.wrist(off, 0.06, -0.2, 0.12)), spine=V(-8 * ln, 0, b.yaw(28)), hips=V(-2, 0, b.yaw(10)),
          hips_at=V(0, 0.035 * ln * leg, -0.035 * leg), head=V(4, 0, b.yaw(-18)), cape=V(-6, 0, 0))
    k.key(1, 'in', **{f'hand_{hand}_at': b.near(0.28, 0.22, 0.24)}, spine=V(-7 * ln, 0, b.yaw(26)))
    k.key(2, 'in', **{f'hand_{hand}_at': b.near(0.18, -0.45, 0.18)}, spine=V(2 * ln, 0, b.yaw(4)),
          hips=V(0, 0, b.yaw(2)), hips_at=V(0, -0.02 * ln * leg, -0.045 * leg))
    thrust = b.rig.aim(hand, turned(V(0, -0.25, 1.0), (rise - 90 + 14, 0, 0)), facing)
    k.key(BLOW, 'in', **b.arm(hand, b.near(0.02, -1.0 - reach / 2, 0.04), thrust, (0.8, 0.2, -0.6), world=1.0),
          **b.arm(off, b.wrist(off, 0.16, 0.32, 0.08)), spine=V(13 * ln, 0, b.yaw(-22)), hips=V(3, 0, b.yaw(-9)),
          hips_at=V(0, -0.11 * ln * leg, -0.07 * leg), head=V(-8, 0, b.yaw(12)), cape=V(12, 0, 0))
    k.key(BLOW + 4, 'out', **b.arm(hand, b.near(0.02, -1.0 - reach / 3, 0.03), thrust, (0.8, 0.2, -0.6), world=1.0),
          **b.arm(off, b.wrist(off, 0.14, 0.28, 0.06)), spine=V(11 * ln, 0, b.yaw(-19)),
          hips_at=V(0, -0.1 * ln * leg, -0.065 * leg))
    k.key(BLOW + 8, 'smooth', **b.arm(hand, b.near(-0.06, -0.75, 0.02), thrust, (0.8, 0.2, -0.6), world=1.0),
          **b.arm(off, b.wrist(off, 0.06, 0.1, 0.02)), spine=V(5 * ln, 0, b.yaw(-8)),
          hips_at=V(0, -0.05 * ln * leg, -0.035 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    grip, tip, _, face = rig.held(hand)
    return Clip(n, k, marks={'strike': BLOW}, muzzle=(f'hand_{hand}', grip.lerp(tip, 0.5) + 0.04 * face))


@style('cast', 'beacon')
def beacon(rig, hand='r', seconds=0.8, height=5, out=0.1):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    upright = b.aim((0.0, -0.05, 1.0), (0.0, -1.0, 0.0))
    k.key(0, **b.arm(hand, b.near(-0.3, -0.6, -0.2), upright, (0.8, 0.3, -0.5), world=1.0),
          **b.arm(off, b.wrist(off, -0.04, -0.06, 0.06)), spine=V(8, 0, b.yaw(-6)), head=V(10, 0, 0),
          hips_at=V(0, 0, -0.05 * leg))
    k.key(2, 'smooth', **{f'hand_{hand}_at': b.near(0.3, -0.4, 0.45)})
    k.key(height, 'out', **b.arm(hand, b.near(out, -0.12, 0.98), upright, (0.9, 0.2, -0.3), world=1.0),
          **b.arm(off, b.wrist(off, 0.25, -0.1, 0.05)), spine=V(-8, 0, 0), head=V(-14, 0, 0),
          hips_at=V(0, 0, 0.02 * leg), cape=V(6, 0, 0))
    k.key(n - 6, **b.arm(hand, b.near(out, -0.11, 0.95), upright, (0.9, 0.2, -0.3), world=1.0), spine=V(-7, 0, 0),
          head=V(-12, 0, 0), hips_at=V(0, 0, 0.012 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


def robed(clips, bone='robe', share=0.8, sway=0.4, kick=0.25):
    def wrapped(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose
        top = rig.joint(rig.bones[bone][1])
        pelvis = rig.joint('pelvis')
        knees = {s: rig.joint(f'knee_{s}') for s in ('l', 'r')}
        apart = knees['l'].x - knees['r'].x

        def with_robe(f):
            ch = pose(f)
            motions = rig.solve(ch)
            hips = motions['hips']
            pitch, tilt, yaw = ch.get('hips', (0, 0, 0))
            back = hips.turn.inverted()
            ahead = {s: (back @ (motions[f'shin_{s}'].at - hips.at) + pelvis - knees[s]).y for s in ('l', 'r')}
            twist = math.degrees(math.atan2(ahead['l'] - ahead['r'], apart))
            ch[bone] = V((1 - share) * pitch, (1 - share) * tilt + kick * sway * twist, yaw + sway * twist)
            ch[f'{bone}_at'] = hips(top) - top
            low = rig.lowest(ch, [bone])
            if low < -TOUCH:
                ch[f'{bone}_at'] = ch[f'{bone}_at'] + V(0, 0, -low)
            return ch

        return made_clip.with_pose(with_robe)

    return {clip: (lambda rig, clip=clip, spec=spec: wrapped(rig, clip, spec)) for clip, spec in clips.items()}


@style('cast', 'grasp')
def grasp(rig, hand='r', seconds=0.7, height=4, reach=1.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **b.arm(off, b.near(0.3, 0.12, 0.08, off), b.tip(-30), (0.9, 0.4, -0.2)),
          **b.arm(hand, b.wrist(hand, 0.06, 0.14, -0.06), b.tip(-10)),
          hips_at=V(0, 0.04 * leg, 0.0), hips=V(-3, 0, b.yaw(-8)), spine=V(-12, 0, b.yaw(-16)),
          head=V(-6, 0, b.yaw(10)), cape=V(-6, 0, 0))
    k.key(height, 'in', **b.arm(off, b.near(-0.1, -1.0 * reach, 0.34, off), b.tip(-4), (0.8, 0.2, -0.6)),
          hips_at=V(0, -0.14 * leg, -0.05 * leg), hips=V(4, 0, b.yaw(8)), spine=V(14, 0, b.yaw(18)),
          head=V(-16, 0, b.yaw(-8)), cape=V(10, 0, 0))
    k.key(height + 3, 'out', **b.arm(off, b.near(-0.1, -0.96 * reach, 0.3, off), b.tip(8)),
          spine=V(16, 0, b.yaw(16)), head=V(-14, 0, b.yaw(-7)), hips_at=V(0, -0.13 * leg, -0.06 * leg))
    k.key(n - 7, **b.arm(off, b.near(-0.08, -0.9 * reach, 0.26, off), b.tip(12)), spine=V(14, 0, b.yaw(14)),
          head=V(-11, 0, b.yaw(-6)), hips_at=V(0, -0.12 * leg, -0.055 * leg))
    k.key(n, **b.still())
    return Clip(n, k, marks={'height': height})


@style('cast', 'riposte')
def riposte(rig, hand='r', seconds=0.8, height=5, reach=1.0, rise=12.0, out=20.0, cover=1.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    up = b.aim((0.0, 0.05, 1), (-0.1, -1, 0.1), off)
    aside = b.aim((0.15, 0.0, 1), (0.45, -0.9, 0.0), off)
    t = math.radians(rise)
    outward = (0, 0, b.yaw(out))
    ahead = b.rig.aim(hand, turned(V(0, -math.cos(t), math.sin(t)), outward), b.out(1, 0, 0))
    cocked = b.rig.aim(hand, turned(V(0, -0.6, 0.8), outward), b.out(1, 0, 0))
    shoulder, arm = rig.joint(f'shoulder_{hand}'), rig.reach(f'arm_{hand}')

    def near(x, y, z):
        return shoulder + arm * turned(b.out(x, y, z), outward)

    k.key(0, **b.arm(off, b.near(-0.35 * cover, -0.8, 0.02, off), up, (0.8, 0.1, -0.6)),
          **b.arm(hand, near(0.15, 0.2, 0.12), cocked, (0.8, 0.4, -0.4), world=1.0),
          hips_at=V(0, 0.02 * leg, -0.1 * leg), hips=V(2, 0, b.yaw(6)), spine=V(6, 0, b.yaw(14)),
          head=V(-4, 0, b.yaw(-10)), cape=V(-4, 0, 0))
    k.key(height - 3, 'out', **b.arm(off, b.near(-0.35 * cover, -0.84, 0.0, off), up),
          **b.arm(hand, near(0.18, 0.24, 0.1), cocked, (0.8, 0.4, -0.4), world=1.0),
          hips_at=V(0, 0.03 * leg, -0.12 * leg), spine=V(8, 0, b.yaw(16)))
    k.key(height, 'in', **b.arm(off, b.near(0.1, -0.62, -0.08, off), aside, (0.8, 0.2, -0.6)),
          **b.arm(hand, near(0.0, -1.0 * reach, 0.12), ahead, (0.6, 0.5, -0.5), world=1.0),
          hips_at=V(0, -0.16 * leg, -0.09 * leg), hips=V(4, 0, b.yaw(-8)), spine=V(14, 0, b.yaw(-16)),
          head=V(-10, 0, b.yaw(8)), cape=V(10, 0, 0))
    k.key(height + 3, 'out', **b.arm(hand, near(0.0, -0.96 * reach, 0.1), ahead, (0.6, 0.5, -0.5), world=1.0),
          hips_at=V(0, -0.15 * leg, -0.085 * leg), spine=V(13, 0, b.yaw(-15)))
    k.key(n - 7, **b.arm(hand, near(0.05, -0.7, 0.05), ahead, (0.6, 0.5, -0.5), world=1.0),
          **b.arm(off, b.near(0.0, -0.6, -0.1, off), aside), hips_at=V(0, -0.06 * leg, -0.05 * leg),
          spine=V(6, 0, b.yaw(-6)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


def staff_at(p, at, axis, world=1.0):
    turn = p.axis.rotation_difference(Vector(axis).normalized())
    return p.channels(Vector(at) - turn @ (p.grip - p.wrist), turn, world)


def staff_way(b, p, lean, inward=0.0, out=0.0):
    return turn_of((0, 0, b.yaw(-inward))) @ turn_of((0, b.yaw(out), 0)) @ turn_of((lean, 0, 0)) @ p.axis


@style('attack', 'point')
def point(rig, hand='r', seconds=0.6, tip=55.0, inward=18.0, back=30.0, rise=0.65, thrust=0.3, lunge=1.0):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    reach = rig.reach(f'arm_{hand}')
    ln = lunge
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def staff(x, y, z, lean, inward_=0.0):
        return staff_at(p, p.grip + reach * b.out(x, y, z), staff_way(b, p, lean, inward_))

    k.key(0, **staff(0.08, 0.22, 0.15, -back), **b.arm(off, b.wrist(off, 0.06, -0.2, 0.1)),
          hips_at=V(0, 0.03 * ln * leg, -0.03 * leg), hips=V(-2, 0, b.yaw(8)), spine=V(-8 * ln, 0, b.yaw(18)),
          head=V(5, 0, b.yaw(-12)), cape=V(-6, 0, 0))
    k.key(1, 'in', **staff(0.06, 0.12, 0.5 * rise, -back * 0.3), spine=V(-6 * ln, 0, b.yaw(12)))
    k.key(2, 'in', **staff(-0.04, -0.08, 0.9 * rise, 0.7 * tip, inward), spine=V(4 * ln, 0, b.yaw(0)),
          hips=V(1, 0, b.yaw(0)), hips_at=V(0, -0.03 * ln * leg, -0.045 * leg))
    k.key(BLOW, 'in', **staff(-0.1, -thrust, rise, tip, inward), **b.arm(off, b.wrist(off, 0.14, 0.3, 0.12)),
          hips_at=V(0, -0.11 * ln * leg, -0.07 * leg), hips=V(3, 0, b.yaw(-6)), spine=V(14 * ln, 0, b.yaw(-14)),
          head=V(-10, 0, b.yaw(8)), cape=V(12, 0, 0))
    k.key(BLOW + 3, 'out', **staff(-0.1, -0.94 * thrust, 0.96 * rise, tip - 3, inward),
          **b.arm(off, b.wrist(off, 0.13, 0.27, 0.1)), spine=V(12 * ln, 0, b.yaw(-12)),
          hips_at=V(0, -0.1 * ln * leg, -0.065 * leg))
    k.key(BLOW + 7, 'smooth', **staff(-0.06, -0.6 * thrust, 0.8 * rise, tip * 0.7, inward * 0.8),
          **b.arm(off, b.wrist(off, 0.06, 0.12, 0.04)), spine=V(6 * ln, 0, b.yaw(-6)),
          hips_at=V(0, -0.05 * ln * leg, -0.04 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW}, muzzle=(f'hand_{hand}', rig.joint(f'tip_{hand}')))


@style('cast', 'bar')
def bar(rig, hand='r', seconds=0.8, height=4, ahead=0.45, lift=0.65, back=15.0, lean=8.0, thrust=True):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def raised(up, lean_, forward=0.0):
        return staff_at(p, p.grip + V(0, -forward * leg, up), staff_way(b, p, lean_))

    strike = p.butt + V(0, -ahead * leg, 0)
    k.key(0, **raised(lift, -back), **b.arm(off, b.wrist(off, 0.06, 0.1, 0.1), b.tip(-10)),
          hips_at=V(0, 0.01 * leg, 0.01 * leg), hips=V(-2, 0, b.yaw(3)), spine=V(-8, 0, b.yaw(6)),
          head=V(-10, 0, b.yaw(-4)), cape=V(-4, 0, 0))
    k.key(2, 'out', **raised(lift * 1.05, -back - 3, -0.04), spine=V(-9, 0, b.yaw(4)), head=V(-11, 0, 0))
    k.key(height - 1, 'in', **raised(lift * 0.35, lean * 0.5, 0.5 * ahead), spine=V(5, 0, b.yaw(0)),
          hips_at=V(0, -0.02 * leg, -0.06 * leg))
    k.key(height, 'in', **p.leaning(strike, lean, V(0, 1, 0)),
          hips_at=V(0, -0.06 * leg, -0.15 * leg), hips=V(4, 0, b.yaw(-2)), spine=V(16, 0, b.yaw(-6)),
          head=V(-12, 0, b.yaw(4)), cape=V(10, 0, 0))
    if thrust:
        k.key(height, 'in', **b.arm(off, b.near(0.22, -0.72, 0.5, off), b.tip(-60), (0.8, 0.0, -0.6)))
        k.key(n - 6, **b.arm(off, b.near(0.2, -0.68, 0.44, off), b.tip(-50)))
    k.key(height + 3, 'out', hips_at=V(0, -0.055 * leg, -0.14 * leg), spine=V(14, 0, b.yaw(-5)))
    k.key(n - 6, **p.leaning(strike, lean, V(0, 1, 0)), hips_at=V(0, -0.035 * leg, -0.1 * leg),
          spine=V(10, 0, b.yaw(-4)), head=V(-8, 0, b.yaw(3)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


@style('cast', 'hurl')
def hurl(rig, hand='r', seconds=0.8, height=4, tip=58.0, inward=12.0, lift=0.35, gaze=True):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    reach = rig.reach(f'arm_{hand}')
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def staff(x, y, z, lean, inward_=0.0):
        return staff_at(p, p.grip + reach * b.out(x, y, z), staff_way(b, p, lean, inward_))

    up = lift / reach
    k.key(0, **staff(0.12, 0.05, up, -5), hips_at=V(0, 0, 0.01 * leg), hips=V(0, 0, b.yaw(-3)),
          spine=V(-2, 0, b.yaw(-6)), head=V(18, 0, b.yaw(-16)), cape=V(-3, 0, 0))
    if gaze:
        k.key(0, **b.arm(off, b.near(-0.3, -0.75, -0.12, off), None, (0.8, 0.0, -0.6)))
        k.key(2, **b.arm(off, b.near(-0.28, -0.73, -0.08, off)))
    k.key(2, 'out', **staff(0.12, 0.1, up * 1.04, -22), hips=V(-1, 0, b.yaw(4)), spine=V(-8, 0, b.yaw(8)),
          head=V(-4, 0, b.yaw(6)))
    k.key(height - 1, 'in', **staff(0.05, -0.05, up * 0.8, tip * 0.4, inward * 0.5), spine=V(2, 0, b.yaw(0)),
          hips=V(1, 0, b.yaw(0)))
    k.key(height, 'in', **staff(-0.02, -0.2, up * 0.6, tip, inward), **b.arm(off, b.wrist(off, 0.12, 0.2, -0.05)),
          hips_at=V(0, -0.07 * leg, -0.06 * leg), hips=V(3, 0, b.yaw(-6)), spine=V(14, 0, b.yaw(-12)),
          head=V(-10, 0, b.yaw(6)), cape=V(10, 0, 0))
    k.key(height + 3, 'out', **staff(-0.02, -0.19, up * 0.58, tip - 3, inward), spine=V(12, 0, b.yaw(-10)),
          hips_at=V(0, -0.065 * leg, -0.055 * leg))
    k.key(n - 7, **staff(-0.02, -0.15, up * 0.5, tip - 10, inward * 0.8), spine=V(8, 0, b.yaw(-6)),
          hips_at=V(0, -0.04 * leg, -0.035 * leg))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'height': height})


@style('cast', 'flock')
def flock(rig, hand='l', seconds=0.8, height=4, bird='bird', lift=0.3, fly=(0.38, 0.55, 0.12), facing=-100.0):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())

    def raised(up, lean, out=0.0):
        return staff_at(p, p.grip + V(0, 0, up), staff_way(b, p, lean, 0.0, out))

    k.key(0, **p.planted(), **b.arm(off, b.wrist(off, -0.1, 0.05, -0.25), b.tip(10), (0.8, 0.3, -0.5)),
          hips_at=V(0, 0.01 * leg, -0.06 * leg), hips=V(3, 0, b.yaw(-4)), spine=V(9, 0, b.yaw(-8)),
          head=V(8, 0, b.yaw(-6)), cape=V(4, 0, 0))
    k.key(2, 'in', **raised(0.45 * lift, -2), **b.arm(off, b.near(0.1, -0.5, 0.35, off)), spine=V(2, 0, b.yaw(-3)),
          hips_at=V(0, 0, -0.03 * leg))
    k.key(height, 'out', **raised(lift, -6, 6), **b.arm(off, b.near(0.45, -0.42, 0.85, off), b.tip(-20), (0.9, 0.2, -0.3)),
          hips_at=V(0, 0, 0.02 * leg), hips=V(-2, 0, b.yaw(2)), spine=V(-10, 0, b.yaw(4)), head=V(-16, 0, b.yaw(2)),
          cape=V(8, 0, 0))
    k.key(height + 4, 'smooth', **raised(0.95 * lift, -5, 5), **b.arm(off, b.near(0.44, -0.4, 0.82, off)),
          spine=V(-9, 0, b.yaw(3)), head=V(-18, 0, b.yaw(0)))
    k.key(n - 8, **raised(0.8 * lift, -4, 4), **b.arm(off, b.near(0.4, -0.38, 0.7, off)), spine=V(-6, 0, b.yaw(2)),
          head=V(-12, 0, 0), hips_at=V(0, 0, 0.01 * leg))
    k.key(n - 2, 'smooth', **b.arm(off, b.wrist(off, 0.02, -0.02, 0.06)), spine=V(-1, 0, 0), head=V(-3, 0, 0))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})

    ahead, up, aside = fly
    flight = Keys()
    flight.key(height - 1, at=V(0, 0, 0), away=0.0)
    flight.key(height, 'out', at=b.out(0.2 * aside, -0.15 * ahead, 0.25 * up, off), away=0.6)
    flight.key(height + 5, 'out', at=b.out(0.8 * aside, -0.75 * ahead, 0.8 * up, off), away=1.0)
    flight.key(height + 10, 'smooth', at=b.out(aside, -ahead, up, off), away=1.0)
    flight.key(n - 5, 'smooth', at=b.out(0.5 * aside, -0.35 * ahead, 0.45 * up, off), away=0.8)
    flight.key(n - 1, 'out', at=V(0, 0, 0.01), away=0.1)
    flight.key(n, at=V(0, 0, 0), away=0.0)
    flying = turn_of((-18, 0, 0)) @ turn_of((0, 0, facing))

    def pose(f):
        ch = k(f)
        if f < height or f >= n:
            return ch
        perch = rig.solve(ch)[f'hand_{off}'].turn
        back = perch.inverted()
        ch[f'{bird}_at'] = back @ flight.value('at', f)
        ch[bird] = degrees_of(back @ perch.slerp(flying, flight.value('away', f)))
        return ch

    return Clip(n, pose, marks={'height': height})


def resting(clips, hand='l', bone='hips', held=('idle', 'move', 'attack')):
    def on(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        if clip not in held:
            return made_clip
        pose = made_clip.pose
        wrist = rig.joint(f'wrist_{hand}')
        elbow = rig.rest[f'elbow_{hand}']

        def rests(f):
            ch = pose(f)
            carrier = rig.solve(ch)[bone]
            ch[f'hand_{hand}_at'] = carrier(wrist)
            ch[f'hand_{hand}_aim'] = carrier.turn.copy()
            ch[f'hand_{hand}_world'] = 1.0
            ch[f'elbow_{hand}'] = carrier.turn @ elbow
            return ch

        return made_clip.with_pose(rests)

    return {clip: (lambda rig, clip=clip, spec=spec: on(rig, clip, spec)) for clip, spec in clips.items()}


@style('cast', 'riddle')
def riddle(rig, hand='r', seconds=0.7, height=4, wide=0.4, clear=0.3, up=(-0.05, -0.25, 0.1)):
    clip = lunge(rig, hand, seconds, height, wide=wide)
    k = clip.pose
    b = Body(rig, hand)
    off = b.off
    n = clip.frames
    k.key(0, **b.arm(off, b.wrist(off, -0.02, -0.05, 0.14), b.tip(-12)))
    k.key(height, 'in', **b.arm(off, b.wrist(off, *up), b.tip(10)))
    k.key(height + 6, 'smooth', **b.arm(off, b.wrist(off, *(0.8 * u for u in up)), b.tip(6)))
    twist = b.rig.aim(hand, V(0, -1, 0), V(0, 0, 1))
    k.key(n - 7, **b.arm(hand, b.near(clear, -0.6, -0.3), twist, (0.6, 0.5, -0.5), world=1.0))
    return clip


class Stone:
    def __init__(self, rig, hand='r', bone='stone', worn='hips'):
        if bone not in rig.bones or 'pouch' not in rig.joints:
            raise RuntimeError(f'a thrown stone needs a bone "{bone}" and the joint "pouch"')
        self.rig, self.hand, self.bone, self.worn = rig, hand, bone, worn
        self.head = rig.joint(rig.bones[bone][1])
        self.wrist = rig.joint(f'wrist_{hand}')
        self.pouch = rig.joint('pouch')

    def dip(self, b, hips_at=(0, 0, 0), rise=0.04):
        aim = self.rig.aim(self.hand, b.out(-0.3, 0.0, -0.95), b.out(-0.95, 0.0, 0.3))
        at = self.pouch + Vector(hips_at) + V(0, 0, rise) - aim @ (self.head - self.wrist)
        return b.arm(self.hand, at, aim, (0.7, 0.6, 0.0), world=1.0)

    def stowed(self, ch):
        motions = self.rig.solve(ch)
        parent = motions[self.rig.bones[self.bone][0]]
        worn = motions[self.worn]
        back = parent.turn.inverted()
        ch[self.bone] = degrees_of(back @ worn.turn)
        ch[f'{self.bone}_at'] = back @ (worn(self.pouch) - parent(self.head))
        return ch

    def thrown(self, pose, loose, fetch):
        def posed(f):
            ch = pose(f)
            if loose <= f < fetch:
                return self.stowed(ch)
            ch[self.bone] = V(0, 0, 0)
            ch[f'{self.bone}_at'] = V(0, 0, 0)
            return ch

        return posed


def stone_throw(rig, hand, seconds, mark, frame, path, body, stone, fetch_body):
    b = Body(rig, hand)
    s = Stone(rig, hand, stone)
    n = frames_for(seconds)
    leg = b.leg
    fetch = n - 9
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    faces = leading([b.out(*aim) for _, _, _, aim, _, _ in path])
    for (f, ease, at, aim, pitch, yaw), face in zip(path, faces):
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, b.out(*aim), face), (0.8, 0.4, -0.3), world=1.0),
              spine=V(pitch, 0, b.yaw(yaw)), hips=V(0, 0, b.yaw(yaw / 2)))
    for f, ease, channels in body:
        k.key(f, ease, **channels)
    clear = b.rig.aim(hand, b.out(0.1, -0.6, -0.8), b.out(-0.9, 0.2, -0.1))
    k.key(fetch - 3, 'smooth', **b.arm(hand, b.near(0.5, -0.7, -0.3), clear, (0.8, 0.4, -0.3), world=1.0))
    hips_at = V(0, -0.01 * leg, -0.05 * leg)
    k.key(fetch, 'smooth', **s.dip(b, hips_at), hips_at=hips_at, hips=V(0, 0, 0), **fetch_body)
    rising = b.rig.aim(hand, b.out(0.6, 0.1, 0.8), b.out(-0.2, 0.9, 0.1))
    k.key(fetch + 4, 'smooth', **b.arm(hand, b.near(0.55, 0.05, 0.2), rising, (0.8, 0.4, -0.3), world=1.0),
          spine=V(4, 0, b.yaw(6)), hips_at=V(0, 0, -0.02 * leg), head=V(4, 0, b.yaw(4)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, s.thrown(k, frame, fetch), marks={mark: frame}, muzzle=(f'hand_{hand}', s.head))


@style('attack', 'pelt')
def pelt(rig, hand='r', seconds=0.67, stone='stone', wide=0.0):
    b = Body(rig, hand)
    leg = b.leg
    path = [
        (0, 'smooth', (0.45 + wide, 0.42, 0.62), (0.25, 0.6, 0.76), -8, 22),
        (2, 'in', (0.36 + wide, -0.15, 0.86), (0.12, -0.45, 0.88), 2, 6),
        (BLOW, 'in', (0.12, -0.95, 0.42), (0.05, -0.95, 0.3), 12, -16),
        (BLOW + 3, 'out', (-0.02, -0.85, -0.05), (-0.05, -0.7, -0.7), 16, -18),
    ]
    body = [
        (0, 'smooth', dict(hips_at=V(0, 0.04 * leg, -0.03 * leg), head=V(4, 0, b.yaw(-14)))),
        (BLOW, 'in', dict(hips_at=V(0, -0.06 * leg, -0.06 * leg), head=V(-6, 0, b.yaw(10)))),
        (BLOW + 3, 'out', dict(hips_at=V(0, -0.06 * leg, -0.07 * leg))),
    ]
    fetch = dict(spine=V(6, 0, b.yaw(-4)), head=V(16, 0, b.yaw(10)))
    return stone_throw(rig, hand, seconds, 'strike', BLOW, path, body, stone, fetch)


@style('cast', 'skim')
def skim(rig, hand='r', seconds=0.8, height=4, stone='stone'):
    b = Body(rig, hand)
    leg = b.leg
    path = [
        (0, 'smooth', (0.62, 0.4, -0.35), (0.7, 0.55, -0.45), 12, 34),
        (2, 'in', (0.6, -0.3, -0.38), (0.9, -0.4, -0.15), 14, 14),
        (height, 'in', (0.12, -1.0, -0.4), (0.0, -1.0, 0.05), 18, -22),
        (height + 4, 'out', (-0.35, -0.82, -0.3), (-0.75, -0.62, -0.1), 16, -30),
    ]
    body = [
        (0, 'smooth', dict(hips_at=V(0, 0.03 * leg, -0.12 * leg), head=V(-6, 0, b.yaw(-20)))),
        (height, 'in', dict(hips_at=V(0, -0.08 * leg, -0.14 * leg), head=V(-8, 0, b.yaw(14)))),
        (height + 4, 'out', dict(hips_at=V(0, -0.09 * leg, -0.13 * leg))),
    ]
    fetch = dict(spine=V(6, 0, b.yaw(-4)), head=V(16, 0, b.yaw(10)))
    return stone_throw(rig, hand, seconds, 'height', height, path, body, stone, fetch)


def pinned(rig, ch, paw):
    ch[f'hand_{paw}_at'] = rig.joint(f'wrist_{paw}')
    ch[f'hand_{paw}_aim'] = Quaternion()
    ch[f'hand_{paw}_world'] = 1.0
    ch.pop(f'elbow_{paw}', None)
    return ch


def paw_down(clips, paw='l', held=('stun', 'victory')):
    def on(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        if clip not in held:
            return made_clip
        pose = made_clip.pose
        return made_clip.with_pose(grounded(rig, lambda f: pinned(rig, pose(f), paw)))

    return {clip: (lambda rig, clip=clip, spec=spec: on(rig, clip, spec)) for clip, spec in clips.items()}


def darting(u, turns=2, sharp=4.0):
    return math.tanh(sharp * math.sin(math.tau * turns * u)) / math.tanh(sharp)


@style('idle', 'lurk')
def lurk(rig, hand='r', paw='l', seconds=2.4, breath=1.0, look=8.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        pant = breath * wave(f, n, 6)
        rock = wave(f, n, 1)
        ch = b.planted()
        ch['hips_at'] = V(0.02 * leg * rock, 0, 0.004 * leg * pant)
        ch['hips'] = V(0, -2.0 * rock, 2.0 * wave(f, n, 1, 0.1))
        ch['spine'] = V(-1.5 * pant, 2.0 * rock, -2.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(1.5 * pant + 3.0 * wave(f, n, 2, 0.3), 2.0 * rock, look * darting(f / n + 0.1))
        ch.update(b.arm(hand, b.wrist(hand, 0, 0, 0.03 * wave(f, n, 3, 0.2)), b.tip(8.0 * wave(f, n, 3))))
        return pinned(rig, ch, paw)

    return Clip(n, pose, loop=True)


@style('move', 'scuttle')
def scuttle(rig, hand='r', paw='l', seconds=0.5, heavy=0.2, stride=0.32, lift=0.125, lean=6.0, reach=0.8, rise=0.08,
            splay=0.7, flat=0.3):
    clip = run(rig, hand, seconds, heavy=heavy, stride=stride, lift=lift, lean=lean, carry='high', off='steady')
    n = clip.frames
    leg = min(rig.reach('leg_l'), rig.reach('leg_r'))
    ground = running_cycle(leg, stride, n) * reach
    lands = (0.5 if paw == 'l' else 0.0) - 2 / n
    wrist = rig.joint(f'wrist_{paw}')
    span = HEX_SPACING * ground / 2
    knees = {}
    for s in ('l', 'r'):
        pole = rig.rest[f'knee_{s}']
        knees[f'knee_{s}'] = pole.lerp(V(pole.x, pole.y, 0).normalized(), splay).normalized()

    def pose(f):
        ch = clip.pose(f)
        ch.update(knees)
        for s in ('l', 'r'):
            pitch = ch[f'foot_{s}'].x
            ch[f'foot_{s}'] = V(flat * pitch, 0, 0)
            clearance = sole_lift(rig, s, flat * pitch) - sole_lift(rig, s, pitch)
            clearance += min(0.018, 0.003 * abs(pitch))
            ch[f'foot_{s}_at'] = ch[f'foot_{s}_at'] + V(0, 0, clearance)
        u = (f / n - lands) % 1.0
        if u < ground:
            at = V(0, -span + 2 * span * u / ground, 0)
        else:
            k = (u - ground) / (1 - ground)
            at = V(0, span - 2 * span * k * k * (3 - 2 * k), rise * leg * math.sin(math.pi * k))
        pinned(rig, ch, paw)
        ch[f'hand_{paw}_at'] = wrist + at
        ch[f'hand_{hand}_at'] += V(0, 0, 0.16 * leg)
        return ch

    return Clip(n, grounded(rig, pose), loop=True)


@style('attack', 'rake')
def rake(rig, hand='r', paw='l', seconds=0.53, wide=0.3):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    path = [
        (0, 'smooth', (0.25 + wide, 0.15, 0.6), (0.2, 0.3, 0.93), -12, 16),
        (2, 'in', (0.15 + wide, -0.55, 0.45), (0.15, -0.8, 0.3), -2, 6),
        (BLOW, 'in', (-0.05, -0.95, -0.15), (-0.15, -0.6, -0.8), 14, -12),
        (BLOW + 3, 'out', (-0.2, -0.85, -0.22), (-0.3, -0.45, -0.85), 16, -16),
        (BLOW + 6, 'smooth', (-0.18, -0.84, -0.2), (-0.3, -0.5, -0.8), 14, -14),
    ]
    faces = leading([b.out(*aim) for _, _, _, aim, _, _ in path])
    for (f, ease, at, aim, pitch, yaw), face in zip(path, faces):
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, b.out(*aim), face), (0.8, 0.3, -0.4), world=1.0),
              spine=V(pitch, 0, b.yaw(yaw)), hips=V(0, 0, b.yaw(yaw / 2)))
    k.key(0, hips_at=V(0, 0.03 * leg, 0.01 * leg), head=V(-8, 0, b.yaw(-8)))
    k.key(BLOW, 'in', hips_at=V(0, -0.06 * leg, -0.02 * leg), head=V(10, 0, b.yaw(8)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, grounded(rig, lambda f: pinned(rig, k(f), paw)), marks={'strike': BLOW})


@style('cast', 'bites')
def bites(rig, hand='r', paw='l', seconds=0.8, height=4, every=3, count=3):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys()
    k.key(0, **b.still())
    k.key(0, hips_at=V(0, 0.04 * leg, -0.02 * leg), spine=V(-10, 0, 0), head=V(-14, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0.12, 0.25), b.tip(-25), world=1.0))
    clutch = b.arm(hand, b.near(0.0, -1.0, -0.12), b.aim((0.05, -0.75, -0.65), (0, -0.65, 0.75)), (0.8, 0.3, -0.4),
                   world=1.0)
    last = height + (count - 1) * every
    k.key(height, 'in', **clutch)
    k.key(last, 'smooth', **clutch)
    for i in range(count):
        f = height + i * every
        turn = b.yaw(5 if i % 2 else -5)
        k.key(f, 'in', hips_at=V(0, -0.07 * leg, -0.03 * leg), spine=V(14, 0, turn), head=V(18, turn, 0))
        if i < count - 1:
            k.key(f + 2, 'out', hips_at=V(0, -0.035 * leg, -0.02 * leg), spine=V(6, 0, 0), head=V(-6, 0, 0))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, grounded(rig, lambda f: pinned(rig, k(f), paw)), marks={'height': height},
                hits=[height + i * every for i in range(count)])


@style('stun', 'cowed')
def cowed(rig, hand='r', paw='l', seconds=1.2, droop=0.5, sink=0.03):
    clip = dazed(rig, hand, seconds, droop=droop)
    n = clip.frames
    wrist = rig.joint(f'wrist_{hand}')

    def pose(f):
        ch = pinned(rig, clip.pose(f), paw)
        sway = V(0.02 * wave(f, n, 1), 0.01 * wave(f, n, 1, 0.25), 0.01 * wave(f, n, 1, 0.3))
        ch[f'hand_{hand}_at'] = wrist + sway - V(0, 0, sink)
        ch[f'hand_{hand}_aim'] = turn_of((6 + 4 * wave(f, n, 1, 0.1), 0, 4 * wave(f, n, 1)))
        ch[f'hand_{hand}_world'] = 1.0
        ch.pop(f'elbow_{hand}', None)
        low = rig.lowest(ch, [f'hand_{hand}'])
        if low < TOUCH:
            ch[f'hand_{hand}_at'] = ch[f'hand_{hand}_at'] + V(0, 0, TOUCH - low)
        return ch

    return Clip(n, grounded(rig, pose), loop=True)


@style('death', 'sprawl')
def sprawl(rig, hand='r', paw='l', seconds=0.5):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = paw
    k = Keys(lag={'head': 1})
    k.key(0, **pinned(rig, b.still(), paw))
    k.key(0, **{f'hand_{hand}_world': 1.0})
    k.key(3, 'out', hips_at=V(0, 0.03 * leg, 0.02 * leg), spine=V(-16, 0, b.yaw(6)), head=V(-22, 0, 0),
          **b.arm(hand, b.near(0.3, -0.2, 0.75), b.aim((0.2, 0.0, 1), (0, -1, 0)), (0.8, 0.3, -0.4), world=1.0))
    down = {}
    for s in ('l', 'r'):
        rest = rig.joint(f'ankle_{s}')
        down[f'foot_{s}_at'] = V(1.25 * rest.x, rest.y + 0.12 * leg, rest.z)
        down[f'foot_{s}'] = V(-30, 0, 0)
    wrist = rig.joint(f'wrist_{hand}')
    k.key(n, 'in', **down, hips_at=V(0, -0.02 * leg, -0.3 * leg), hips=V(10, 0, b.yaw(-6)),
          spine=V(22, b.yaw(-6), b.yaw(-8)), head=V(30, b.yaw(10), b.yaw(12)),
          **b.arm(hand, V(1.2 * wrist.x, wrist.y - 0.05, 0.08), b.aim((0.1, -1, 0.0), (0, 0, 1)), (0.8, 0.3, 0.2),
                  world=1.0),
          **b.arm(off, rig.joint(f'wrist_{off}') + V(0.03 * b.sign(off), -0.04, 0), Quaternion(), None, world=1.0))
    return Clip(n, grounded(rig, k))


def swaying(clips, bone, share=0.0, lag=2, drag=0.5):
    up = V(0, 0, 1)

    def swayed(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose, n, loop = made_clip.pose, made_clip.frames, made_clip.loop
        parent = rig.bones[bone][0]
        seen = {}

        def hung(f):
            if f not in seen:
                ch = pose(f)
                turn = rig.solve(ch)[parent].turn
                tilt = up.rotation_difference(turn @ up)
                seen[f] = (ch, turn, Quaternion().slerp(tilt, 1 - share) @ tilt.inverted() @ turn)
            return seen[f]

        def with_bone(f):
            ch, turn, now = hung(f)
            ch = dict(ch)
            then = hung((f - lag) % n if loop else max(f - lag, 0))[2]
            local = turn.inverted() @ now.slerp(-then if now.dot(then) < 0 else then, drag)
            ch[bone] = degrees_of(local)
            if rig.lowest(ch, [bone]) < -TOUCH:
                low, high = 0.0, 1.0
                for _ in range(12):
                    ch[bone] = degrees_of(Quaternion().slerp(local, (low + high) / 2))
                    if rig.lowest(ch, [bone]) < -TOUCH:
                        high = (low + high) / 2
                    else:
                        low = (low + high) / 2
                ch[bone] = degrees_of(Quaternion().slerp(local, low))
            return ch

        return made_clip.with_pose(with_bone)

    return {clip: (lambda rig, clip=clip, spec=spec: swayed(rig, clip, spec)) for clip, spec in clips.items()}


def placed(rig, ch, bone, at, turn):
    parent = rig.solve(ch)[rig.bones[bone][0]]
    back = parent.turn.inverted()
    ch[bone] = degrees_of(back @ turn)
    ch[f'{bone}_at'] = back @ (Vector(at) - parent(rig.joint(rig.bones[bone][1])))
    return ch


@style('cast', 'heave')
def heave(rig, hand='r', seconds=0.8, height=4, boulder='boulder', inside='boulder_inside', fetch=13, room=ROOM):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    path = [
        (0, 'smooth', (0.32, 0.3, 0.5), (0.2, 0.45, 0.87), -10, 22),
        (2, 'in', (0.26, -0.05, 0.72), (0.1, -0.2, 0.97), -2, 10),
        (height, 'in', (0.2, -0.45, 0.6), (0.1, -0.62, 0.78), 10, -10),
        (height + 3, 'out', (0.45, -0.5, -0.05), (0.35, -0.75, -0.4), 18, -14),
        (height + 6, 'smooth', (0.45, -0.55, -0.55), (0.25, -0.6, -0.75), 28, -8),
    ]
    for f, ease, at, way, pitch, yaw in path:
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, b.out(*way), V(0, -1, 0)), (0.8, 0.3, -0.4),
                               world=1.0),
              spine=V(pitch, 0, b.yaw(yaw)), hips=V(pitch / 4, 0, b.yaw(yaw / 2)))
    k.key(0, hips_at=V(0, 0.04 * leg, -0.03 * leg), head=V(-8, 0, b.yaw(-14)),
          **b.arm(off, b.wrist(off, 0.05, -0.45, 0.35), b.tip(-20)))
    k.key(height, 'in', hips_at=V(0, -0.06 * leg, -0.06 * leg), head=V(-6, 0, b.yaw(8)),
          **b.arm(off, b.wrist(off, 0.12, 0.2, 0.0), b.tip(10)))
    rest, middle = rig.joint(f'wrist_{hand}'), rig.joint(rig.bones[boulder][1])
    way = b.out(0.15, -0.45, -0.88).normalized()
    turn = b.rig.aim(hand, way, V(0, -1, 0))
    lowest = float((rig.points(boulder) - np.array(middle))[:, 2].min()) if len(rig.points(boulder)) else 0.0
    ground = b.near(0.0, -0.75, 0.0)
    ground.z = 0.0
    centre = ground + V(0, 0, -lowest + 0.01)
    wrist = centre - turn @ (middle - rest)
    down = dict(hips_at=V(0, -0.1 * leg, -0.16 * leg), hips=V(10, 0, b.yaw(-4)), spine=V(36, 0, b.yaw(-6)),
                head=V(-18, 0, 0))
    k.key(fetch, 'smooth', **b.arm(hand, wrist, turn, (0.8, 0.4, -0.2), world=1.0), **down,
          **b.arm(off, b.wrist(off, 0.0, -0.3, -0.3), b.tip(30)))
    k.key(fetch + 2, 'smooth', **b.arm(hand, wrist + V(0, 0, 0.03), turn, (0.8, 0.4, -0.2), world=1.0),
          hips_at=V(0, -0.1 * leg, -0.15 * leg), spine=V(35, 0, b.yaw(-6)))
    rising = b.rig.aim(hand, b.out(0.1, -0.5, 0.6), V(0, -1, 0))
    k.key(fetch + 6, 'smooth', **b.arm(hand, b.wrist(hand, 0.05, -0.2, -0.1), rising, (0.8, 0.4, -0.3), world=1.0),
          hips_at=V(0, -0.04 * leg, -0.07 * leg), hips=V(4, 0, 0), spine=V(14, 0, b.yaw(-2)), head=V(-6, 0, 0))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    pose = kept(rig, k, room, ahead=True)
    points = rig.points(boulder)
    size = float(np.hypot(*(points - np.array(middle))[:, :2].T).max()) if len(points) else 0.0

    def reaching(centre):
        r = centre.length
        edge = centre * ((r + size) / r) if r > 1e-9 else centre
        return float(measured(np.array([[edge.x, edge.y, 0.0]]), True)[0])

    def held(f):
        m = rig.solve(pose(f))[hand_bone]
        return m(middle), m.turn

    hand_bone = f'hand_{hand}'
    (was, _), (at, flung) = held(height - 1), held(height)
    step, out = V(at.x - was.x, at.y - was.y, 0), V(at.x, at.y, 0)
    on = 1.0
    while on > 0 and reaching(out + on * step) > room:
        on -= 0.05
    flying = out + max(on, 0.0) * step + V(0, 0, at.z + max(at.z - was.z, 0.0) + 0.2)

    def thrown(f):
        ch = pose(f)
        if f == height + 1:
            return placed(rig, ch, boulder, flying, flung)
        if height + 1 < f < fetch:
            chest = rig.solve(ch)['spine']
            return placed(rig, ch, boulder, chest(rig.joint(inside)), chest.turn)
        ch[boulder] = V(0, 0, 0)
        ch[f'{boulder}_at'] = V(0, 0, 0)
        return ch

    return Clip(n, thrown, marks={'height': height})


def draped(clips, bone='cape', share=0.5, hang=0.0, slack=0.05, room=ROOM):
    up = V(0, 0, 1)

    def fitted(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose
        parent, head, tail = rig.bones[bone]
        hem, pelvis = rig.joint(tail), rig.joint('pelvis')
        behind = (hem - pelvis).y - slack

        def with_cape(f):
            ch = pose(f)
            swing = turn_of(V(*(share * c for c in ch.get(bone, (0, 0, 0)))))
            ch[bone] = V(0, 0, 0)
            motions = rig.solve(ch)
            spine = motions[parent].turn
            tilt = up.rotation_difference(spine @ up)
            hung = Quaternion().slerp(tilt, 1 - hang) @ tilt.inverted() @ spine @ swing
            cape = motions[bone]
            top, hips = cape.at, motions['hips'](pelvis)
            points = posed(rig, motions, bone)

            def turned_back(degrees):
                return Quaternion(V(1, 0, 0), math.radians(degrees)) @ hung

            def where(degrees):
                turn = turned_back(degrees) @ spine.inverted()
                moved = (points - np.array(top)) @ np.array(turn.to_matrix()).T + np.array(top)
                return top + turn @ (cape(hem) - top), moved

            def far(degrees):
                moved = where(degrees)[1]
                return float(np.hypot(moved[:, 0], moved[:, 1]).max()) if len(moved) else 0.0

            def under(degrees):
                at, moved = where(degrees)
                return (at - hips).y < behind or (len(moved) and float(moved[:, 2].min()) < -TOUCH)

            back = 0.0
            if under(0.0):
                low, high = 0.0, 60.0
                for _ in range(16):
                    mid = (low + high) / 2
                    low, high = (mid, high) if under(mid) else (low, mid)
                back = high
            if far(back) > room:
                low, high = back - 60.0, back
                for _ in range(16):
                    mid = (low + high) / 2
                    low, high = (low, mid) if far(mid) <= room else (mid, high)
                back = low if far(low) <= room else back
            ch[bone] = degrees_of(spine.inverted() @ turned_back(back))
            return ch

        return made_clip.with_pose(with_cape)

    return {clip: (lambda rig, clip=clip, spec=spec: fitted(rig, clip, spec)) for clip, spec in clips.items()}


@style('attack', 'smash')
def smash(rig, hand='r', seconds=0.6, out=10.0, inward=8.0, drop=0.0, coil=0.0, slow=0, onto=False):
    if onto:
        return smash_onto(rig, hand, seconds)
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    over = (75 + 65 * drop, tuple(a + (b - a) * drop for a, b in zip((0.0, 0.16, 0.95), (0.2, 0.3, 0.3))),
            -inward + (20 + inward) * drop)
    path = [
        (0, 'smooth', -35, (0.15, 0.3, 0.7), -6),
        (1, 'in', 15, (0.05, 0.22, 0.92), -inward / 2),
        (2, 'in', over[0], over[1], over[2]),
        (BLOW, 'in', 170, (0.2, -0.8, -0.45), out),
        (BLOW + 2, 'out', 165, (0.2, -0.78, -0.4), out),
        (BLOW + 5, 'smooth', 164, (0.2, -0.77, -0.38), out),
    ]
    for f, ease, theta, at, yaw in path:
        aim, face = arc(theta, b.yaw(yaw))
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, aim, face), (0.8, 0.2, -0.4), world=1.0))
    for f, at, way in ((BLOW + 8 + slow, (-0.2, -0.82, -0.25), (-0.75, -0.25, -0.6)),
                       (BLOW + 11 + slow, (-0.1, -0.75, -0.4), (-0.45, -0.35, 0.82))):
        k.key(f, 'smooth', **b.arm(hand, b.near(*at), b.aim(way, (0, -1, 0)), (0.8, 0.2, -0.4), world=1.0))
    body = [
        (0, 'smooth', (-8, 14), (-2, 6), (-0.02, 0.03)),
        (1, 'in', (-3, 6), (0, 3), (0.0, 0.04)),
        (2, 'in', (3, -2 + coil), (1, -1 + coil / 2), (0.01, 0.05)),
        (BLOW, 'in', (14, -10), (4, -5), (0.03, 0.09)),
        (BLOW + 2, 'out', (13, -9), (4, -5), (0.03, 0.085)),
        (BLOW + 5, 'smooth', (12, -8), (3, -4), (0.03, 0.08)),
        (BLOW + 11 + slow, 'smooth', (2, -2), (0, -1), (0.01, 0.03)),
    ]
    for f, ease, spine, hips, (ahead, low) in body:
        k.key(f, ease, spine=V(spine[0], 0, b.yaw(spine[1])), hips=V(hips[0], 0, b.yaw(hips[1])),
              hips_at=V(0, -ahead * leg, -low * leg))
    k.key(0, head=V(5, 0, b.yaw(-8)), cape=V(-4, 0, 0), **b.arm(off, b.wrist(off, 0.0, -0.1, 0.04)))
    k.key(BLOW, 'in', head=V(-9, 0, b.yaw(6)), cape=V(10, 0, 0), **b.arm(off, b.wrist(off, 0.06, 0.14, -0.04)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


def smash_onto(rig, hand, seconds):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    path = [
        (0, 'smooth', -45, (0.15, 0.3, 0.7), -4),
        (1, 'in', -12, (0.05, 0.2, 0.86), -2),
        (2, 'in', 56, (-0.16, -0.19, 0.92), -4),
        (BLOW, 'in', 140, (-0.4, -0.88, 0.45), -5),
        (BLOW + 2, 'out', 132, (-0.4, -0.86, 0.5), -5),
        (BLOW + 5, 'smooth', 130, (-0.38, -0.76, 0.4), -5),
        (BLOW + 8, 'smooth', 108, (0.18, -0.40, 0.04), -20),
        (BLOW + 11, 'smooth', 45, (0.24, -0.31, -0.32), -16),
    ]
    for f, ease, theta, at, yaw in path:
        aim, face = arc(theta, b.yaw(yaw))
        k.key(f, ease, **b.arm(hand, b.near(*at), b.rig.aim(hand, aim, face), (0.8, 0.2, -0.4), world=1.0))
    body = [
        (0, 'smooth', (-8, 14), (-2, 6), (-0.02, 0.03)),
        (1, 'in', (-10, 10), (-3, 5), (-0.02, 0.03)),
        (2, 'in', (-2, 4), (0, 2), (0.0, 0.05)),
        (BLOW, 'in', (14, -20), (5, -9), (0.05, 0.1)),
        (BLOW + 2, 'out', (13, -19), (5, -9), (0.04, 0.095)),
        (BLOW + 5, 'smooth', (12, -17), (4, -8), (0.04, 0.09)),
        (BLOW + 11, 'smooth', (2, -2), (0, -1), (0.01, 0.03)),
    ]
    for f, ease, spine, hips, (ahead, low) in body:
        k.key(f, ease, spine=V(spine[0], 0, b.yaw(spine[1])), hips=V(hips[0], 0, b.yaw(hips[1])),
              hips_at=V(0, -ahead * leg, -low * leg))
    k.key(0, head=V(5, 0, b.yaw(-8)), cape=V(-4, 0, 0), **b.arm(off, b.wrist(off, 0.0, -0.1, 0.04)))
    k.key(BLOW, 'in', head=V(-9, 0, b.yaw(6)), cape=V(10, 0, 0), **b.arm(off, b.wrist(off, 0.06, 0.14, -0.04)))
    k.key(n, **b.still())
    k.key(n, **{f'hand_{hand}_world': 1.0})
    return Clip(n, k, marks={'strike': BLOW})


@style('cast', 'reap')
def reap(rig, hand='r', seconds=0.8, height=4, drop=70.0, turn=45.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    d = math.radians(drop)

    def held(across, at):
        a = math.radians(across)
        way = b.out(-math.sin(a) * math.cos(d), -math.cos(a) * math.cos(d), -math.sin(d))
        return b.arm(hand, b.near(*at), b.rig.aim(hand, way, b.out(-math.cos(a), math.sin(a), 0)), (0.8, 0.3, -0.4))

    h = turn / 2.2
    for f, ease, across, at, hips, spine in (
        (0, 'smooth', -30, (0.05, -0.72, -0.42), h, turn - h),
        (height - 2, 'in', -15, (-0.08, -0.74, -0.44), h / 2, (turn - h) / 2),
        (height, 'linear', 0, (-0.15, -0.74, -0.45), 0, -6),
        (height + 2, 'out', 15, (-0.2, -0.72, -0.45), -h / 2, -(turn - h) / 2 - 6),
        (height + 4, 'out', 25, (-0.22, -0.7, -0.44), -h, -(turn - h)),
        (n - 7, 'smooth', 22, (-0.2, -0.7, -0.42), -h + 2, -(turn - h) + 4),
    ):
        k.key(f, ease, **held(across, at), hips=V(0, 0, b.yaw(hips)), spine=V(8, 0, b.yaw(spine)))
    k.key(0, hips_at=V(0, 0, -0.06 * leg), head=V(-2, 0, b.yaw(-turn / 2)), cape=V(4, 0, b.yaw(-6)),
          **b.arm(off, b.wrist(off, 0.05, 0.05, 0.0)))
    k.key(height, 'linear', hips_at=V(0, -0.02 * leg, -0.1 * leg), head=V(-4, 0, 0), cape=V(6, 0, b.yaw(6)))
    k.key(height + 4, 'out', hips_at=V(0, -0.02 * leg, -0.1 * leg), head=V(-4, 0, b.yaw(turn / 3)),
          **b.arm(off, b.wrist(off, 0.1, 0.12, -0.04)))
    k.key(n - 7, hips_at=V(0, -0.015 * leg, -0.09 * leg))
    for f, at, way, hips, spine in ((n - 4, (-0.15, -0.72, -0.4), (-0.9, -0.35, 0.0), -h / 2, -(turn - h) / 2),
                                    (n - 2, (-0.05, -0.7, -0.4), (-0.45, -0.3, 0.84), -h / 5, -(turn - h) / 5)):
        k.key(f, 'smooth', **b.arm(hand, b.near(*at), b.aim(way, (0, -1, 0)), (0.8, 0.3, -0.4)),
              hips=V(0, 0, b.yaw(hips)), spine=V(4, 0, b.yaw(spine)))
    k.key(n, **b.still())
    return Clip(n, k, marks={'height': height})


ELBOW_UP = (0.7, 0.4, -0.4)
ELBOW_LEADING = (0.3, -0.8, -0.5)


def leading_elbow(share):
    if not share:
        return ELBOW_UP
    return tuple(a + (b - a) * share for a, b in zip(ELBOW_UP, ELBOW_LEADING))


def blended(rig, a, b, u):
    out = {}
    for name in {**a, **b}:
        value = a.get(name, b.get(name))
        start = a[name] if name in a else at_rest(rig, name, value)
        end = b[name] if name in b else at_rest(rig, name, value)
        out[name] = mix(name, start, end, u)
    return out


def level(rig, pose):
    if rig.mount is not None:
        pose = mount_grounded(rig, Steed(rig), pose)
    elif rig.figure:
        pose = grounded(rig, pose)
    return kept(rig, pose) if rig.figure else pose


def into_book(rig, clip, start, seconds=0.5, hold=0.2, ease='smooth'):
    n, turn, held = clip.frames, frames_for(seconds), frames_for(hold)
    last = start + turn + held
    if last > n:
        raise RuntimeError(f'a clip of {n} frames has no room for its book pose by frame {last}')

    def pose(f):
        ch = clip.pose(f)
        if f <= start:
            return ch
        return blended(rig, ch, rig.book, EASES[ease](min(1.0, (f - start) / turn)))

    return clip.with_pose(level(rig, pose))


STRUCK, SETTLE = 7, 16


@style('moment', 'pose')
def book_moment(rig, seconds=2.4, start=0.6, breath=1.0):
    n = frames_for(seconds)
    ready_pose = rig.clips['idle'].pose(0) if 'idle' in rig.clips else {}
    leaving = n - SETTLE

    def pose(f):
        if f < STRUCK:
            return blended(rig, ready_pose, rig.book, start + (1 - start) * EASES['out'](f / STRUCK))
        ch = dict(rig.book)
        swell = breath * math.sin(math.pi * (f - STRUCK) / (leaving - STRUCK)) if f < leaving else 0.0
        for bone, most in (('spine', -2.0), ('head', -3.0), ('cape', 5.0)):
            if bone in rig.bones and rig.figure:
                ch[bone] = Vector(ch.get(bone, (0, 0, 0))) + V(most * swell, 0, 0)
        if f > leaving:
            ch = blended(rig, ch, ready_pose, EASES['smooth']((f - leaving) / SETTLE))
        return ch

    return Clip(n, level(rig, pose))


STREAMING = {'move': 1.0}
FURL, FURLED = 6, 120


def flying(rig, name, clip, flags):
    n = clip.frames
    beats = max(1, round(n / frames_for(0.9)))

    def with_flags(f):
        ch = dict(clip.pose(f))
        for bone, (swing, phase, stream) in flags.items():
            blown = STREAMING.get(name, 0.0)
            ripple = wave(f, n if clip.loop else frames_for(0.9), beats if clip.loop else 1, -phase)
            ch[bone] = Vector(ch.get(bone, (0, 0, 0))) + V(0, 0, stream * blown + swing * (1 - 0.4 * blown) * ripple)
        return furled(ch)

    first = next(iter(flags))
    back = math.copysign(FURL, flags[first][2])

    def furled(ch):
        for _ in range(FURLED // FURL):
            motions = rig.solve(ch)
            points = np.concatenate([posed(rig, motions, bone).reshape(-1, 3) for bone in flags])
            if measured(points, name in ACTIONS).max() <= ROOM + 0.01:
                break
            ch[first] = ch[first] + V(0, 0, back)
        return ch

    return clip.with_pose(with_flags)

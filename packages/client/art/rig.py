import importlib
import math
import os
import re

import bpy
import numpy as np
from mathutils import Euler, Matrix, Quaternion, Vector

FPS = 30

BONES = {
    'root': (None, 'origin', 'front'),
    'hips': ('root', 'pelvis', 'waist'),
    'spine': ('hips', 'waist', 'neck'),
    'head': ('spine', 'neck', 'crown'),
    'upper_arm_l': ('spine', 'shoulder_l', 'elbow_l'),
    'forearm_l': ('upper_arm_l', 'elbow_l', 'wrist_l'),
    'hand_l': ('forearm_l', 'wrist_l', 'fist_l'),
    'upper_arm_r': ('spine', 'shoulder_r', 'elbow_r'),
    'forearm_r': ('upper_arm_r', 'elbow_r', 'wrist_r'),
    'hand_r': ('forearm_r', 'wrist_r', 'fist_r'),
    'thigh_l': ('hips', 'hip_l', 'knee_l'),
    'shin_l': ('thigh_l', 'knee_l', 'ankle_l'),
    'foot_l': ('shin_l', 'ankle_l', 'toe_l'),
    'thigh_r': ('hips', 'hip_r', 'knee_r'),
    'shin_r': ('thigh_r', 'knee_r', 'ankle_r'),
    'foot_r': ('shin_r', 'ankle_r', 'toe_r'),
}
BONE_NAME = re.compile(r'^[a-z][a-z0-9_]*$')
MAX_BONES = {'foot': 24, 'large': 32, 'mounted': 40, 'beast': 24, 'large-beast': 32,
             'large-creature': 32}
BEASTS = ('beast', 'large-beast')
CREATURES = ('large-creature',)

CLIPS = ('idle', 'move', 'attack', 'cast', 'stun', 'death', 'victory')
MOMENT = 'moment'
LENGTHS = {
    'idle': (1.5, 4.0),
    'move': (0.4, 1.0),
    'attack': (0.4, 0.9),
    'cast': (0.55, 1.0),
    'stun': (0.5, 1.5),
    'death': (0.3, 0.5),
    'victory': (0.5, 3.0),
    'moment': (1.0, 2.5),
}
LOOPS = ('idle', 'move', 'stun')
STRIKE = 7
SHOT = 3
MAX_BYTES = {'foot': 330_000, 'large': 600_000, 'mounted': 600_000, 'beast': 330_000,
             'large-beast': 600_000, 'large-creature': 600_000}
GEAR_BYTES = {kind: limit * 9 // 8 for kind, limit in MAX_BYTES.items()}
BOOK_BYTES = {kind: limit * 5 // 4 for kind, limit in MAX_BYTES.items()}
FLOOR = -1e-4
BETWEEN = 4
BETWEEN_FLOOR = -0.01
DEATH_LOW = 0.8
ACTIONS = ('attack', 'cast')


def crowding(co, ahead: bool):
    from kit import AHEAD_ANGLE, AHEAD_REACH, HEX_RADIUS

    radii = np.hypot(co[:, 0], co[:, 1])
    if not ahead:
        return radii / HEX_RADIUS
    wedge = -co[:, 1] >= radii * math.cos(math.radians(AHEAD_ANGLE))
    return radii / np.where(wedge, AHEAD_REACH, HEX_RADIUS)


def measured(co, ahead: bool):
    from kit import AHEAD_ANGLE, AHEAD_REACH, HEX_RADIUS

    radii = np.hypot(co[:, 0], co[:, 1])
    if not ahead:
        return radii
    wedge = -co[:, 1] >= radii * math.cos(math.radians(AHEAD_ANGLE))
    return np.where(wedge, radii * (HEX_RADIUS / AHEAD_REACH), radii)


CLIENT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
DATA = os.path.join(CLIENT, '..', 'sim', 'src', 'data')


class Timing:
    def __init__(self, unit, melee, strike, release, hits, dash):
        self.unit, self.melee, self.strike, self.release, self.hits, self.dash = unit, melee, strike, release, hits, dash

    @property
    def ability(self) -> bool:
        return self.release is not None

    def wanted(self) -> tuple:
        return CLIPS if self.ability else tuple(c for c in CLIPS if c != 'cast')


def character_clips(unit: str, *folder: str) -> dict:
    module = unit.replace('-', '_')
    here = os.path.dirname(os.path.abspath(__file__))
    if not os.path.exists(os.path.join(here, 'character', *folder, f'{module}.py')):
        return {}
    clips = importlib.import_module('.'.join(('character', *folder, module))).CLIPS
    return dict(clips)


def ticks(seconds: float) -> int:
    return math.floor(seconds * FPS + 0.5)


def _read(*path) -> str:
    with open(os.path.join(*path), encoding='utf-8') as f:
        return f.read()


def _number(text: str, name: str) -> float:
    found = re.search(rf'\b{name}\s*[:=]\s*([0-9.]+)', text)
    if found is None:
        raise RuntimeError(f'no {name} in the sim\'s data')
    return float(found.group(1))


_TIMINGS = {}
SUMMON_STATS = {'orc-grunt': ('templates.ts', 'ORC_GRUNT_STATS'), 'eye-nazgul': ('ring.ts', 'eye')}


def timing(unit: str) -> Timing:
    if not _TIMINGS:
        rules = _read(DATA, 'rules.ts')
        if _number(rules, 'TICKS_PER_SECOND') != FPS:
            raise RuntimeError(f'the sim no longer runs {FPS} ticks a second, as the clips are keyed')
        melee_hit = ticks(_number(rules, 'meleeHitSeconds'))
        gap = ticks(_number(rules, 'multiHitSeconds'))
        shot = int(_number(_read(CLIENT, 'src', 'playback.ts'), 'SHOT_DELAY_TICKS'))
        if melee_hit != STRIKE or shot != SHOT:
            raise RuntimeError(f'the sim lands a blow on frame {melee_hit} and the viewer looses a shot on {shot}, '
                               f'where the clip library keys them on {STRIKE} and {SHOT}: retime the clips')
        melee_templates = set(re.findall(r"'(\w+)'", re.search(r'MELEE_TEMPLATES[^(]*\(\[([^\]]*)\]',
                                                                 _read(DATA, 'templates.ts')).group(1)))
        origins = sorted(f for f in os.listdir(os.path.join(DATA, 'units')) if f.endswith('.ts') and f != 'build.ts')
        chunks = [c for f in origins for c in re.split(r'\n  [\w\']+[\w\'-]*: \{\n', _read(DATA, 'units', f))[1:]]
        for chunk in chunks:
            found = re.search(r"\bid: '([\w-]+)'", chunk)
            template = re.search(r"\btemplate: '(\w+)'", chunk)
            windup = re.search(r'\bwindupSeconds: ([0-9.]+)', chunk)
            if not (found and template and windup):
                continue
            release = ticks(float(windup.group(1)))
            hits = max([int(h) for h in re.findall(r'\bhits: (\d+)', chunk)] or [1])
            melee = template.group(1) in melee_templates
            _TIMINGS[found.group(1)] = Timing(found.group(1), melee, melee_hit if melee else shot, release,
                                             [release + i * gap for i in range(hits)], 'DASH_' in chunk)
        monsters = _read(DATA, 'monsters.ts').split('export const MONSTERS')[1]
        for chunk in re.split(r'\n  [\w\']+[\w\'-]*: \{\n', monsters)[1:]:
            found = re.search(r"\bid: '([\w-]+)'", chunk)
            reach = re.search(r'\brange: (\d+)', chunk)
            if not (found and reach):
                continue
            melee = int(reach.group(1)) == 1
            windup = re.search(r'\bwindupSeconds: ([0-9.]+)', chunk)
            if windup is None:
                _TIMINGS[found.group(1)] = Timing(found.group(1), melee, melee_hit if melee else shot, None, [], False)
                continue
            release = ticks(float(windup.group(1)))
            hits = max([int(h) for h in re.findall(r'\bhits: (\d+)', chunk)] or [1])
            dash = 'dashAdjacentTo' in chunk or 'dashThroughLine' in chunk
            _TIMINGS[found.group(1)] = Timing(found.group(1), melee, melee_hit if melee else shot, release,
                                             [release + i * gap for i in range(hits)], dash)
        summons = _read(DATA, 'units.ts').split('export const SUMMONS')[1]
        for summon in re.findall(r"\bid: '([\w-]+)'", summons):
            if summon not in SUMMON_STATS:
                raise RuntimeError(f'the summon "{summon}" has no stats the rig kit knows of (rig.SUMMON_STATS)')
            path, name = SUMMON_STATS[summon]
            block = re.search(rf'\b{name}\s*[:=][^{{]*\{{([^}}]*)\}}', _read(DATA, path))
            melee = int(_number(block.group(1), 'range')) == 1
            _TIMINGS[summon] = Timing(summon, melee, melee_hit if melee else shot, None, [], False)
    if unit not in _TIMINGS:
        raise RuntimeError(f'"{unit}" is no unit, monster or summon of the sim\'s, so its clips have no timing')
    return _TIMINGS[unit]


LIMBS = {
    'arm_l': ('upper_arm_l', 'forearm_l', 'hand_l'),
    'arm_r': ('upper_arm_r', 'forearm_r', 'hand_r'),
    'leg_l': ('thigh_l', 'shin_l', 'foot_l'),
    'leg_r': ('thigh_r', 'shin_r', 'foot_r'),
}


MOUNT_LEGS = ('fore_l', 'fore_r', 'hind_l', 'hind_r')


def V(x, y, z):
    return Vector((x, y, z))


def joint(name: str, point) -> bpy.types.Object:
    data = bpy.data.meshes.new(f'joint-{name}')
    data.from_pydata([tuple(point)], [], [])
    obj = bpy.data.objects.new(f'joint-{name}', data)
    obj['joint'] = name
    bpy.context.scene.collection.objects.link(obj)
    return obj


def hold(hand: str, grip, tip, face) -> None:
    joint(f'grip_{hand}', grip)
    joint(f'tip_{hand}', tip)
    joint(f'face_{hand}', face)


def turn_of(degrees) -> Quaternion:
    p, t, y = degrees
    return Euler((math.radians(p), math.radians(t), math.radians(y)), 'XYZ').to_quaternion()


def basis(a, b) -> Matrix:
    x = Vector(a).normalized()
    y = Vector(b) - Vector(b).dot(x) * x
    if y.length < 1e-9:
        y = x.orthogonal()
    y.normalize()
    return Matrix((x, y, x.cross(y))).transposed()


def aligning(a_from, b_from, a_to, b_to) -> Quaternion:
    return (basis(a_to, b_to) @ basis(a_from, b_from).transposed()).to_quaternion()


def two_bone(start, target, l1, l2, pole):
    d = target - start
    dist = d.length
    ahead = d / dist if dist > 1e-9 else Vector(pole).orthogonal().normalized()
    dist = min(max(dist, abs(l1 - l2) + 1e-6), (l1 + l2) * (1 - 1e-6))
    cos_a = (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)
    sin_a = math.sqrt(max(0.0, 1 - cos_a * cos_a))
    side = Vector(pole) - Vector(pole).dot(ahead) * ahead
    if side.length < 1e-9:
        side = ahead.orthogonal()
    side.normalize()
    middle = start + l1 * (cos_a * ahead + sin_a * side)
    return middle, start + dist * ahead


class Motion:
    __slots__ = ('turn', 'at', 'head')

    def __init__(self, turn: Quaternion, at: Vector, head: Vector):
        self.turn, self.at, self.head = turn, at, head

    def __call__(self, x) -> Vector:
        return self.at + self.turn @ (Vector(x) - self.head)


class Mount:
    def __init__(self, bones, legs, bends, seat: str = 'mount_body', raised=None, free=()):
        self.bones = {name: tuple(spec) for name, spec in bones.items()}
        self.free = tuple(free)
        self.legs = {leg: tuple(chain) for leg, chain in legs.items()}
        self.bends = {leg: Vector(bend).normalized() for leg, bend in bends.items()}
        self.seat = seat
        self.raised = raised
        for name in self.bones:
            if not name.startswith('mount_'):
                raise ValueError(f'a mount\'s bones are named mount_..., not "{name}"')
        if seat not in self.bones:
            raise ValueError(f'the seat "{seat}" is not one of the mount\'s bones')
        for leg, chain in self.legs.items():
            if leg not in MOUNT_LEGS or len(chain) != 3 or any(b not in self.bones for b in chain):
                raise ValueError(f'leg "{leg}" must be one of {", ".join(MOUNT_LEGS)}, three of the mount\'s bones')
            if leg not in self.bends:
                raise ValueError(f'leg "{leg}" needs the way its middle joint bends')
        if raised is not None and raised not in self.legs:
            raise ValueError(f'the raised leg "{raised}" is not one of the mount\'s legs')
        for name in self.free:
            if name not in self.bones:
                raise ValueError(f'the free bone "{name}" is not one of the mount\'s bones')


class Clip:
    def __init__(self, frames: int, pose, loop: bool = False, marks=None, hits=None, begin=None, muzzle=None):
        self.frames, self.pose, self.loop, self.marks = frames, pose, loop, dict(marks or {})
        self.hits = list(hits) if hits is not None else None
        self.begin = begin
        self.muzzle = muzzle

    def with_pose(self, pose) -> 'Clip':
        return Clip(self.frames, pose, self.loop, self.marks, self.hits, self.begin, self.muzzle)

    @property
    def seconds(self) -> float:
        return self.frames / FPS


class Rig:
    def __init__(self, clips, bones=None, kind: str = 'foot', mount=None):
        if kind not in MAX_BONES:
            raise ValueError(f'a rig\'s kind is one of {", ".join(MAX_BONES)}, not "{kind}"')
        self.beast = kind in BEASTS
        self.figure = kind not in BEASTS + CREATURES
        if self.beast and mount is None:
            raise ValueError('a beast is rigged as a mount: pass its bones as `mount`')
        if kind in CREATURES and mount is not None:
            raise ValueError('a creature of its own shape has no mount: pass its bones as `bones`')
        self.specs = dict(clips)
        self.bones = dict(BONES) if self.figure else {'root': BONES['root']}
        self.limbs = dict(LIMBS) if self.figure else {}
        self.mount = mount
        self.seat = 'root'
        self._bends = {}
        self._limb_of = {}
        if mount is not None:
            for name, spec in mount.bones.items():
                if name in BONES:
                    raise ValueError(f'"{name}" is one of the bones every model has')
                self.bones[name] = spec
            if not self.beast:
                self.seat = mount.seat
                self.bones['hips'] = (mount.seat,) + BONES['hips'][1:]
            for leg, chain in mount.legs.items():
                limb = f'mount_{leg}'
                self.limbs[limb] = chain
                self._bends[limb] = mount.bends[leg]
                for b in chain:
                    self._limb_of[b] = limb
        for name, spec in (bones or {}).items():
            if name in self.bones:
                raise ValueError(f'"{name}" is one of the bones every model has, or its mount\'s')
            self.bones[name] = tuple(spec)
        self.kind = kind
        self.limits = MAX_BYTES
        self.grown = False
        self.book = None
        self.stances = None
        self.adjust = None
        self.flags = {}
        self.timing = None
        self.joints = {}
        self.height = 0.0
        self.death_top = 0.0
        self.radius = 0.0
        self.bottom = 0.0
        self.radius_between = 0.0
        self.bottom_between = 0.0
        self.armature = None
        self.clips = {}
        self._points = {}

    def geared(self) -> 'Rig':
        self.limits = GEAR_BYTES
        self.grown = True
        return self

    def booked(self, moment, flags=None, adjust=None) -> 'Rig':
        from book import Stance

        self.limits = BOOK_BYTES
        self.grown = True
        self.stances = (Stance(), moment)
        self.adjust = adjust
        self.flags = dict(flags or {})
        return self

    def wanted(self) -> tuple:
        return self.timing.wanted() + ((MOMENT,) if self.stances is not None else ())


    def read_joints(self) -> None:
        scene = bpy.context.scene
        marks = [o for o in scene.objects if o.get('joint')]
        for o in marks:
            name = o['joint']
            if name in self.joints:
                raise RuntimeError(f'joint "{name}" is marked twice')
            self.joints[name] = (o.matrix_world @ o.data.vertices[0].co).copy()
        for o in marks:
            data = o.data
            bpy.data.objects.remove(o)
            bpy.data.meshes.remove(data)
        self.joints['origin'] = V(0, 0, 0)
        self.joints.setdefault('front', V(0, -0.15, 0))
        needed = {j for _, head, tail in self.bones.values() for j in (head, tail)}
        missing = sorted(needed - set(self.joints))
        if missing:
            raise RuntimeError(f'joints not marked: {", ".join(missing)}')

    def joint(self, name: str) -> Vector:
        return self.joints[name].copy()

    def length(self, bone: str) -> float:
        _, head, tail = self.bones[bone]
        return (self.joints[tail] - self.joints[head]).length

    def reach(self, limb: str) -> float:
        upper, lower, _ = self.limbs[limb]
        return self.length(upper) + self.length(lower)

    def held(self, hand: str):
        if f'grip_{hand}' not in self.joints:
            return None
        grip, tip = self.joints[f'grip_{hand}'], self.joints[f'tip_{hand}']
        axis = (tip - grip).normalized()
        face = self.joints[f'face_{hand}'] - tip
        face = (face - face.dot(axis) * axis).normalized()
        return grip.copy(), tip.copy(), axis, face

    def _item(self, hand: str):
        held = self.held(hand)
        if held is not None:
            return held[2], held[3]
        upper, lower, end = self.limbs[f'arm_{hand}']
        axis = self.joints[self.bones[end][2]] - self.joints[self.bones[end][1]]
        return axis.normalized(), self._hinge(f'arm_{hand}')

    def _hinge(self, limb: str) -> Vector:
        upper, lower, _ = self.limbs[limb]
        u1 = self.joints[self.bones[upper][2]] - self.joints[self.bones[upper][1]]
        u2 = self.joints[self.bones[lower][2]] - self.joints[self.bones[lower][1]]
        if limb in self._bends:
            ahead = (u1 + u2).normalized()
            side = self._pole(limb)
            return side.cross(ahead).normalized()
        n = u1.cross(u2)
        if n.length < 1e-6:
            raise RuntimeError(f'{limb} is straight in the rest pose: bend its middle joint a little')
        return n.normalized()

    def _pole(self, limb: str) -> Vector:
        upper, lower, _ = self.limbs[limb]
        start = self.joints[self.bones[upper][1]]
        middle = self.joints[self.bones[upper][2]]
        end = self.joints[self.bones[lower][2]]
        ahead = (end - start).normalized()
        side = self._bends[limb] if limb in self._bends else (middle - start)
        side = side - side.dot(ahead) * ahead
        return side.normalized()

    @property
    def rest(self) -> dict:
        r = {'hips_at': V(0, 0, 0)} if self.figure else {}
        for bone in self.bones:
            if bone != 'root':
                r[bone] = V(0, 0, 0)
        for s in ('l', 'r') if self.figure else ():
            r[f'hand_{s}_at'] = self.joint(f'wrist_{s}')
            r[f'hand_{s}_aim'] = Quaternion()
            r[f'hand_{s}_world'] = 0.0
            r[f'elbow_{s}'] = self._pole(f'arm_{s}')
            r[f'foot_{s}_at'] = self.joint(f'ankle_{s}')
            r[f'knee_{s}'] = self._pole(f'leg_{s}')
        if self.mount is not None:
            for bone in self.mount.bones:
                r[f'{bone}_at'] = V(0, 0, 0)
            for limb in self._bends:
                r[f'{limb}_at'] = self.joint(self.bones[self.limbs[limb][2]][1])
                r[f'{limb}_bend'] = self._pole(limb)
        return r

    def aim(self, hand: str, axis, face) -> Quaternion:
        rest_axis, rest_face = self._item(hand)
        return aligning(rest_axis, rest_face, Vector(axis), Vector(face))

    @property
    def trunk(self) -> list:
        limbs = {b for chain in LIMBS.values() for b in chain}
        out = []
        for name in self.bones:
            bone = name
            while bone not in (None, 'hips') and bone not in limbs:
                bone = self.bones[bone][0]
            if bone == 'hips':
                out.append(name)
        return out

    def points(self, bone: str) -> np.ndarray:
        return self._points.get(bone, np.zeros((0, 3)))

    def lowest(self, channels: dict, bones=None) -> float:
        motions = self.solve(channels)
        low = math.inf
        for bone in self._points if bones is None else bones:
            points = self.points(bone)
            if len(points):
                motion = motions[bone]
                row = np.array(motion.turn.to_matrix())[2]
                low = min(low, motion.at.z + float(((points - np.array(motion.head)) @ row).min()))
        return low


    def solve(self, channels: dict) -> dict:
        ch = channels
        j = self.joints
        motions = {}

        def fk(bone, parent_motion):
            _, head, _ = self.bones[bone]
            turn = parent_motion.turn @ turn_of(ch.get(bone, (0, 0, 0)))
            at = parent_motion(j[head])
            if bone not in BONES and f'{bone}_at' in ch:
                at = at + parent_motion.turn @ Vector(ch[f'{bone}_at'])
            return Motion(turn, at, j[head])

        origin = j['origin']
        motions['root'] = Motion(turn_of(ch.get('root', (0, 0, 0))), origin.copy(), origin)
        if self.mount is not None:
            self._own(motions, ch, fk, self.mount.bones)
        if not self.figure:
            self._own(motions, ch, fk, self.bones)
            return motions
        seat = motions[self.seat]
        seated = self.seat != 'root'
        pelvis = j['pelvis']
        hips_at = seat(pelvis) + seat.turn @ Vector(ch.get('hips_at', (0, 0, 0)))
        motions['hips'] = Motion(seat.turn @ turn_of(ch.get('hips', (0, 0, 0))), hips_at, pelvis)
        motions['spine'] = fk('spine', motions['hips'])
        motions['head'] = fk('head', motions['spine'])
        chest = motions['spine']

        for s in ('l', 'r'):
            upper, lower, end = LIMBS[f'arm_{s}']
            if f'hand_{s}_at' in ch:
                world = float(ch.get(f'hand_{s}_world', 0.0))
                target = Vector(ch[f'hand_{s}_at'])
                target = chest(target).lerp(seat(target) if seated else target, world)
                pole = Vector(ch.get(f'elbow_{s}', self._pole(f'arm_{s}')))
                pole = (chest.turn @ pole).lerp(seat.turn @ pole if seated else pole, world)
                self._limb(motions, f'arm_{s}', chest, target, pole)
                aim = Quaternion(ch.get(f'hand_{s}_aim', Quaternion()))
                turn = (chest.turn @ aim).slerp(seat.turn @ aim if seated else aim, world)
                head = j[self.bones[end][1]]
                motions[end] = Motion(turn, motions[lower](head), head)
            else:
                motions[upper] = fk(upper, chest)
                motions[lower] = fk(lower, motions[upper])
                motions[end] = fk(end, motions[lower])

        for s in ('l', 'r'):
            upper, lower, end = LIMBS[f'leg_{s}']
            if f'foot_{s}_at' in ch:
                target = seat(Vector(ch[f'foot_{s}_at']))
                pole = seat.turn @ Vector(ch.get(f'knee_{s}', self._pole(f'leg_{s}')))
                self._limb(motions, f'leg_{s}', motions['hips'], target, pole)
                turn = seat.turn @ turn_of(ch.get(end, (0, 0, 0)))
                head = j[self.bones[end][1]]
                motions[end] = Motion(turn, motions[lower](head), head)
            else:
                motions[upper] = fk(upper, motions['hips'])
                motions[lower] = fk(lower, motions[upper])
                motions[end] = fk(end, motions[lower])

        self._own(motions, ch, fk, self.bones)
        return motions

    def order(self) -> list:
        out = []

        def visit(name):
            if name not in out:
                parent = self.bones[name][0]
                if parent is not None:
                    visit(parent)
                out.append(name)

        for name in self.bones:
            visit(name)
        return out

    def between(self, a: dict, b: dict, u: float) -> dict:
        out = {}
        for name in self.order():
            parent = self.bones[name][0]
            ma, mb = a[name], b[name]
            head = self.joints[self.bones[name][1]]
            if parent is None:
                out[name] = Motion(ma.turn.slerp(mb.turn, u), ma.at.lerp(mb.at, u), head)
                continue
            pa, pb, p = a[parent], b[parent], out[parent]
            la, lb = pa.turn.inverted() @ ma.turn, pb.turn.inverted() @ mb.turn
            if la.dot(lb) < 0:
                lb = -lb
            moved = (pa.turn.inverted() @ (ma.at - pa(head))).lerp(pb.turn.inverted() @ (mb.at - pb(head)), u)
            out[name] = Motion(p.turn @ la.slerp(lb, u), p(head) + p.turn @ moved, head)
        return out

    def _own(self, motions, ch, fk, bones) -> None:
        j = self.joints
        for bone in bones:
            if bone in motions:
                continue
            limb = self._limb_of.get(bone)
            if limb is not None and f'{limb}_at' in ch:
                upper, lower, end = self.limbs[limb]
                ground = motions['root']
                target = ground(Vector(ch[f'{limb}_at']))
                pole = ground.turn @ Vector(ch.get(f'{limb}_bend', self._pole(limb)))
                self._limb(motions, limb, motions[self.bones[upper][0]], target, pole)
                head = j[self.bones[end][1]]
                motions[end] = Motion(ground.turn @ turn_of(ch.get(end, (0, 0, 0))), motions[lower](head), head)
            else:
                motions[bone] = fk(bone, motions[self.bones[bone][0]])

    def _limb(self, motions, limb, parent, target, pole):
        upper, lower, _ = self.limbs[limb]
        j = self.joints
        a, b, c = j[self.bones[upper][1]], j[self.bones[upper][2]], j[self.bones[lower][2]]
        start = parent(a)
        middle, end = two_bone(start, target, (b - a).length, (c - b).length, pole)
        hinge = self._hinge(limb)
        bent = (middle - start).cross(end - middle)
        bent = bent.normalized() if bent.length > 1e-9 else parent.turn @ hinge
        motions[upper] = Motion(aligning(b - a, hinge, middle - start, bent), start, a)
        motions[lower] = Motion(aligning(c - b, hinge, end - middle, bent), middle, b)

    def _locals(self, motions, moving=()):
        bones = self.armature.data.bones
        out = {}
        for name, motion in motions.items():
            parent = self.bones[name][0]
            rest = bones[name].matrix_local.to_quaternion()
            above = motions[parent].turn if parent else Quaternion()
            local = above.inverted() @ motion.turn
            rotation = rest.inverted() @ local @ rest
            location = None
            if name == 'hips' or name in moving:
                expected = motions[parent](self.joints[self.bones[name][1]])
                location = rest.inverted() @ (above.inverted() @ (motion.at - expected))
            out[name] = (rotation, location)
        return out


    def check_parts(self, parts) -> None:
        for o in parts:
            if o.type != 'MESH':
                raise RuntimeError(f'{o.name}: a rigged model is made of meshes only')
            names = {g.index: g.name for g in o.vertex_groups}
            for name in names.values():
                if name not in self.bones:
                    raise RuntimeError(f'{o.name} is bound to "{name}", which is not a bone of the rig')
            for v in o.data.vertices:
                held = [g for g in v.groups if g.weight > 0]
                if len(held) != 1 or abs(held[0].weight - 1) > 1e-6:
                    raise RuntimeError(f'{o.name}: every vertex must follow one bone with weight 1')

    def build(self, model: bpy.types.Object, height: float) -> None:
        self.height = height
        unit = re.sub(r'-[23]$', '', model.name)
        self.timing = timing(unit)
        for name, spec in character_clips(unit).items():
            self.specs.setdefault(name, spec)
        if self.stances is not None:
            self.specs[MOMENT] = 'pose'
            self.specs.update(character_clips(unit, 'book'))
        self._check_bones()
        self.check_parts([model])
        self._measure(model)
        self._make_armature(model)
        if self.stances is not None:
            import book

            self.book = book.channels(self, *self.stances)
            if self.adjust is not None:
                self.book.update(self.adjust(self))
            book.report(model.name, self, self.book, *self.stances)
        for name, spec in self.specs.items():
            self.clips[name] = self._clip(name, spec)
        self._check_clips()
        for name in self.wanted():
            self._keyframe(name, self.clips[name])
        self._check_frames(model)
        marks = ', '.join(
            f'{name} {clip.seconds:.2f} s'
            + ''.join(f' ({mark} at {frame / FPS:.2f} s)' for mark, frame in clip.marks.items())
            + (f' (again at {", ".join(f"{h / FPS:.2f}" for h in clip.hits[1:])} s)' if len(clip.hits or ()) > 1 else '')
            + (f' (ends {self.death_top:.2f} tall)' if name == 'death' else '')
            for name, clip in self.clips.items()
        )
        base = round(self.bottom, 4) + 0.0
        base_between = round(self.bottom_between, 4) + 0.0
        print(f'MODEL {model.name}: {len(self.bones)} bones (budget {MAX_BONES[self.kind]}), clips {marks}; '
              f'over every frame, radius {self.radius:.3f} and base {base:+.4f}; between frames, '
              f'radius {self.radius_between:.3f} and base {base_between:+.4f}; '
              + ', '.join(f'{name} reaches {self.reaches[name][0]:.3f} (frame {self.reaches[name][1]:g})'
                          for name in ACTIONS if name in self.reaches)
              + (f'; its shot leaves from {self.muzzle()}' if self.clips['attack'].muzzle is not None else ''))

    def _measure(self, model) -> None:
        groups = {g.index: g.name for g in model.vertex_groups}
        points = {}
        for v in model.data.vertices:
            bone = next(groups[g.group] for g in v.groups if g.weight > 0)
            points.setdefault(bone, []).append(v.co[:])
        self._points = {bone: np.array(rows) for bone, rows in points.items()}

    def _check_bones(self) -> None:
        if len(self.bones) > MAX_BONES[self.kind]:
            raise RuntimeError(f'{len(self.bones)} bones, over the budget of {MAX_BONES[self.kind]}')
        for name, (parent, _, _) in self.bones.items():
            if not BONE_NAME.match(name):
                raise RuntimeError(f'bone "{name}" is not in lower case with underscores')
            if name != 'root' and parent not in self.bones:
                raise RuntimeError(f'bone "{name}" hangs from "{parent}", which is not a bone')
        for name in self.bones:
            seen, bone = set(), name
            while bone is not None:
                if bone in seen:
                    raise RuntimeError(f'bone "{name}" is its own ancestor')
                seen.add(bone)
                bone = self.bones[bone][0]

    def _make_armature(self, model) -> None:
        scene = bpy.context.scene
        layer = bpy.context.view_layer
        scene.render.fps = FPS
        scene.render.fps_base = 1.0
        data = bpy.data.armatures.new('rig')
        arm = bpy.data.objects.new('rig', data)
        scene.collection.objects.link(arm)
        for o in scene.objects:
            o.select_set(o is arm)
        layer.objects.active = arm
        bpy.ops.object.mode_set(mode='EDIT')
        edit = {}
        for name, (_, head, tail) in self.bones.items():
            bone = data.edit_bones.new(name)
            bone.head = self.joints[head]
            bone.tail = self.joints[tail]
            if (bone.tail - bone.head).length < 1e-4:
                raise RuntimeError(f'bone "{name}" has no length: its joints coincide')
            bone.roll = 0.0
            bone.use_connect = False
            bone.use_deform = name != 'root'
            edit[name] = bone
        for name, (parent, _, _) in self.bones.items():
            if parent is not None:
                edit[name].parent = edit[parent]
        bpy.ops.object.mode_set(mode='OBJECT')
        arm.animation_data_create()
        model.parent = arm
        model.matrix_parent_inverse = Matrix.Identity(4)
        modifier = model.modifiers.new('rig', 'ARMATURE')
        modifier.object = arm
        modifier.use_vertex_groups = True
        modifier.use_bone_envelopes = False
        self.armature = arm

    def _clip(self, name, spec) -> Clip:
        import clips as library

        clip = library.made(self, name, spec)
        if self.flags:
            clip = library.flying(self, name, clip, self.flags)
        if name == 'attack' and self.timing.melee and 'landing' not in clip.marks:
            from footwork import on_foot, on_mount

            if self.mount:
                return on_mount(self, clip)
            if self.figure:
                return on_foot(self, clip)
        return clip

    def _check_clips(self) -> None:
        t = self.timing
        wanted = self.wanted()
        if sorted(self.clips) != sorted(wanted):
            why = '' if t.ability else f', since {t.unit} has no ability and never casts'
            raise RuntimeError(f'clips must be exactly {", ".join(wanted)}{why}, not {", ".join(sorted(self.clips))}')
        for name, clip in self.clips.items():
            low, high = LENGTHS[name]
            if not low - 1e-9 <= clip.seconds <= high + 1e-9:
                raise RuntimeError(f'{name} lasts {clip.seconds:.2f} s, outside {low} to {high} s')
            if clip.loop != (name in LOOPS):
                raise RuntimeError(f'{name} must {"" if name in LOOPS else "not "}loop')
            if clip.loop:
                first, last = self.solve(clip.pose(0)), self.solve(clip.pose(clip.frames))
                for bone in self.bones:
                    a, b = first[bone], last[bone]
                    if a.turn.rotation_difference(b.turn).angle > 1e-4 or (a.at - b.at).length > 1e-5:
                        raise RuntimeError(f'{name} loops but ends away from where it starts ({bone})')
        strike = self.clips['attack'].marks.get('strike')
        if strike != t.strike:
            what = 'blow lands' if t.melee else 'shot leaves'
            raise RuntimeError(f'attack must strike on frame {t.strike} ({t.strike / FPS:.2f} s), when its {what}, '
                               f'and mark it, not on {strike}')
        if not t.ability:
            return
        cast = self.clips['cast']
        height = cast.marks.get('height')
        if height != t.release:
            raise RuntimeError(f'cast must be at its height on frame {t.release} ({t.release / FPS:.2f} s), at the end '
                               f'of its wind-up, and mark it, not on {height}')
        hits = cast.hits if cast.hits is not None else [height]
        if hits != t.hits:
            raise RuntimeError(f'cast must strike or loose on frames {", ".join(map(str, t.hits))}, its ability\'s '
                               f'hits, not on {", ".join(map(str, hits))}')
        if t.dash and 'off' not in cast.marks:
            raise RuntimeError('its ability dashes or charges from its release, so its cast must spring then (`off`)')

    def _keyframe(self, name: str, clip: Clip) -> None:
        action = bpy.data.actions.new(name)
        slot = action.slots.new(id_type='OBJECT', name=self.armature.name)
        strip = action.layers.new('clip').strips.new(type='KEYFRAME')
        bag = strip.channelbag(slot, ensure=True)
        frames = range(clip.frames + 1)
        rotations = {b: [] for b in self.bones if b != 'root'}
        locations = []
        poses = [clip.pose(f) for f in frames]
        moving = [b for b in self.bones if b not in BONES and any(f'{b}_at' in ch for ch in poses)]
        moved = {b: [] for b in moving}
        for ch in poses:
            pose = self._locals(self.solve(ch), moving)
            for bone, values in rotations.items():
                q = pose[bone][0]
                if values and values[-1].dot(q) < 0:
                    q = -q
                values.append(q)
            if 'hips' in pose:
                locations.append(pose['hips'][1])
            for b in moving:
                moved[b].append(pose[b][1])
        still = {b for b, qs in rotations.items() if all(abs(abs(q.w) - 1) < 1e-9 for q in qs)}
        curves = [(f'pose.bones["{b}"].rotation_quaternion', i, [q[i] for q in qs])
                  for b, qs in rotations.items() if b not in still for i in range(4)]
        if any(p.length > 1e-9 for p in locations):
            curves += [('pose.bones["hips"].location', i, [p[i] for p in locations]) for i in range(3)]
        for b in moving:
            if any(p.length > 1e-9 for p in moved[b]):
                curves += [(f'pose.bones["{b}"].location', i, [p[i] for p in moved[b]]) for i in range(3)]
        for path, index, values in curves:
            curve = bag.fcurves.new(path, index=index)
            curve.keyframe_points.add(len(values))
            curve.keyframe_points.foreach_set('co', [c for f, v in zip(frames, values) for c in (f, v)])
            for point in curve.keyframe_points:
                point.interpolation = 'LINEAR'
            curve.update()

    def _play(self, name: str) -> None:
        data = self.armature.animation_data
        data.action = None
        for bone in self.armature.pose.bones:
            bone.matrix_basis = Matrix.Identity(4)
        if name is None:
            return
        action = bpy.data.actions[name]
        data.action = action
        data.action_slot = action.slots[0]

    def _check_frames(self, model) -> None:
        from kit import AHEAD_ANGLE, AHEAD_REACH, HEX_RADIUS

        scene = bpy.context.scene
        groups = {g.index: g.name for g in model.vertex_groups}
        rest = np.array([v.co[:] for v in model.data.vertices])
        owner = [groups[v.groups[0].group] for v in model.data.vertices]
        parts = {}
        for i, bone in enumerate(owner):
            parts.setdefault(bone, []).append(i)
        self.radius, self.bottom = 0.0, math.inf
        self.radius_between, self.bottom_between = 0.0, math.inf
        self.reaches = {}
        for name in self.wanted():
            clip = self.clips[name]
            ahead = name in ACTIONS
            self._play(name)
            out, under = [], []
            motions = [self.solve(clip.pose(f)) for f in range(clip.frames + 1)]
            for f in range(clip.frames):
                for step in range(1, BETWEEN):
                    posed = self.between(motions[f], motions[f + 1], step / BETWEEN)
                    co = np.empty_like(rest)
                    for bone, rows in parts.items():
                        m = posed[bone]
                        co[rows] = (rest[rows] - np.array(m.head)) @ np.array(m.turn.to_matrix()).T + np.array(m.at)
                    radii = np.hypot(co[:, 0], co[:, 1])
                    crowded = crowding(co, ahead)
                    self.reaches[name] = max(self.reaches.get(name, (0.0, 0)), (float(radii.max()), f + step / BETWEEN))
                    self.radius_between = max(self.radius_between, float(radii.max()))
                    self.bottom_between = min(self.bottom_between, float(co[:, 2].min()))
                    if crowded.max() > 1:
                        out.append((f + step / BETWEEN, float(radii[crowded.argmax()]), owner[int(crowded.argmax())]))
                    if co[:, 2].min() < BETWEEN_FLOOR:
                        under.append((f + step / BETWEEN, float(-co[:, 2].min()), owner[int(co[:, 2].argmin())]))
            for f in range(clip.frames + 1):
                scene.frame_set(f)
                graph = bpy.context.evaluated_depsgraph_get()
                posed = model.evaluated_get(graph).to_mesh()
                co = np.empty(len(posed.vertices) * 3)
                posed.vertices.foreach_get('co', co)
                model.evaluated_get(graph).to_mesh_clear()
                co = co.reshape(-1, 3)
                if f in (0, clip.frames // 2):
                    motions = self.solve(clip.pose(f))
                    for i in range(0, len(rest), 37):
                        if (motions[owner[i]](rest[i]) - Vector(co[i])).length > 1e-4:
                            raise RuntimeError(f'{name} frame {f}: Blender poses the model unlike the rig')
                radii = np.hypot(co[:, 0], co[:, 1])
                crowded = crowding(co, ahead)
                self.reaches[name] = max(self.reaches.get(name, (0.0, 0)), (float(radii.max()), f))
                self.radius = max(self.radius, float(radii.max()))
                self.bottom = min(self.bottom, float(co[:, 2].min()))
                if crowded.max() > 1:
                    out.append((f, float(radii[crowded.argmax()]), owner[int(crowded.argmax())]))
                if co[:, 2].min() < FLOOR:
                    under.append((f, float(-co[:, 2].min()), owner[int(co[:, 2].argmin())]))
                if name == 'death' and f == clip.frames:
                    self.death_top = float(co[:, 2].max())
                    if self.death_top > DEATH_LOW * self.height:
                        print(f'WARNING {model.name}: death ends {self.death_top:.2f} tall, not low '
                              f'(under {DEATH_LOW * self.height:.2f})')
            if out:
                out.sort()
                far = max(out, key=lambda o: o[1])
                bones = ', '.join(sorted({o[2] for o in out}))
                room = f'its hex ({HEX_RADIUS}) or {AHEAD_REACH} ahead, within {AHEAD_ANGLE} degrees' if ahead \
                    else f'its hex ({HEX_RADIUS})'
                print(f'WARNING {model.name}: {name} reaches {far[1]:.2f} from the centre, outside {room}, '
                      f'in frames {", ".join(f"{o[0]:g}" for o in out)} ({bones})')
            if under:
                under.sort()
                deep = max(under, key=lambda o: o[1])
                bones = ', '.join(sorted({o[2] for o in under}))
                print(f'WARNING {model.name}: {name} goes {deep[1]:.4f} under the ground, in frames '
                      f'{", ".join(f"{o[0]:g}" for o in under)} ({bones})')
        self._play(None)
        scene.frame_set(0)

    def muzzle(self):
        clip = self.clips['attack']
        if clip.muzzle is None:
            return None
        bone, point = clip.muzzle
        at = self.solve(clip.pose(clip.marks['strike']))[bone](point)
        return [round(c, 4) + 0.0 for c in (at.x, at.z, -at.y)]

    def export(self, model: bpy.types.Object, out: str) -> None:
        for o in bpy.context.scene.objects:
            o.select_set(o in (model, self.armature))
        self.armature['reach'] = round(max(self.radius, self.radius_between), 4)
        self.armature['strike'] = self.clips['attack'].marks['strike']
        if 'cast' in self.clips:
            self.armature['hits'] = self.clips['cast'].hits or [self.clips['cast'].marks['height']]
        muzzle = self.muzzle()
        if muzzle is not None:
            self.armature['muzzle'] = muzzle
        bpy.ops.export_scene.gltf(
            filepath=out,
            export_format='GLB',
            use_selection=True,
            export_yup=True,
            export_apply=True,
            export_texcoords=False,
            export_normals=True,
            export_materials='EXPORT',
            export_vertex_color='NONE',
            export_cameras=False,
            export_lights=False,
            export_extras=True,
            export_morph=False,
            export_skins=True,
            export_influence_nb=4,
            export_all_influences=False,
            export_def_bones=False,
            export_leaf_bone=False,
            export_rest_position_armature=True,
            export_armature_object_remove=False,
            export_hierarchy_flatten_bones=False,
            export_animations=True,
            export_animation_mode='ACTIONS',
            export_anim_single_armature=True,
            export_merge_animation='ACTION',
            export_force_sampling=True,
            export_frame_step=1,
            export_frame_range=False,
            export_anim_slide_to_zero=False,
            export_negative_frame='SLIDE',
            export_bake_animation=False,
            export_reset_pose_bones=True,
            export_optimize_animation_size=True,
            export_optimize_animation_keep_anim_armature=False,
            export_optimize_animation_keep_anim_object=False,
        )
        size = os.path.getsize(out)
        limit = self.limits[self.kind]
        print(f'MODEL {model.name}: {size / 1000:.1f} KB (limit {limit / 1000:g} KB)')
        if size >= limit:
            raise RuntimeError(f'{model.name}.glb is {size} bytes, over the limit of {limit}')

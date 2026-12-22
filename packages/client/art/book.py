import bpy
import numpy as np
from mathutils import Matrix, Vector
from rig import BONES, LIMBS, MOUNT_LEGS, Motion, V, aligning, joint

SHARED = 3
STRAIGHT = 1e-6


class Stance:
    def __init__(self):
        self.joints = {}
        self.parts = {}
        for o in bpy.context.scene.objects:
            if o.type != 'MESH':
                continue
            at = np.array([(o.matrix_world @ v.co)[:] for v in o.data.vertices])
            if o.get('joint'):
                self.joints[o['joint']] = Vector(at[0])
                continue
            names = {g.index: g.name for g in o.vertex_groups}
            held = [next((names[g.group] for g in v.groups if g.weight > 0), None) for v in o.data.vertices]
            self.parts[o.name] = (at, held)

    def move(self, matrix, joints=None) -> 'Stance':
        for name, point in self.joints.items():
            if joints is None or name in joints:
                self.joints[name] = matrix @ point
        self.parts = {name: (np.array([(matrix @ Vector(p))[:] for p in at]), held)
                      for name, (at, held) in self.parts.items()}
        return self


def stance(build) -> Stance:
    build()
    return Stance()


def rigid(a, b):
    ca, cb = a.mean(axis=0), b.mean(axis=0)
    u, s, vt = np.linalg.svd((a - ca).T @ (b - cb))
    if s[1] < STRAIGHT:
        return None
    flip = np.diag([1.0, 1.0, np.sign(np.linalg.det(vt.T @ u.T)) or 1.0])
    turn = vt.T @ flip @ u.T
    return Matrix(turn.tolist()).to_quaternion(), Vector(ca), Vector(cb)


def shared_points(rest: Stance, book: Stance) -> dict:
    found = {}
    for name, (at, held) in rest.parts.items():
        there = book.parts.get(name)
        if there is None or len(there[0]) != len(at):
            continue
        for p, q, bone in zip(at, there[0], held):
            found.setdefault(bone, ([], []))
            found[bone][0].append(p)
            found[bone][1].append(q)
    return {bone: (np.array(p), np.array(q)) for bone, (p, q) in found.items() if len(p) >= SHARED}


def across(joints, a, b, c, d):
    return joints[b] - joints[a], joints[d] - joints[c]


FRAMES = {
    'hips': ('pelvis', 'waist', 'hip_r', 'hip_l'),
    'spine': ('waist', 'neck', 'shoulder_r', 'shoulder_l'),
    'hand_l': ('grip_l', 'tip_l', 'grip_l', 'face_l'),
    'hand_r': ('grip_r', 'tip_r', 'grip_r', 'face_r'),
}


class Matched:
    def __init__(self, rig, rest: Stance, book: Stance):
        self.rig, self.rest, self.book = rig, rest, book
        self.motions = {}
        points = shared_points(rest, book)
        for bone, (_, head, _) in rig.bones.items():
            start = rest.joints.get(head, V(0, 0, 0))
            fitted = rigid(*points[bone]) if bone in points else None
            if fitted is not None:
                turn, a, b = fitted
                self.motions[bone] = Motion(turn, b + turn @ (start - a), start)
            elif bone in FRAMES and all(j in s.joints for j in FRAMES[bone] for s in (rest, book)):
                turn = aligning(*across(rest.joints, *FRAMES[bone]), *across(book.joints, *FRAMES[bone]))
                self.motions[bone] = Motion(turn, book.joints[head].copy(), start)

    def turn(self, bone):
        found = self.motions.get(bone)
        return found.turn if found is not None else None

    def at(self, joint, bone):
        found = self.motions.get(bone)
        return found(self.rest.joints[joint]) if found is not None else self.book.joints[joint]


def bent(joints, start, middle, end):
    along = (joints[end] - joints[start]).normalized()
    out = joints[middle] - joints[start]
    return out - out.dot(along) * along


def hoofed(rig, leg, rest, book) -> dict:
    from clips import degrees_of

    top, knee, fetlock, toe = (f'mount_{leg}_{where}' for where in ('top', 'knee', 'fetlock', 'toe'))
    if toe not in book:
        return {}
    foot = (rest[toe] - rest[fetlock]).rotation_difference(book[toe] - book[fetlock])
    return {f'mount_{leg}_at': book[fetlock].copy(), f'mount_{leg}_bend': bent(book, top, knee, fetlock),
            rig.mount.legs[leg][2]: degrees_of(foot)}


def marked_leg(leg, points) -> None:
    for where, point in zip(('top', 'knee', 'fetlock', 'toe'), points):
        joint(f'mount_{leg}_{where}', point)


def channels(rig, rest: Stance, book: Stance) -> dict:
    from clips import Steed, degrees_of

    m = Matched(rig, rest, book)
    ch = Steed(rig).stance() if rig.mount is not None else {}

    def solved(bone):
        return rig.solve(ch)[bone]

    def place(bone, move):
        parent = rig.bones[bone][0]
        turn = m.turn(bone)
        above = solved(parent)
        ch[bone] = V(0, 0, 0) if turn is None else degrees_of(above.turn.inverted() @ turn)
        if turn is not None and move:
            offset = above.turn.inverted() @ (m.motions[bone].at - above(rig.joints[rig.bones[bone][1]]))
            ch[f'{bone}_at'] = offset

    mount = list(rig.mount.bones) if rig.mount is not None else []
    legs = {b: leg for leg, chain in rig.mount.legs.items() for b in chain} if rig.mount is not None else {}
    for bone in mount:
        if bone in legs:
            continue
        place(bone, bone == 'mount_body')
    for leg in MOUNT_LEGS if mount else ():
        ch.update(hoofed(rig, leg, rest.joints, book.joints))
    if not rig.figure:
        for bone in rig.order():
            if bone != 'root' and bone not in mount:
                place(bone, rig.bones[bone][0] == 'root')
        return ch

    place('hips', True)
    place('spine', False)
    place('head', False)
    chest, seat = solved('spine'), solved(rig.seat)
    into_chest, into_seat = chest.turn.inverted(), seat.turn.inverted()
    for s in ('l', 'r'):
        hand, foot = LIMBS[f'arm_{s}'][2], LIMBS[f'leg_{s}'][2]
        ch[f'hand_{s}_at'] = chest.head + into_chest @ (m.at(f'wrist_{s}', hand) - chest.at)
        ch[f'hand_{s}_aim'] = into_chest @ (m.turn(hand) or chest.turn)
        ch[f'hand_{s}_world'] = 0.0
        ch[f'elbow_{s}'] = into_chest @ bent(book.joints, f'shoulder_{s}', f'elbow_{s}', f'wrist_{s}')
        ch[f'foot_{s}_at'] = seat.head + into_seat @ (m.at(f'ankle_{s}', foot) - seat.at)
        ch[f'knee_{s}'] = into_seat @ bent(book.joints, f'hip_{s}', f'knee_{s}', f'ankle_{s}')
        ch[foot] = degrees_of(into_seat @ (m.turn(foot) or seat.turn))
    for bone in rig.order():
        if bone not in BONES and bone not in mount:
            place(bone, bone in m.motions)
    return ch


def report(name, rig, ch, rest: Stance, book: Stance) -> None:
    motions = rig.solve(ch)
    worst = {}
    for bone, (a, b) in shared_points(rest, book).items():
        if bone not in motions:
            continue
        motion = motions[bone]
        turn = np.array(motion.turn.to_matrix())
        posed = (a - np.array(motion.head)) @ turn.T + np.array(motion.at)
        worst[bone] = float(np.linalg.norm(posed - b, axis=1).max())
    off = ', '.join(f'{bone} {gap:.3f}' for bone, gap in sorted(worst.items(), key=lambda w: -w[1]) if gap > 0.02)
    print(f'MODEL {name}: its moment is within 0.02 of its book pose' + (f' but for {off}' if off else ''))

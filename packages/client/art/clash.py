import sys
from collections import defaultdict

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MARGIN = 0.004
STEP = 0.01


def options():
    plain, named = [], {'clips': [], 'leave': [], 'carried': [], 'targets': [], 'chest-on': []}
    for arg in sys.argv[sys.argv.index('--') + 1:]:
        if arg.startswith('--'):
            key, _, value = arg[2:].partition('=')
            if key not in named:
                raise SystemExit(f'clash.py: no option --{key}')
            named[key] = [x for x in value.split(',') if x]
        else:
            plain.append(arg)
    if len(plain) == 3:
        named['clips'] = plain.pop().split(',')
    if len(plain) != 2:
        raise SystemExit('clash.py: give the model and the chest material (README.md, Checking clashes)')
    return plain[0], plain[1].split(','), named


PATH, CHEST, OPTS = options()
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
bpy.ops.import_scene.gltf(filepath=PATH)
arm = next(o for o in scene.objects if o.type == 'ARMATURE')
mesh = next(o for o in scene.objects if o.type == 'MESH')
me = mesh.data
bones = arm.data.bones

group = {g.index: g.name for g in mesh.vertex_groups}
owner = []
for v in me.vertices:
    gs = [g for g in v.groups if g.weight > 0.5]
    owner.append(group[gs[0].group] if gs else None)
material = [me.materials[p.material_index].name for p in me.polygons]
mat_of = defaultdict(set)
for p in me.polygons:
    for i in p.vertices:
        mat_of[i].add(material[p.index])
to_armature = arm.matrix_world.inverted() @ mesh.matrix_world
REST = np.array([tuple(to_armature @ v.co) for v in me.vertices])


def where(i):
    return tuple(arm.matrix_world @ Vector(REST[i]))


class Target:
    def __init__(self, name, bone, faces):
        self.name, self.bone = name, bone
        ids = sorted({i for f in faces for i in me.polygons[f].vertices})
        points = REST[ids]
        bm = bmesh.new()
        for p in points:
            bm.verts.new(p)
        bmesh.ops.convex_hull(bm, input=bm.verts)
        bm.normal_update()
        normals, offsets = [], []
        middle = Vector(points.mean(axis=0))
        for f in bm.faces:
            n = f.normal.normalized()
            if n.length < 0.5:
                continue
            d = n.dot(f.verts[0].co)
            if d - n.dot(middle) < 0:
                n, d = -n, -d
            normals.append(tuple(n))
            offsets.append(d)
        self.volume = bm.calc_volume()
        bm.free()
        self.normals, self.offsets = np.array(normals), np.array(offsets)
        self.faces = faces
        self.tree = BVHTree.FromPolygons([tuple(p) for p in REST], [tuple(me.polygons[f].vertices) for f in faces])

    def hull(self, q):
        return np.min(self.offsets[None, :] - q @ self.normals.T, axis=1)

    def under(self, q):
        loc, normal, index, dist = self.tree.find_nearest(Vector(q))
        if loc is None:
            return -1.0, None
        return (dist if (Vector(q) - loc).dot(normal) < 0 else -dist), self.faces[index]


def islands(faces):
    parent = {}

    def find(i):
        while parent.setdefault(i, i) != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    at = {}
    for f in faces:
        vs = me.polygons[f].vertices
        for i in vs:
            key = tuple(np.round(REST[i], 5))
            parent.setdefault(i, i)
            if key in at:
                parent[find(i)] = find(at[key])
            else:
                at[key] = i
        for i in vs[1:]:
            a, b = find(vs[0]), find(i)
            if a != b:
                parent[a] = b
    pieces = defaultdict(list)
    for f in faces:
        pieces[find(me.polygons[f].vertices[0])].append(f)
    return list(pieces.values())


def on(bone, keep=lambda m: True):
    return [p.index for p in me.polygons if all(owner[i] == bone for i in p.vertices)
            and keep(material[p.index]) and material[p.index] not in OPTS['leave']]


TARGETS = []
head = on('head')
if head:
    TARGETS.append(Target('head', 'head', head))
CHEST_ON = (OPTS['chest-on'] or ['spine'])[0]
pieces = islands(on(CHEST_ON, lambda m: m in CHEST))
if not pieces:
    raise SystemExit(f'clash.py: nothing on the {CHEST_ON} in {",".join(CHEST)}')
chests = sorted((Target('chest', CHEST_ON, faces) for faces in pieces), key=lambda t: -t.volume)
TARGETS.append(chests[0])
print(f'CHEST {",".join(CHEST)}: the largest of {len(chests)} islands on the {CHEST_ON}, '
      f'{len(chests[0].faces)} faces, {chests[0].volume * 1000:.1f} litres')
for bone in OPTS['targets']:
    faces = on(bone)
    if faces:
        TARGETS.append(Target(bone, bone, faces))
    else:
        print(f'TARGET {bone}: no parts, not tested')

carried = set()
for name in ('hand_l', 'hand_r', *OPTS['carried']):
    if name in bones:
        carried.update([name] + [b.name for b in bones[name].children_recursive])
heads, tails, shares, labels, whats = [], [], [], [], []
for e in me.edges:
    a, b = e.vertices
    if owner[a] not in carried or owner[b] not in carried:
        continue
    n = max(1, int((Vector(REST[b]) - Vector(REST[a])).length / STEP))
    what = '/'.join(sorted(mat_of[a] & mat_of[b])) or '/'.join(sorted(mat_of[a] | mat_of[b]))
    for k in range(n + 1):
        heads.append(a)
        tails.append(b)
        shares.append(k / n)
        labels.append(owner[a] if k / n < 0.5 else owner[b])
        whats.append(what)
heads, tails = np.array(heads, dtype=int), np.array(tails, dtype=int)
shares = np.array(shares, dtype=float)[:, None]
built = REST[heads] + (REST[tails] - REST[heads]) * shares
labels = np.array(labels)
by_bone = defaultdict(list)
for i in sorted({*heads, *tails}):
    by_bone[owner[i]].append(i)
print(f'CARRIED {", ".join(sorted(by_bone))}: {len(shares)} points')


def skins():
    return {pb.name: np.array(pb.matrix @ bones[pb.name].matrix_local.inverted()) for pb in arm.pose.bones}


def clashes(skin):
    posed = np.zeros_like(REST)
    for bone, ids in by_bone.items():
        m = skin[bone]
        posed[ids] = REST[ids] @ m[:3, :3].T + m[:3, 3]
    points = posed[heads] + (posed[tails] - posed[heads]) * shares
    found = []
    for t in TARGETS:
        back = np.linalg.inv(skin[t.bone])
        q = points @ back[:3, :3].T + back[:3, 3]
        hull = t.hull(q)
        deepest = {}
        for i in np.nonzero(hull > MARGIN)[0]:
            under, face = t.under(q[i])
            d = min(hull[i], under)
            if d > MARGIN and d > deepest.get(labels[i], (0.0,))[0]:
                deepest[labels[i]] = (d, whats[i], material[face], (built[i], q[i]))
        for bone, (d, what, into, at) in sorted(deepest.items()):
            found.append((bone, t.name, d, what, into, at))
    return found


def line(when, bone, target, d, what, into, at):
    a, b = (tuple(arm.matrix_world @ Vector(p)) for p in at)
    return (f'CLASH {when}: {bone} ({what}) {d * 1000:.0f} mm into the {target} ({into}), '
            f'from ({a[0]:.2f}, {a[1]:.2f}, {a[2]:.2f}) to ({b[0]:.2f}, {b[1]:.2f}, {b[2]:.2f})')


def spans(frames):
    runs, start, last = [], frames[0], frames[0]
    for f in frames[1:]:
        if f - last > 0.5:
            runs.append((start, last))
            start = f
        last = f
    runs.append((start, last))
    return ', '.join(f'{a:g}' if a == b else f'{a:g} to {b:g}' for a, b in runs)


data = arm.animation_data
for track in data.nla_tracks:
    track.mute = True
rest = clashes({b.name: np.identity(4) for b in bones})
for bone, target, d, what, into, at in rest:
    print(line('rest', bone, target, d, what, into, at))
total, frames_hit = 0, 0
for action in sorted(bpy.data.actions, key=lambda a: a.name):
    if OPTS['clips'] and action.name not in OPTS['clips']:
        continue
    data.action = action
    data.action_slot = action.slots[0]
    last = round(action.frame_range[1])
    summary = defaultdict(list)
    for f in [x / 2 for x in range(2 * last + 1)]:
        scene.frame_set(int(f), subframe=f - int(f))
        found = clashes(skins())
        frames_hit += bool(found)
        for bone, target, d, what, into, at in found:
            print(line(f'{action.name} frame {f:g}', bone, target, d, what, into, at))
            summary[(bone, target)].append((f, d))
            total += 1
    for (bone, target), hits in sorted(summary.items()):
        f, d = max(hits, key=lambda h: h[1])
        print(f'CLIP {action.name}: {bone} into the {target} on frames {spans([h[0] for h in hits])}, '
              f'deepest {d * 1000:.0f} mm on frame {f:g}')
print(f'CHECKED {PATH}: {total} clashes on {frames_hit} frames and half frames')

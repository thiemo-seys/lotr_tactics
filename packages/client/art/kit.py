"""What the game's models share, in the Faceted style (docs/viewer-spec.md section 4, README.md).

A model script calls `reset()`, builds the model from parts with materials from `material()`, and
ends with `finish()`, which joins, checks and exports it to packages/client/public/models/. Run it
headless:

    blender --background --factory-startup --python-exit-code 1 --python units/<id>.py [-- <out.glb>]

Coordinates are Blender's: z up, and the model faces -Y, which is +Z in the game, so a character's
right hand is at -X. 1 Blender unit is 1 game unit, and the origin is the centre of the model's
base, on the ground.

Forms are built from hand-placed vertices: rings of points (`ellipse()`, `segment()`, or
`path_rings()` along a bent line) joined into bands of quads by `loft()`, and made into a mesh by
`part()`, which winds every face to point outwards. `lean()`, `turn()` and `stoop()` pose parts
built upright. Gimli (units/gimli.py) is the reference for how they are used.

A rigged model (rig.py) binds each part to a bone as it is made, inside `with bone(name):`, which
every helper here honours, since they all end in `part()` or `primitive()`; and it passes its `Rig`
to `finish()`, which builds the armature and the clips and exports them with the mesh.
"""

import math
import os
import random
import sys
from contextlib import contextmanager
from itertools import pairwise

import bpy
from mathutils import Matrix, Vector

# The `team` material is built in TEAM_BLUE, the authoring colour the .glb files keep. The client,
# board.mjs and preview.py all recolour it to the unit's livery from packages/client/src/livery.json
# (docs/viewer-spec.md section 4, Livery), the same on both sides.
TEAM_BLUE = 0x4A90D9

# The pawn the models replace is 1.35 tall, and a hex is drawn with a circumradius of 0.94.
PAWN_HEIGHT = 1.35
HEX_RADIUS = 0.94
# A rigged model's attack and cast may reach further ahead, towards what it strikes, than its other
# clips: up to AHEAD_REACH from its centre within AHEAD_ANGLE degrees of straight ahead, the wedge
# that points at the hex in front of it, and within the hex elsewhere (placeholders,
# docs/viewer-spec.md section 4, Size).
AHEAD_REACH = 1.3
AHEAD_ANGLE = 30

# Triangle budgets (placeholders, docs/viewer-spec.md section 4).
UNIT_BUDGET = 800
MOUNTED_BUDGET = 1200
LARGE_BUDGET = 2000
# A 2★ unit's gear model (<id>-2) has 12.5% more, and a 3★ unit's book model (<id>-3) 25% more
# (docs/viewer-spec.md section 4, "Star levels").
GEAR_BUDGET = 900
MOUNTED_GEAR_BUDGET = 1350
LARGE_GEAR_BUDGET = 2250
BOOK_BUDGET = 1000
MOUNTED_BOOK_BUDGET = 1500
LARGE_BOOK_BUDGET = 2500

# Metal looks dark in the game, which has no environment map, so steel is a light grey instead.
MAX_METALLIC = 0.15

MODELS = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'models'))

# Colours most models share (sRGB): earthy and a little desaturated, so the team colour is the one
# saturated part.
STEEL = 0xA9B2BA
MAIL = 0x7F8993
LEATHER = 0x6A4A32
BOOTS = 0x3A2C23
CLOTH = 0x574B3F
BRASS = 0xB8913F
WOOD = 0x8A6642
EYES = 0x1E1612


def output_path(name: str) -> str:
    """The .glb path given after `--` on the command line, or the model's place in public/models."""
    argv = sys.argv
    if '--' in argv and len(argv) > argv.index('--') + 1:
        return argv[argv.index('--') + 1]
    os.makedirs(MODELS, exist_ok=True)
    return os.path.join(MODELS, f'{name}.glb')


def reset() -> None:
    """An empty scene, 1 Blender unit to 1 game unit."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene.unit_settings.scale_length = 1.0


def linear(colour: int) -> tuple[float, float, float, float]:
    """An sRGB hex colour such as 0x4a90d9, as the linear RGBA Blender and glTF store."""

    def channel(c: int) -> float:
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (channel(colour >> 16 & 255), channel(colour >> 8 & 255), channel(colour & 255), 1.0)


def material(
    name: str,
    colour: int,
    roughness: float = 0.85,
    metallic: float = 0.0,
    emission: int | None = None,
    emission_strength: float = 1.0,
) -> bpy.types.Material:
    """A plain coloured material, or the existing one with this name.

    Keep `metallic` at MAX_METALLIC or below; `finish()` fails a model above it.
    """
    existing = bpy.data.materials.get(name)
    if existing is not None:
        return existing
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(colour)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission is not None:
        bsdf.inputs['Emission Color'].default_value = linear(emission)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    mat.diffuse_color = linear(colour)
    return mat


def team_material() -> bpy.types.Material:
    """The material the client recolours for each team."""
    return material('team', TEAM_BLUE)


# Binding parts to bones (rig.py): the bone parts made now follow, innermost last.
_BINDING = []


@contextmanager
def bone(name: str, follows=None):
    """Binds every part made inside it to the bone `name`, rigidly: each vertex follows that one bone
    with weight 1, so the part moves as a solid piece (docs/viewer-spec.md section 4, Rigs and clips).
    `follows`, for the rare vertex that should follow another bone on purpose (the middle of a
    bowstring following the drawing hand), is a function of a vertex's position, as the part is
    made, giving that bone's name, or None to stay on `name`."""
    _BINDING.append((name, follows))
    try:
        yield
    finally:
        _BINDING.pop()


def _bind(obj: bpy.types.Object) -> None:
    """Puts a new part's vertices in the vertex group of the bone they follow, if one is bound."""
    if not _BINDING:
        return
    name, follows = _BINDING[-1]
    groups = {}
    for v in obj.data.vertices:
        chosen = follows(obj.matrix_basis @ v.co) if follows is not None else None
        groups.setdefault(chosen or name, []).append(v.index)
    for bone_name, indices in groups.items():
        group = obj.vertex_groups.get(bone_name) or obj.vertex_groups.new(name=bone_name)
        group.add(indices, 1.0, 'REPLACE')


def trim_material() -> bpy.types.Material:
    """Fittings such as buckles, clasps, sword guards and bridle mounts, which the client colours
    iron, silver or gold by star level (docs/viewer-spec.md section 4, "Star levels"). Brass here,
    for previews."""
    return material('trim', BRASS, roughness=0.55, metallic=0.1)


def primitive(kind: str, mat: bpy.types.Material, scale=(1, 1, 1), **kwargs) -> bpy.types.Object:
    """Adds a `bpy.ops.mesh.primitive_<kind>_add` mesh (cube, cylinder, cone, ico_sphere, ...) with
    one material, and returns it. Other arguments, such as `location`, `rotation`, `vertices` or
    `radius`, go to the operator. Keep segment counts low: 4 to 8 round a cylinder or cone, and
    subdivisions=1 for an ico sphere."""
    getattr(bpy.ops.mesh, f'primitive_{kind}_add')(**kwargs)
    obj = bpy.context.active_object
    obj.scale = scale
    obj.data.materials.append(mat)
    _bind(obj)
    return obj


# Geometry --------------------------------------------------------------------------------------


def V(x, y, z):
    return Vector((x, y, z))


def newell(points):
    """A polygon's normal (not normalised), sound for slightly bent polygons."""
    n = Vector((0.0, 0.0, 0.0))
    for p, q in zip(points, points[1:] + points[:1]):
        n.x += (p.y - q.y) * (p.z + q.z)
        n.y += (p.z - q.z) * (p.x + q.x)
        n.z += (p.x - q.x) * (p.y + q.y)
    return n


def wind(verts, faces, inside=None, outward=None):
    """Faces wound to point away from `inside` (a point, or a function of the face's centre giving
    one) or along `outward`, so normals are right however a face was listed."""
    verts = [Vector(v) for v in verts]
    wound = []
    for face in faces:
        points = [verts[i] for i in face]
        centre = sum(points, Vector()) / len(points)
        if outward is not None:
            away = Vector(outward)
        else:
            away = centre - (inside(centre) if callable(inside) else Vector(inside))
        wound.append(tuple(reversed(face)) if newell(points).dot(away) < 0 else tuple(face))
    return wound


def part(name, verts, faces, mats, face_mats=None, inside=None, outward=None):
    """A mesh object with one or more materials (`face_mats` indexes `mats` per face), its faces
    wound by `wind()` when given `inside` or `outward`."""
    mats = list(mats) if isinstance(mats, (list, tuple)) else [mats]
    if inside is not None or outward is not None:
        faces = wind(verts, faces, inside, outward)
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    for m in mats:
        data.materials.append(m)
    for poly, index in zip(data.polygons, face_mats or [0] * len(faces)):
        poly.material_index = index
    if data.validate():
        raise RuntimeError(f'{name}: invalid geometry')
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    _bind(obj)
    return obj


def ellipse(cx, cy, z, rx, ry, n, phase=0.0, zs=None):
    """n points round an ellipse, counter-clockwise from above, the first at `phase` degrees from +X.
    `zs` gives each point its own height."""
    points = []
    for i in range(n):
        a = math.radians(phase) + math.tau * i / n
        points.append(V(cx + rx * math.cos(a), cy + ry * math.sin(a), zs[i] if zs else z))
    return points


def loft(rings, closed=True):
    """Quads joining consecutive rings of equal length: vertices, faces and each face's band."""
    n = len(rings[0])
    verts = [Vector(v) for ring in rings for v in ring]
    faces, bands = [], []
    for r in range(len(rings) - 1):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            faces.append((r * n + i, r * n + j, (r + 1) * n + j, (r + 1) * n + i))
            bands.append(r)
    return verts, faces, bands


def on_surface(triangles, x, z):
    """The y of the first triangle under (x, z), seen along y: places a detail on a surface."""
    for a, b, c in triangles:
        det = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)
        u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / det
        v = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / det
        if u >= 0 and v >= 0 and u + v <= 1:
            return a.y + u * (b.y - a.y) + v * (c.y - a.y)
    raise ValueError(f'nothing under ({x}, {z})')


def frame(axis):
    """Unit vectors u, v across `axis` such that (u, v, axis) is right-handed."""
    a = Vector(axis).normalized()
    helper = V(0, 0, 1) if abs(a.z) < 0.95 else V(0, 1, 0)
    u = a.cross(helper).normalized()
    return u, a.cross(u)


def segment(start, end, stations, n, phase=0.0, squash=1.0):
    """Rings of n points round the line from `start` to `end`; `stations` are (fraction, radius)."""
    start, end = Vector(start), Vector(end)
    u, v = frame(end - start)
    rings = []
    for t, r in stations:
        c = start.lerp(end, t)
        ring = []
        for i in range(n):
            a = math.radians(phase) + math.tau * i / n
            ring.append(c + r * math.cos(a) * u + r * squash * math.sin(a) * v)
        rings.append(ring)
    return rings


def nearest_on_line(a, b):
    """A function giving the point on the line through a and b nearest to a point."""
    a, b = Vector(a), Vector(b)
    d = (b - a).normalized()
    return lambda p: a + d * (p - a).dot(d)


def nearest_on_polyline(points):
    """A function giving the point on the polyline through `points` nearest to a point: the inside
    of a bent form, to wind its faces round."""
    points = [Vector(p) for p in points]

    def nearest(c):
        best = None
        for a, b in pairwise(points):
            ab = b - a
            t = max(0.0, min(1.0, (c - a).dot(ab) / ab.length_squared))
            q = a + t * ab
            if best is None or (c - q).length < (c - best).length:
                best = q
        return best

    return nearest


def tube(name, start, end, stations, mats, band_mats=None, n=6, phase=0.0, squash=1.0):
    """A faceted tube along a straight line, open at both ends (they hide inside other parts)."""
    verts, faces, bands = loft(segment(start, end, stations, n, phase, squash))
    face_mats = [band_mats[b] for b in bands] if band_mats else None
    return part(name, verts, faces, mats, face_mats, inside=nearest_on_line(start, end))


def path_rings(points, radii, n=6, phase=0.0, side=None, level_end=False):
    """Rings of n points round the bent line through `points`, one at each point with its radius,
    square to the line there (to the bisector at a bend). A radius is a number, or (across, deep) for
    a flattened ring. `side` is the way `across` points, kept square to the line; without it the
    first ring's is carried down the line without twisting. `level_end` lays the last ring level,
    for a foot or hoof on the ground."""
    points = [Vector(p) for p in points]
    rings, axis, across = [], None, None
    for k, p in enumerate(points):
        dirs = []
        if k > 0:
            dirs.append((p - points[k - 1]).normalized())
        if k < len(points) - 1:
            dirs.append((points[k + 1] - p).normalized())
        previous, axis = axis, sum(dirs, Vector()).normalized()
        if level_end and k == len(points) - 1:
            axis = V(0, 0, math.copysign(1.0, axis.z))
        if side is not None:
            guide = Vector(side)
        elif across is None:
            guide = frame(axis)[0]
        else:
            guide = previous.rotation_difference(axis) @ across
        across = (guide - guide.dot(axis) * axis).normalized()
        deep = axis.cross(across)
        ra, rd = (radii[k], radii[k]) if isinstance(radii[k], (int, float)) else radii[k]
        ring = []
        for i in range(n):
            a = math.radians(phase) + math.tau * i / n
            ring.append(p + ra * math.cos(a) * across + rd * math.sin(a) * deep)
        rings.append(ring)
    return rings


def bent_tube(name, points, radii, mats, band_mats=None, n=6, phase=0.0, side=None, level_end=False,
              start=None, end=None):
    """A faceted tube along the bent line through `points`, on path_rings(): limbs, tails, staves,
    branches, horns, braids and bows. Each end is left open (None) where it hides inside another
    part, closed by a flat cap ('cap'), or drawn to the point given as `start` or `end`."""
    points = [Vector(p) for p in points]
    rings = path_rings(points, radii, n, phase, side, level_end)
    verts, faces, bands = loft(rings)
    face_mats = [band_mats[b] for b in bands] if band_mats else [0] * len(faces)
    faces = wind(verts, faces, inside=nearest_on_polyline(points))
    ends = [  # how it closes, its ring's first vertex, centre and outward direction, and material
        (start, 0, points[0], points[0] - points[1], face_mats[0]),
        (end, (len(rings) - 1) * n, points[-1], points[-1] - points[-2], face_mats[-1]),
    ]
    for close, first, centre, ahead, mat in ends:
        if close == 'cap':
            faces += wind(verts, [tuple(range(first, first + n))], outward=ahead)
            face_mats.append(mat)
        elif close is not None:
            verts.append(Vector(close))
            fan = [(first + i, first + (i + 1) % n, len(verts) - 1) for i in range(n)]
            faces += wind(verts, fan, inside=centre - 0.01 * ahead.normalized())
            face_mats += [mat] * n
    return part(name, verts, faces, mats, face_mats)


def cone(name, base, apex, radius, mat, n=6, phase=0.0, squash=1.0, back='cap'):
    """A closed point: a ring of n round `base`, square to the line to `apex`, drawn to `apex`, for
    spikes, claws, crown tines, horns and pommels. `back` closes the base with a flat cap ('cap'),
    draws it to a second point given (a pommel or a gem), or leaves it open (None) where it hides
    inside another part."""
    base, apex = Vector(base), Vector(apex)
    verts = segment(base, apex, [(0, radius)], n, phase, squash)[0] + [apex]
    faces = [(i, (i + 1) % n, n) for i in range(n)]
    if back == 'cap':
        faces.append(tuple(range(n)))
    elif back is not None:
        verts.append(Vector(back))
        faces += [(i, (i + 1) % n, n + 1) for i in range(n)]
    return part(name, verts, faces, mat, inside=base.lerp(apex, 0.01))


def box(name, centre, axes, half, mat, taper=1.0):
    """A box round `centre` with half-sizes `half` along three unit `axes`; the face towards
    +axes[0] is scaled by `taper`, which reads as knuckles or a bevel."""
    a, b, c = (Vector(x).normalized() for x in axes)
    verts = []
    for sa in (-1, 1):
        k = taper if sa > 0 else 1.0
        for sb, sc in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append(Vector(centre) + sa * half[0] * a + k * (sb * half[1] * b + sc * half[2] * c))
    faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return part(name, verts, faces, mat, inside=centre)


# An icosahedron's corners and faces, for icosphere().
GOLDEN = (1 + 5**0.5) / 2
ICOSAHEDRON = [
    (-1, GOLDEN, 0), (1, GOLDEN, 0), (-1, -GOLDEN, 0), (1, -GOLDEN, 0),
    (0, -1, GOLDEN), (0, 1, GOLDEN), (0, -1, -GOLDEN), (0, 1, -GOLDEN),
    (GOLDEN, 0, -1), (GOLDEN, 0, 1), (-GOLDEN, 0, -1), (-GOLDEN, 0, 1),
]
ICOSAHEDRON_FACES = [
    (0, 11, 5), (0, 5, 1), (0, 1, 7), (0, 7, 10), (0, 10, 11), (1, 5, 9), (5, 11, 4), (11, 10, 2),
    (10, 7, 6), (7, 1, 8), (3, 9, 4), (3, 4, 2), (3, 2, 6), (3, 6, 8), (3, 8, 9), (4, 9, 5),
    (2, 4, 11), (6, 2, 10), (8, 6, 7), (9, 8, 1),
]


def icosphere(subdivisions=0):
    """Points on the unit sphere and its triangles: an icosahedron, each triangle split in four
    `subdivisions` times (20, 80 or 320 triangles)."""
    verts = [Vector(p).normalized() for p in ICOSAHEDRON]
    faces = list(ICOSAHEDRON_FACES)
    middle = {}  # the new point on each edge, by the edge's ends

    def midpoint(a, b):
        key = (min(a, b), max(a, b))
        if key not in middle:
            middle[key] = len(verts)
            verts.append(((verts[a] + verts[b]) / 2).normalized())
        return middle[key]

    for _ in range(subdivisions):
        middle.clear()
        split = []
        for a, b, c in faces:
            ab, bc, ca = midpoint(a, b), midpoint(b, c), midpoint(c, a)
            split += [(a, ab, ca), (b, bc, ab), (c, ca, bc), (ab, bc, ca)]
        faces = split
    return verts, faces


def lump(name, centre, radii, mat, seed, rough=0.1, subdivisions=0, angles=(0, 0, 0)):
    """A rough ball for boulders, stones and clumps of leaves: an icosphere() scaled to `radii`
    (half-sizes along x, y and z, or one radius), each point pushed in or out by up to `rough` of
    it, the same every build for the same `seed`, and turned by `angles` (degrees about x, y, z)."""
    rx, ry, rz = (radii,) * 3 if isinstance(radii, (int, float)) else radii
    rotation = (
        Matrix.Rotation(math.radians(angles[2]), 3, 'Z')
        @ Matrix.Rotation(math.radians(angles[1]), 3, 'Y')
        @ Matrix.Rotation(math.radians(angles[0]), 3, 'X')
    )
    centre = Vector(centre)
    unit, faces = icosphere(subdivisions)
    jitter = random.Random(seed)
    verts = []
    for p in unit:
        k = 1 + jitter.uniform(-rough, rough)
        verts.append(centre + rotation @ V(k * p.x * rx, k * p.y * ry, k * p.z * rz))
    return part(name, verts, faces, mat, inside=centre)


def lean(objects, pivot, degrees):
    """Tips objects forward (towards -Y) about a horizontal axis through `pivot`."""
    tip = Matrix.Rotation(math.radians(degrees), 4, 'X')
    turn = Matrix.Translation(pivot) @ tip @ Matrix.Translation(-pivot)
    for obj in objects:
        obj.data.transform(turn)


def turn(objects, pivot, degrees):
    """Turns objects about an upright axis through `pivot`, to the model's left (+X) for positive
    degrees: the sideways counterpart of lean(), for twisted poses."""
    pivot = Vector(pivot)
    spin = Matrix.Rotation(math.radians(degrees), 4, 'Z')
    turning = Matrix.Translation(pivot) @ spin @ Matrix.Translation(-pivot)
    for obj in objects:
        obj.data.transform(turning)


def stooped(point, low, high, forward, drop=0.0):
    """Where stoop() carries a point: for placing a part on a body after it stoops."""
    p = Vector(point)
    t = min(max((p.z - low) / (high - low), 0.0), 1.0)
    s = t * t * (3 - 2 * t)  # rises smoothly from 0 at `low` to 1 at `high`
    return p + V(0, -forward * s, -drop * s)


def stoop(objects, low, high, forward, drop=0.0):
    """Bends objects built upright forward, as hunched Orcs, Gollum and old figures stoop: nothing
    below height `low` moves, and above it each point is carried forward (towards -Y) and down,
    smoothly more the higher it is, by the whole of `forward` and `drop` from height `high` up.
    Unlike lean() it bends rather than tips, so parts that meet still meet: give it the whole body."""
    for obj in objects:
        for v in obj.data.vertices:
            v.co = stooped(v.co, low, high, forward, drop)


def unbound() -> None:
    """Removes every joint mark and every part's binding to a bone, so a 3★ book model built with its
    rigged 1★ script's build() finishes static, as the book models are (README.md, Star levels)."""
    for obj in list(bpy.context.scene.objects):
        if obj.get('joint'):
            bpy.data.objects.remove(obj)
        elif obj.type == 'MESH':
            obj.vertex_groups.clear()


# Export ----------------------------------------------------------------------------------------


def finish(name: str, budget: int = UNIT_BUDGET, rig=None) -> bpy.types.Object:
    """Joins every mesh into one object called `name`, checks it and exports it as a .glb.

    Applies modifiers and transforms and shades every face flat. Fails over the triangle `budget`,
    without a `team` material, with an image texture or with a material more metallic than
    MAX_METALLIC; warns when the model doesn't stand on the origin, reaches outside its hex or has no
    `trim` material for the client to colour by star level.
    Prints a summary line starting with MODEL.

    With a `rig` (rig.Rig), it also reads the rig's joints, builds the armature and binds the mesh
    to it, builds and checks the clips, and exports the skin and the clips with the mesh; see
    rig.py. Without one, nothing may be bound to a bone.
    """
    out = output_path(name)
    scene = bpy.context.scene
    layer = bpy.context.view_layer
    if rig is not None:
        rig.read_joints()  # and removes their markers, which aren't part of the model
    elif any(o.get('joint') for o in scene.objects):
        raise RuntimeError(f'{name} places joints but has no rig')
    kinds = {'MESH', 'CURVE', 'SURFACE', 'META', 'FONT'}
    parts = [o for o in scene.objects if o.type in kinds]
    if not parts:
        raise RuntimeError('nothing to export')
    if rig is None and any(o.type == 'MESH' and o.vertex_groups for o in parts):
        raise RuntimeError(f'{name} binds parts to bones but has no rig')
    if rig is not None:
        rig.check_parts(parts)
    for o in scene.objects:
        o.select_set(o in parts)
    layer.objects.active = parts[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.make_single_user(type='SELECTED_OBJECTS', object=True, obdata=True)
    bpy.ops.object.convert(target='MESH')  # applies modifiers
    bpy.ops.object.join()
    model = layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in scene.objects if o is not model]:
        bpy.data.objects.remove(o)
    model.name = name
    model.data.name = name
    model.data.polygons.foreach_set('use_smooth', [False] * len(model.data.polygons))
    bpy.ops.object.material_slot_remove_unused()

    materials = [m for m in model.data.materials if m is not None]
    names = [m.name for m in materials]
    if 'team' not in names:
        raise RuntimeError(f'{name} has no material named "team"')
    for m in materials:
        if m.use_nodes and any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes):
            raise RuntimeError(f'{name}: material "{m.name}" uses an image texture')
        bsdf = m.node_tree.nodes.get('Principled BSDF') if m.use_nodes else None
        if bsdf is not None and bsdf.inputs['Metallic'].default_value > MAX_METALLIC + 1e-6:
            raise RuntimeError(f'{name}: material "{m.name}" is more metallic than {MAX_METALLIC}')

    model.data.calc_loop_triangles()
    triangles = len(model.data.loop_triangles)
    xs, ys, zs = zip(*(v.co for v in model.data.vertices))
    height = max(zs)
    radius = max((x * x + y * y) ** 0.5 for x, y in zip(xs, ys))
    print(
        f'MODEL {name}: {triangles} triangles (budget {budget}), height {height:.2f}, '
        f'radius {radius:.2f}, base {min(zs):.3f}, materials {", ".join(names)}'
    )
    if abs(min(zs)) > 0.01:
        print(f'WARNING {name}: the lowest point is at {min(zs):.3f}, not on the ground at 0')
    if 'trim' not in names:
        print(f'WARNING {name}: no material named "trim", so its fittings won\'t show its star level')
    if radius > HEX_RADIUS:
        print(f'WARNING {name}: reaches {radius:.2f} from the centre, outside its hex ({HEX_RADIUS})')
    if triangles > budget:
        raise RuntimeError(f'{name} has {triangles} triangles, over the budget of {budget}')

    if rig is not None:
        rig.build(model, height)
        rig.export(model, out)
        print(f'EXPORTED {out}')
        return model

    for o in scene.objects:
        o.select_set(o is model)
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
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    print(f'EXPORTED {out}')
    return model

import math
import os
import sys

import bpy
import numpy as np
from mathutils import Vector

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from livery import livery

args = sys.argv[sys.argv.index('--') + 1 :]
quick = '--quick' in args
fit = '--fit' in args
culled = '--culled' in args
clips = next((a for a in args if a.split('=')[0] == '--clips'), None)


def option(name):
    return next((a.split('=', 1)[1] for a in args if a.startswith(f'--{name}=')), None)


picked = option('frames')
model_path, out_dir = [a for a in args if not a.startswith('--')][:2]
os.makedirs(out_dir, exist_ok=True)

LIVERY = int(option('livery').lstrip('#'), 16) if option('livery') else livery(model_path)
TILE = 0x31465F
GROUND = 0x12161C
BACKDROP = 0x2A3039
SIZE = int(option('size') or (224 if clips else 384 if quick else 512))
FPS = 30


def linear(colour):
    def channel(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (channel(colour >> 16 & 255), channel(colour >> 8 & 255), channel(colour & 255), 1.0)


def flat_material(name, colour, roughness=0.9):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(colour)
    bsdf.inputs['Roughness'].default_value = roughness
    return mat


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS
scene.render.fps_base = 1.0
scene.render.engine = 'CYCLES'
scene.cycles.device = 'CPU'
scene.cycles.samples = 12 if clips else 16 if quick else 32
scene.cycles.use_adaptive_sampling = True
scene.cycles.use_denoising = True
scene.cycles.denoiser = 'OPENIMAGEDENOISE'
scene.cycles.max_bounces = 4
scene.view_settings.view_transform = 'Standard'
scene.view_settings.look = 'None'
scene.render.resolution_x = scene.render.resolution_y = SIZE
scene.render.image_settings.file_format = 'PNG'
scene.render.image_settings.color_mode = 'RGB'

world = bpy.data.worlds.new('backdrop')
scene.world = world
world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Color'].default_value = linear(BACKDROP)
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.6

bpy.ops.import_scene.gltf(filepath=model_path)
armature = next((o for o in scene.objects if o.type == 'ARMATURE'), None)
if armature is not None:
    for shape in {b.custom_shape for b in armature.pose.bones if b.custom_shape is not None}:
        bpy.data.objects.remove(shape)
    data = armature.animation_data
    if data is not None:
        for track in data.nla_tracks:
            track.mute = True
        data.action = None
    for b in armature.pose.bones:
        b.matrix_basis.identity()
if clips and armature is None:
    raise RuntimeError('--clips needs a rigged model')
meshes = [o for o in scene.objects if o.type == 'MESH']
pivot = bpy.data.objects.new('pivot', None)
scene.collection.objects.link(pivot)
for o in scene.objects:
    if o.parent is None and o is not pivot:
        o.parent = pivot
team = next((m for m in bpy.data.materials if m.name == 'team'), None)
if team is None:
    raise RuntimeError('the model has no "team" material')


def single_sided(mat):
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    out = next(n for n in nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
    surface = out.inputs['Surface'].links[0].from_socket
    geometry = nodes.new('ShaderNodeNewGeometry')
    path = nodes.new('ShaderNodeLightPath')
    front = nodes.new('ShaderNodeMath')
    front.operation = 'SUBTRACT'
    front.inputs[0].default_value = 1.0
    links.new(geometry.outputs['Backfacing'], front.inputs[1])
    seen = nodes.new('ShaderNodeMath')
    seen.operation = 'MULTIPLY'
    links.new(path.outputs['Is Camera Ray'], seen.inputs[0])
    links.new(front.outputs['Value'], seen.inputs[1])
    hidden = nodes.new('ShaderNodeMath')
    hidden.operation = 'SUBTRACT'
    hidden.inputs[0].default_value = 1.0
    links.new(seen.outputs['Value'], hidden.inputs[1])
    mix = nodes.new('ShaderNodeMixShader')
    links.new(hidden.outputs['Value'], mix.inputs['Fac'])
    links.new(surface, mix.inputs[1])
    links.new(nodes.new('ShaderNodeBsdfTransparent').outputs['BSDF'], mix.inputs[2])
    links.new(mix.outputs['Shader'], out.inputs['Surface'])


for mat in bpy.data.materials:
    if (mat.use_backface_culling or culled) and mat.use_nodes:
        single_sided(mat)

bpy.ops.mesh.primitive_cylinder_add(vertices=6, radius=0.94, depth=0.12, location=(0, 0, -0.06), rotation=(0, 0, math.pi / 2))
bpy.context.active_object.data.materials.append(flat_material('tile', TILE))
bpy.ops.mesh.primitive_plane_add(size=40, location=(0, 0, -0.12))
bpy.context.active_object.data.materials.append(flat_material('ground', GROUND, 1.0))


def sun(name, direction, strength, shadow=True):
    data = bpy.data.lights.new(name, 'SUN')
    data.energy = strength
    data.angle = math.radians(8)
    data.use_shadow = shadow
    light = bpy.data.objects.new(name, data)
    light.rotation_euler = Vector(direction).normalized().to_track_quat('Z', 'Y').to_euler()
    scene.collection.objects.link(light)


sun('key', (5, -8, 12), 2.6)
sun('rim', (-3, 8, 6), 1.6)
sun('fill', (-6, -4, 2), 0.5, shadow=False)

camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
camera.data.lens = 70
scene.collection.objects.link(camera)
scene.camera = camera

BOX_TOP = 1.5
low = Vector((math.inf,) * 3 if fit else (-0.94, -0.94, 0))
high = Vector((-math.inf,) * 3 if fit else (0.94, 0.94, BOX_TOP))
for o in meshes:
    for corner in o.bound_box:
        p = o.matrix_world @ Vector(corner)
        low = Vector(map(min, low, p))
        high = Vector(map(max, high, p))
tall = not fit and high.z > BOX_TOP
target = Vector((0, 0, (low.z + high.z) / 2 - 0.05))
reach = max(high.z - low.z, high.x - low.x, high.y - low.y) / 2 + 0.12
if clips and not tall:
    target.z -= 0.15
    reach *= 0.8
elif clips:
    target.z += 0.13 * (high.z - low.z)
    reach *= 1.22
distance = reach / math.tan(camera.data.angle / 2)


def shoot(name, turn, elevation):
    pivot.rotation_euler = (0, 0, math.radians(turn))
    team.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = linear(LIVERY)
    up = math.radians(elevation)
    camera.location = target + distance * Vector((0, -math.cos(up), math.sin(up)))
    camera.rotation_euler = (target - camera.location).to_track_quat('-Z', 'Y').to_euler()
    path = os.path.join(out_dir, f'{name}.png')
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return path


def pixels(path):
    image = bpy.data.images.load(path)
    array = np.array(image.pixels[:], dtype=np.float32).reshape(SIZE, SIZE, 4)
    bpy.data.images.remove(image)
    return array


def save_sheet(paths, columns, name):
    rows = -(-len(paths) // columns)
    sheet = np.ones((rows * SIZE, columns * SIZE, 4), dtype=np.float32)
    for i, path in enumerate(paths):
        if path is None:
            continue
        row, col = divmod(i, columns)
        sheet[(rows - 1 - row) * SIZE : (rows - row) * SIZE, col * SIZE : (col + 1) * SIZE] = pixels(path)
    image = bpy.data.images.new(name, columns * SIZE, rows * SIZE)
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw = os.path.join(out_dir, f'{name}.png')
    image.file_format = 'PNG'
    image.save()
    print(f'SHEET {image.filepath_raw}')


VIEWS = [
    ('hero', -35, 12),
    ('hero-right', 35, 12),
    ('game-back', 180, 45),
    ('game-front', 0, 45),
    ('front', 0, 5),
    ('left', -90, 5),
    ('back', 180, 5),
    ('right', 90, 5),
]
CLIP_VIEWS = [('front', 0, 45), ('right', 90, 45), ('back', 180, 45)]
DETAIL = (4, 1)


def clip_frames(name, last):
    if last <= 12:
        return list(range(last + 1))
    step = -(-last // 11)
    frames = set(range(0, last + 1, step)) | {last}
    marks = {'attack': [armature.get('strike', 3)], 'cast': list(armature.get('hits', [4]))}.get(name, [])
    for i, mark in enumerate(marks):
        frames |= set(range(max(0, mark - (DETAIL[0] if i == 0 else 0)), min(last, mark + DETAIL[1]) + 1))
    return sorted(frames)


def stamp(text):
    render = scene.render
    render.use_stamp = bool(text)
    for field in ('date', 'time', 'render_time', 'frame', 'frame_range', 'memory', 'hostname', 'camera',
                  'lens', 'scene', 'marker', 'filename', 'sequencer_strip'):
        setattr(render, f'use_stamp_{field}', False)
    render.use_stamp_note = bool(text)
    render.stamp_note_text = text
    render.stamp_font_size = 15


if clips:
    names = clips.split('=')[1].split(',') if '=' in clips else sorted(a.name for a in bpy.data.actions)
    data = armature.animation_data
    for name in names:
        action = bpy.data.actions[name]
        for posed in armature.pose.bones:
            posed.matrix_basis.identity()
        data.action = action
        data.action_slot = action.slots[0]
        last = round(action.frame_range[1])
        frames = [int(f) for f in picked.split(',') if int(f) <= last] if picked else clip_frames(name, last)
        paths = []
        for view, turn, elevation in CLIP_VIEWS:
            for f in frames:
                scene.frame_set(f)
                stamp(f'{name} {f}  {f / FPS:.2f} s')
                paths.append(shoot(f'{name}-{view}-{f:02d}', turn, elevation))
        save_sheet(paths, len(frames), name)
    stamp('')
else:
    paths = [shoot(*view) for view in (VIEWS[:1] if quick else VIEWS)]
    if not quick:
        save_sheet(paths, 4, 'sheet')

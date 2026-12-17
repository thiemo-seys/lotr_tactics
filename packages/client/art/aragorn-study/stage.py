import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from blend import linear, reset

LIVERY = 0x6A5536
BACKDROP = 0x1B1F26
FLOOR = 0x1E2125

VIEWS = {
    'front': (0, 8, 1.0),
    'hero': (-32, 10, 1.0),
    'hero-left': (32, 10, 1.0),
    'side': (-90, 6, 1.0),
    'back': (180, 10, 1.0),
}


def option(args, name, default=None):
    return next((a.split('=', 1)[1] for a in args if a.startswith(f'--{name}=')), default)


def world(scene, strength=0.25):
    sky = bpy.data.worlds.new('studio')
    scene.world = sky
    sky.use_nodes = True
    tree = sky.node_tree
    background = tree.nodes['Background']
    gradient = tree.nodes.new('ShaderNodeTexGradient')
    mapping = tree.nodes.new('ShaderNodeMapping')
    coords = tree.nodes.new('ShaderNodeTexCoord')
    ramp = tree.nodes.new('ShaderNodeValToRGB')
    mapping.inputs['Rotation'].default_value = (0, math.radians(-90), 0)
    ramp.color_ramp.elements[0].color = linear(0x0E1014)
    ramp.color_ramp.elements[1].color = linear(0x5A6472)
    tree.links.new(coords.outputs['Generated'], mapping.inputs['Vector'])
    tree.links.new(mapping.outputs['Vector'], gradient.inputs['Vector'])
    tree.links.new(gradient.outputs['Fac'], ramp.inputs['Fac'])
    tree.links.new(ramp.outputs['Color'], background.inputs['Color'])
    background.inputs['Strength'].default_value = strength


def area(name, location, target, energy, colour, size):
    light = bpy.data.lights.new(name, 'AREA')
    light.energy = energy
    light.color = linear(colour)[:3]
    light.size = size
    obj = bpy.data.objects.new(name, light)
    bpy.context.scene.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = (Vector(target) - Vector(location)).to_track_quat('-Z', 'Y').to_euler()
    return obj


def floor(radius=30.0):
    bpy.ops.mesh.primitive_circle_add(vertices=96, radius=radius, fill_type='NGON', location=(0, 0, 0))
    disc = bpy.context.active_object
    disc.name = 'floor'
    mat = bpy.data.materials.new('floor')
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = linear(FLOOR)
    bsdf.inputs['Roughness'].default_value = 0.85
    disc.data.materials.append(mat)
    return disc


def lights(height):
    h = height
    area('key', (-1.6 * h, -2.0 * h, 2.1 * h), (0, 0, 0.55 * h), 150 * h * h, 0xFFE8D0, 1.2 * h)
    area('fill', (2.0 * h, -1.4 * h, 1.0 * h), (0, 0, 0.5 * h), 40 * h * h, 0xCFDDF0, 1.6 * h)
    area('rim', (1.2 * h, 2.0 * h, 1.8 * h), (0, 0, 0.7 * h), 210 * h * h, 0xE6EEFF, 0.8 * h)
    area('rim-left', (-1.4 * h, 1.8 * h, 1.4 * h), (0, 0, 0.6 * h), 90 * h * h, 0xFFF1DF, 0.8 * h)


def tint(mat, colour):
    if not mat.use_nodes:
        mat.diffuse_color = linear(colour)
        return
    tree = mat.node_tree
    bsdf = next((n for n in tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return
    socket = bsdf.inputs['Base Color']
    if socket.is_linked:
        mix = tree.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        tree.links.new(socket.links[0].from_socket, mix.inputs['A'])
        mix.inputs['B'].default_value = linear(colour)
        tree.links.new(mix.outputs['Result'], socket)
    else:
        socket.default_value = linear(colour)


def skin(mat):
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is not None:
        bsdf.inputs['Subsurface Weight'].default_value = 0.25
        bsdf.inputs['Subsurface Radius'].default_value = (1.0, 0.35, 0.2)
        bsdf.inputs['Subsurface Scale'].default_value = 0.004


def dress(livery):
    for mat in bpy.data.materials:
        if mat.name.split('.')[0] == 'team':
            tint(mat, livery)
        if mat.name.split('.')[0] == 'skin' and mat.use_nodes:
            skin(mat)


def bounds(objs):
    points = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in points), min(p.y for p in points), min(p.z for p in points)))
    hi = Vector((max(p.x for p in points), max(p.y for p in points), max(p.z for p in points)))
    return lo, hi, points


def head_point(objs):
    for o in bpy.context.scene.objects:
        if o.type == 'ARMATURE' and 'head' in o.data.bones:
            bone = o.data.bones['head']
            return o.matrix_world @ bone.head_local.lerp(bone.tail_local, 0.6)
    heads = [o for o in objs if o.name.split('.')[0] in ('head', 'aragorn-head')]
    if heads:
        hlo, hhi, _ = bounds(heads)
        return (hlo + hhi) / 2
    return crown(objs)


def crown(objs, radius=0.1, drop=0.12):
    points = [o.matrix_world @ v.co for o in objs if o.type == 'MESH' for v in o.data.vertices]
    xs, ys = sorted(p.x for p in points), sorted(p.y for p in points)
    axis = Vector((xs[len(xs) // 2], ys[len(ys) // 2], 0.0))
    top = max(p.z for p in points if (p - axis).xy.length < radius)
    return Vector((axis.x, axis.y, top - drop))


def aim(camera, azimuth, elevation, target, points, margin=1.08):
    a, e = math.radians(azimuth), math.radians(elevation)
    forward = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), -math.sin(e)))
    right = forward.cross(Vector((0, 0, 1))).normalized()
    up = right.cross(forward)
    data = camera.data
    scene = bpy.context.scene
    aspect = scene.render.resolution_x / scene.render.resolution_y
    half = math.atan(data.sensor_width / 2 / data.lens)
    tx, ty = (math.tan(half), math.tan(half) / aspect) if aspect >= 1 else (math.tan(half) * aspect, math.tan(half))
    distance = 0.0
    for p in points:
        r = p - target
        depth = r.dot(forward)
        distance = max(distance, abs(r.dot(right)) * margin / tx - depth, abs(r.dot(up)) * margin / ty - depth)
    camera.location = target - forward * distance
    camera.rotation_euler = forward.to_track_quat('-Z', 'Y').to_euler()


def setup(samples, width, height, kind='png'):
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.cycles.max_bounces = 8
    scene.cycles.transparent_max_bounces = 48
    scene.cycles.sample_clamp_indirect = 8
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.image_settings.file_format = kind.upper()
    scene.render.image_settings.color_mode = 'RGB'
    scene.render.image_settings.quality = 88
    scene.render.film_transparent = False


def shoot(out, views, objs, size, samples, closeup, kind='png'):
    scene = bpy.context.scene
    lo, hi, points = bounds(objs)
    height = hi.z - lo.z
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.lens = 70
    floor()
    lights(max(hi.z, 1.5))
    world(scene)
    os.makedirs(out, exist_ok=True)
    written = []
    for name in views:
        azimuth, elevation, _ = VIEWS[name]
        setup(samples, *size, kind)
        centre = (lo + hi) / 2
        aim(camera, azimuth, elevation, Vector((centre.x, centre.y, centre.z)), points)
        scene.render.filepath = os.path.join(out, f'{name}.{kind}')
        bpy.ops.render.render(write_still=True)
        written.append(scene.render.filepath)
    if closeup:
        setup(samples, size[0], size[0], kind)
        camera.data.lens = 85
        head = head_point(objs)
        span = 0.33 * min(height, 1.6)
        box = [head + Vector((x, y, z)) for x in (-span, span) for y in (-span / 2, span / 2)
               for z in (-span * 1.15, span * 0.85)]
        aim(camera, -22, 4, head + Vector((0, 0, -span * 0.15)), box, margin=1.0)
        scene.render.filepath = os.path.join(out, f'closeup.{kind}')
        bpy.ops.render.render(write_still=True)
        written.append(scene.render.filepath)
    return written


def load(path):
    bpy.ops.import_scene.gltf(filepath=path)
    for o in bpy.context.scene.objects:
        if o.type == 'ARMATURE':
            for shape in {b.custom_shape for b in o.pose.bones if b.custom_shape is not None}:
                bpy.data.objects.remove(shape)
            if o.animation_data is not None:
                o.animation_data.action = None
            for b in o.pose.bones:
                b.location = (0, 0, 0)
                b.rotation_quaternion = (1, 0, 0, 0)
                b.scale = (1, 1, 1)
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


def main():
    args = sys.argv[sys.argv.index('--') + 1:]
    model, out = [a for a in args if not a.startswith('--')][:2]
    views = option(args, 'views', 'front,hero,side,back').split(',')
    views = [v for v in views if v]
    size = tuple(int(x) for x in option(args, 'size', '900x1200').split('x'))
    samples = int(option(args, 'samples', '96'))
    reset()
    objs = load(model)
    dress(int(option(args, 'livery', f'{LIVERY:06x}').lstrip('#'), 16))
    kind = option(args, 'format', 'png')
    for path in shoot(out, views, objs, size, samples, '--closeup' in args, kind):
        print('RENDER', path)


if __name__ == '__main__':
    main()

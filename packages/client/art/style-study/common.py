import sys

import bpy

TEAM_BLUE = 0x4A90D9
TEAM_RED = 0xD9534F

PAWN_HEIGHT = 1.35
HEX_RADIUS = 0.94


def output_path() -> str:
    argv = sys.argv
    if '--' not in argv or len(argv) <= argv.index('--') + 1:
        raise RuntimeError('usage: blender ... --python <style>.py -- <out.glb>')
    return argv[argv.index('--') + 1]


def reset() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    bpy.context.scene.unit_settings.scale_length = 1.0


def linear(colour: int) -> tuple[float, float, float, float]:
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
    backface_culling: bool = False,
) -> bpy.types.Material:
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
    mat.use_backface_culling = backface_culling
    return mat


def team_material() -> bpy.types.Material:
    return material('team', TEAM_BLUE)


def primitive(kind: str, mat: bpy.types.Material, scale=(1, 1, 1), **kwargs) -> bpy.types.Object:
    getattr(bpy.ops.mesh, f'primitive_{kind}_add')(**kwargs)
    obj = bpy.context.active_object
    obj.scale = scale
    obj.data.materials.append(mat)
    return obj


def mesh(name: str, verts, faces, mat: bpy.types.Material) -> bpy.types.Object:
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    data.validate()
    data.materials.append(mat)
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def finish(name: str, budget: int = 800, flat: bool = True) -> bpy.types.Object:
    out = output_path()
    scene = bpy.context.scene
    layer = bpy.context.view_layer
    kinds = {'MESH', 'CURVE', 'SURFACE', 'META', 'FONT'}
    parts = [o for o in scene.objects if o.type in kinds]
    if not parts:
        raise RuntimeError('nothing to export')
    for o in scene.objects:
        o.select_set(o in parts)
    layer.objects.active = parts[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.make_single_user(type='SELECTED_OBJECTS', object=True, obdata=True)
    bpy.ops.object.convert(target='MESH')
    bpy.ops.object.join()
    model = layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in scene.objects if o is not model]:
        bpy.data.objects.remove(o)
    model.name = name
    model.data.name = name
    if flat:
        model.data.polygons.foreach_set('use_smooth', [False] * len(model.data.polygons))
    bpy.ops.object.material_slot_remove_unused()

    materials = [m for m in model.data.materials if m is not None]
    names = [m.name for m in materials]
    if 'team' not in names:
        raise RuntimeError(f'{name} has no material named "team"')
    for m in materials:
        if m.use_nodes and any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes):
            raise RuntimeError(f'{name}: material "{m.name}" uses an image texture')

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
    if radius > HEX_RADIUS:
        print(f'WARNING {name}: reaches {radius:.2f} from the centre, outside its hex ({HEX_RADIUS})')
    if triangles > budget:
        raise RuntimeError(f'{name} has {triangles} triangles, over the budget of {budget}')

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

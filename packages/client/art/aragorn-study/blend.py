import os
import sys

import bmesh
import bpy
import numpy as np

LIB = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'lib')


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.unit_settings.system = 'METRIC'
    return scene


def linear(colour):
    def channel(c):
        c /= 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (channel(colour >> 16 & 255), channel(colour >> 8 & 255), channel(colour & 255), 1.0)


def uvs(obj, coords, name='uv'):
    coords = np.asarray(coords, np.float32)
    layer = obj.data.uv_layers.new(name=name)
    index = np.empty(len(obj.data.loops), np.int32)
    obj.data.loops.foreach_get('vertex_index', index)
    layer.data.foreach_set('uv', coords[index].ravel())
    return layer


def mesh(name, verts, faces, materials=(), face_mats=None, smooth=True):
    verts = np.asarray(verts, np.float32)
    if not isinstance(faces, np.ndarray) and len({len(f) for f in faces}) == 1:
        faces = np.asarray(faces)
    data = bpy.data.meshes.new(name)
    data.vertices.add(len(verts))
    data.vertices.foreach_set('co', verts.ravel())
    if isinstance(faces, np.ndarray):
        sizes = np.full(len(faces), faces.shape[1], np.int32)
        flat = faces.ravel()
    else:
        sizes = np.array([len(f) for f in faces], np.int32)
        flat = np.concatenate([np.asarray(f) for f in faces])
    data.loops.add(len(flat))
    data.loops.foreach_set('vertex_index', flat.astype(np.int32))
    data.polygons.add(len(sizes))
    data.polygons.foreach_set('loop_start', np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
    data.polygons.foreach_set('loop_total', sizes)
    data.update(calc_edges=True)
    data.validate()
    for m in materials:
        data.materials.append(m)
    if face_mats is not None:
        data.polygons.foreach_set('material_index', np.asarray(face_mats, np.int32))
    data.polygons.foreach_set('use_smooth', np.full(len(sizes), smooth, bool))
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    return obj


def triangles(obj):
    obj.data.calc_loop_triangles()
    return len(obj.data.loop_triangles)


def only(objs):
    objs = objs if isinstance(objs, (list, tuple)) else [objs]
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    return objs


def apply(obj, kind, **settings):
    modifier = obj.modifiers.new(kind.lower(), kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    only(obj)
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    return obj


def decimate(obj, target):
    now = triangles(obj)
    if now > target:
        apply(obj, 'DECIMATE', decimate_type='COLLAPSE', ratio=target / now, use_collapse_triangulate=True)
    return obj


def copy(obj, name):
    twin = obj.copy()
    twin.data = obj.data.copy()
    twin.name = name
    bpy.context.scene.collection.objects.link(twin)
    return twin


def join(objs, name):
    only(objs)
    bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = name
    obj.data.name = name
    return obj


def atlas_library():
    if LIB not in sys.path:
        sys.path.insert(0, LIB)
    import xatlas

    return xatlas


def triangulate(obj):
    shape = bmesh.new()
    shape.from_mesh(obj.data)
    bmesh.ops.triangulate(shape, faces=shape.faces[:])
    shape.to_mesh(obj.data)
    shape.free()
    obj.data.calc_loop_triangles()


def fresh_uvs(obj):
    for name in [layer.name for layer in obj.data.uv_layers]:
        obj.data.uv_layers.remove(obj.data.uv_layers[name])
    return obj.data.uv_layers.new(name='uv')


def arrays(obj):
    triangulate(obj)
    data = obj.data
    co = np.empty(len(data.vertices) * 3, np.float32)
    data.vertices.foreach_get('co', co)
    world = np.array(obj.matrix_world, np.float32)
    co = np.ascontiguousarray(co.reshape(-1, 3) @ world[:3, :3].T + world[:3, 3])
    faces = np.empty(len(data.loop_triangles) * 3, np.uint32)
    data.loop_triangles.foreach_get('vertices', faces)
    loops = np.empty(len(data.loop_triangles) * 3, np.int64)
    data.loop_triangles.foreach_get('loops', loops)
    return co, faces.reshape(-1, 3), loops


def chart(xatlas, parts, padding, longest):
    atlas = xatlas.Atlas()
    for co, faces, _ in parts:
        atlas.add_mesh(co, faces)
    pack = xatlas.PackOptions()
    pack.max_chart_size = longest
    pack.padding = padding
    pack.bilinear = True
    pack.rotate_charts = True
    atlas.generate(xatlas.ChartOptions(), pack)
    if atlas.atlas_count != 1:
        raise RuntimeError(f'xatlas made {atlas.atlas_count} atlases')
    return atlas


def unwrap(objs, padding=2):
    xatlas = atlas_library()
    parts = [arrays(obj) for obj in objs]
    atlas = chart(xatlas, parts, padding, 0)
    for _ in range(3):
        if max(atlas.width, atlas.height) <= 1.15 * min(atlas.width, atlas.height):
            break
        atlas = chart(xatlas, parts, padding, int(np.sqrt(atlas.width * atlas.height) * 0.9))
    scale = np.array([atlas.width, atlas.height], np.float32) / max(atlas.width, atlas.height)
    for index, (obj, (_, _, loops)) in enumerate(zip(objs, parts)):
        _, faces, coords = atlas[index]
        uv = np.zeros((len(obj.data.loops), 2), np.float32)
        uv[loops] = coords[faces.ravel()] * scale
        fresh_uvs(obj).data.foreach_set('uv', uv.ravel())
    return atlas.chart_count, round(float(atlas.utilization), 3), (atlas.width, atlas.height)


def image(name, size, data=False, alpha=False):
    w, h = size if isinstance(size, tuple) else (size, size)
    img = bpy.data.images.new(name, w, h, alpha=alpha, float_buffer=False)
    if data:
        img.colorspace_settings.name = 'Non-Color'
    return img


def pixels(img, array):
    array = np.asarray(array, np.float32)
    if array.ndim == 2:
        array = np.stack([array, array, array, np.ones_like(array)], axis=-1)
    elif array.shape[-1] == 3:
        array = np.concatenate([array, np.ones(array.shape[:-1] + (1,), np.float32)], axis=-1)
    img.pixels.foreach_set(array.ravel())
    img.update()
    return img


def save(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    return path


def nodes(mat):
    mat.use_nodes = True
    return mat.node_tree.nodes, mat.node_tree.links


def target(obj, img):
    for slot in obj.material_slots:
        tree = slot.material.node_tree
        node = tree.nodes.get('bake') or tree.nodes.new('ShaderNodeTexImage')
        node.name = 'bake'
        node.image = img
        tree.nodes.active = node


def bake(low, highs, kind, img, samples=1, extrusion=0.02, distance=0.05, margin=8, **kwargs):
    scene = bpy.context.scene
    scene.cycles.samples = samples
    scene.render.bake.margin = margin
    target(low, img)
    sources = [h for h in highs if h is not low]
    only([low] + sources)
    bpy.context.view_layer.objects.active = low
    bpy.ops.object.bake(type=kind, use_selected_to_active=bool(sources), cage_extrusion=extrusion,
                        max_ray_distance=distance, margin=margin, use_clear=True, **kwargs)
    return img


def export(objs, path, image_format='WEBP', quality=88, tangents=False):
    only(objs)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=tangents,
        export_materials='EXPORT',
        export_image_format=image_format,
        export_image_quality=quality,
        export_vertex_color='NONE',
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    return os.path.getsize(path)

"""What the Mordor study's designs share (README.md): `finish_hd()`, which ends a design's script as
`arena.finish_arena()` ends an arena's, but for a high-poly arena.

It differs from `finish_arena()` in three ways:

- the triangle budget is the design's own, given by its tier (README.md, The tiers);
- faces in the materials named in `smooth` are smooth-shaded, with edges sharper than `sharp_angle`
  degrees kept hard, and the arena is exported with normals, so the study's viewer render
  (render.mjs) draws it with those normals instead of shading every face flat; a design with no
  smooth materials is exported without normals and drawn flat, as today's arenas are;
- it writes to `out/<name>.glb` here (left out of git) unless a path is given after `--`.

The occlusion bake is the same as the arenas', and so are the checks on materials.
"""

import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..')]
from arena import bake_occlusion  # noqa: E402
from kit import MAX_METALLIC  # noqa: E402

OUT = os.path.join(HERE, 'out')


def output_path(name: str) -> str:
    argv = sys.argv
    if '--' in argv and len(argv) > argv.index('--') + 1:
        return argv[argv.index('--') + 1]
    os.makedirs(OUT, exist_ok=True)
    return os.path.join(OUT, f'{name}.glb')


def finish_hd(name: str, budget: int, smooth=(), sharp_angle=38.0, ao_distance=1.6, ao_floor=0.32, samples=32):
    """Joins every mesh into one object, smooth-shades the faces of the `smooth` materials, checks
    it against `budget`, bakes occlusion and exports it. Prints a line starting with MODEL."""
    out = output_path(name)
    scene = bpy.context.scene
    layer = bpy.context.view_layer
    parts = [o for o in scene.objects if o.type == 'MESH']
    if not parts:
        raise RuntimeError('nothing to export')
    for o in scene.objects:
        o.select_set(o in parts)
    layer.objects.active = parts[0]
    bpy.ops.object.join()
    arena = layer.objects.active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    arena.name = name
    arena.data.name = name
    bpy.ops.object.material_slot_remove_unused()
    mesh = arena.data

    materials = [m for m in mesh.materials if m is not None]
    for m in materials:
        if m.use_nodes and any(n.type == 'TEX_IMAGE' for n in m.node_tree.nodes):
            raise RuntimeError(f'{name}: material "{m.name}" uses an image texture')
        bsdf = m.node_tree.nodes.get('Principled BSDF') if m.use_nodes else None
        if bsdf is not None and bsdf.inputs['Metallic'].default_value > MAX_METALLIC + 1e-6:
            raise RuntimeError(f'{name}: material "{m.name}" is more metallic than {MAX_METALLIC}')

    smooth = set(smooth)
    unknown = smooth - {m.name for m in materials}
    if unknown:
        print(f'WARNING {name}: smooth materials not in the arena: {", ".join(sorted(unknown))}')
    smooth_slots = [i for i, m in enumerate(mesh.materials) if m is not None and m.name in smooth]
    flags = [p.material_index in smooth_slots for p in mesh.polygons]
    mesh.polygons.foreach_set('use_smooth', flags)
    normals = any(flags)
    if normals:
        # Hard edges where the surface turns sharply, so a smooth rock still has its ridges.
        mesh.set_sharp_from_angle(angle=math.radians(sharp_angle))

    mesh.calc_loop_triangles()
    triangles = len(mesh.loop_triangles)
    xs, ys, zs = zip(*(v.co for v in mesh.vertices))
    print(
        f'MODEL {name}: {triangles} triangles (budget {budget}), {len(mesh.vertices)} vertices, '
        f'x {min(xs):.1f} to {max(xs):.1f}, y {min(ys):.1f} to {max(ys):.1f}, height {max(zs):.2f}, '
        f'smooth {sum(flags)} of {len(flags)} faces, materials {", ".join(m.name for m in materials)}'
    )
    if triangles > budget:
        raise RuntimeError(f'{name} has {triangles} triangles, over the budget of {budget}')

    bake_occlusion(arena, ao_distance, ao_floor, samples)

    for o in scene.objects:
        o.select_set(o is arena)
    bpy.ops.export_scene.gltf(
        filepath=out,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_texcoords=False,
        export_normals=normals,
        export_materials='EXPORT',
        export_vertex_color='ACTIVE',
        export_animations=False,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    print(f'EXPORTED {out} ({os.path.getsize(out) / 1e6:.1f} MB)')
    return arena

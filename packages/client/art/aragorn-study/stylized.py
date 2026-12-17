import os

import blend
import bpy
import face
import hair
import numpy as np
import paint
from mathutils import Matrix, Vector
from sculpt import Cone, Cut, Ellipsoid, Keep, Noise, Offset, Slab, Union, Warp, vec

NOISE = Noise(41)


def locks(paths, rng):
    pieces = []
    for path in paths:
        r0 = rng.uniform(0.012, 0.017)
        radii = r0 * (1 - 0.78 * np.linspace(0, 1, len(path)) ** 1.25)
        pieces += [Cone(a, b, ra, rb) for a, b, ra, rb in zip(path, path[1:], radii, radii[1:])]
    cap = Keep(Offset(face.cranium(), 0.012), [Slab(vec(0, -0.08, 0.062), (0, -0.45, -1), 0.4),
                                               Slab(vec(0, 0, -0.085), (0, 0, -1), 0.4)], k=0.01)
    return Warp(Union(pieces + [cap], k=0.007), lambda p: 0.0015 * NOISE.fbm(p * 60, 2), 0.003)


def beard():
    head = face.head()
    region = Union([Ellipsoid((0, -0.05, -0.088), (0.068, 0.066, 0.05)),
                    Ellipsoid((0, -0.088, -0.052), (0.03, 0.02, 0.011))], k=0.012)
    mass = Keep(Offset(head, 0.0075), [region], k=0.008)
    mouth = Ellipsoid((0, -0.1, -0.0668), (0.022, 0.03, 0.0062))
    mass = Cut(mass, [mouth], k=0.003)
    return Warp(mass, lambda p: 0.0018 * NOISE.fbm(p * vec(90, 90, 40).astype(np.float32), 2), 0.003)


def scaled(objs, centre, factor):
    centre = Vector(centre)
    m = Matrix.Translation(centre) @ Matrix.Scale(factor, 4) @ Matrix.Translation(-centre)
    for obj in objs:
        obj.matrix_world = m @ obj.matrix_world


def flatten(materials):
    for mat in materials:
        bsdf = mat.node_tree.nodes['Principled BSDF']
        bsdf.inputs['Metallic'].default_value = 0.0
        for link in list(bsdf.inputs['Metallic'].links):
            mat.node_tree.links.remove(link)


def sun(direction, strength, colour=(1, 1, 1)):
    data = bpy.data.lights.new('sun', 'SUN')
    data.energy = strength
    data.color = colour
    data.angle = 0.3
    obj = bpy.data.objects.new('sun', data)
    bpy.context.scene.collection.objects.link(obj)
    obj.rotation_euler = Vector(direction).to_track_quat('-Z', 'Y').to_euler()
    return obj


def world(strength):
    scene = bpy.context.scene
    if scene.world is None:
        scene.world = bpy.data.worlds.new('world')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = strength
    scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (1, 1, 1, 1)


def bake_painted(name, low, highs, size, folder, extrusion=0.008, distance=0.02, samples=24):
    materials = paint.materials_of(highs)
    holder = bpy.data.materials.new(f'{name}-bake')
    holder.use_nodes = True
    slots = [s.material for s in low.material_slots]
    indices = np.empty(len(low.data.polygons), np.int32)
    low.data.polygons.foreach_get('material_index', indices)
    low.data.materials.clear()
    for _ in range(max(1, len(slots))):
        low.data.materials.append(holder)
    paint.hide_from_rays(low)
    colour = blend.image(f'{name}-colour', size)
    saved = paint.emit(materials, 'Base Color')
    blend.bake(low, highs, 'EMIT', colour, samples=4, extrusion=extrusion, distance=distance)
    paint.restore(saved)
    ao = blend.bake(low, highs, 'AO', blend.image(f'{name}-ao', size, data=True), samples=samples,
                    extrusion=extrusion, distance=distance)
    world(0.0)
    light = sun((0.35, 0.55, -0.75), 3.0)
    lit = blend.bake(low, highs, 'DIFFUSE', blend.image(f'{name}-light', size, data=True), samples=samples,
                     extrusion=extrusion, distance=distance, pass_filter={'DIRECT'})
    bpy.data.objects.remove(light)
    paint.hide_from_rays(low, False)
    low.data.materials.clear()
    for mat in slots:
        low.data.materials.append(mat)
    low.data.polygons.foreach_set('material_index', indices)
    return finish(name, paint.read(colour)[..., :3], ao, lit, size, folder)


def finish(name, base, ao, lit, size, folder):
    occlusion = paint.read(ao)[..., 0]
    shine = np.clip(paint.read(lit)[..., 0], 0, 1)
    painted = base * ((0.42 + 0.58 * occlusion ** 1.35) * (0.8 + 0.42 * shine))[..., None]
    grey = painted.mean(axis=-1, keepdims=True)
    painted = np.clip(grey + (painted - grey) * 1.3, 0, 1)
    img = blend.image(f'{name}-painted', size)
    rgba = np.concatenate([painted, np.ones(painted.shape[:-1] + (1,))], axis=-1)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    img.update()
    return blend.save(img, os.path.join(folder, f'{name}-painted.png'))


def bake_cloth(name, low, size, folder, grey, samples=24, reach=0.25):
    low.active_material.use_nodes = True
    world(0.0)
    bpy.context.scene.world.light_settings.distance = reach
    ao = blend.bake(low, [], 'AO', blend.image(f'{name}-ao', size, data=True), samples=samples)
    light = sun((0.2, 0.15, -1.0), 3.0)
    lit = blend.bake(low, [], 'DIFFUSE', blend.image(f'{name}-light', size, data=True), samples=samples,
                     pass_filter={'DIRECT'})
    bpy.data.objects.remove(light)
    base = np.broadcast_to(np.array([(grey >> shift & 255) / 255 for shift in (16, 8, 0)]), (size, size, 3))
    return finish(name, base, ao, lit, size, folder)


def guides(head_local, m, t, body, rng_seed=8):
    return hair.guides(head_local, m, t, body=body, seed=rng_seed, count=95, lift=0.014, steps=8)

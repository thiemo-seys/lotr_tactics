import json
import math
import os
import time

import blend
import bpy
import cloak
import face
import figure
import gear
import hair
import numpy as np
import paint
from mathutils import Matrix
from sculpt import Noise, Offset, Union, centres, nearest, sculpt, vec

HERE = os.path.dirname(os.path.abspath(__file__))
TOP = 1.85
GAME_HEIGHT = 1.42
NOISE = Noise(29)
SKIN = np.array([0.42, 0.222, 0.152])
LIPS = np.array([0.32, 0.13, 0.1])
RED = np.array([0.5, 0.17, 0.12])
STUBBLE = np.array([0.075, 0.05, 0.036])
SCALP = np.array([0.018, 0.012, 0.008])
IRIS = np.array([0.075, 0.088, 0.078])
SCLERA = np.array([0.4, 0.36, 0.32])
VEINS = np.array([0.5, 0.3, 0.27])
CLOTH = {
    'coat': ('leather', 0x30241B, 0.72),
    'jerkin': ('cloth', 0x4A4630, 0.82),
    'lacing': ('leather', 0x1E1510, 0.6),
    'belt': ('leather', 0x3A2719, 0.62),
    'buckle': ('steel', 0x8E9297, 0.38),
    'sword-belt': ('leather', 0x2E2016, 0.5),
    'scabbard': ('leather', 0x1F1814, 0.42),
    'fittings': ('steel', 0xA2A7AD, 0.3),
    'pouch': ('leather', 0x4A3424, 0.55),
    'trousers': ('cloth', 0x2F2B26, 0.85),
    'boot': ('leather', 0x2A1F17, 0.66),
    'sole': ('leather', 0x15110E, 0.7),
    'straps': ('leather', 0x3E2B1C, 0.55),
    'strap-buckles': ('steel', 0x8E9297, 0.38),
    'bracer': ('leather', 0x46301F, 0.64),
    'bracer-laces': ('leather', 0x1E1510, 0.6),
}


def log(*parts):
    print('BUILD', *parts, flush=True)


def material(name, kind, hexa, rough):
    if kind == 'leather':
        return paint.leather(name, hexa, rough=rough, seed=len(name) * 0.37)
    if kind == 'cloth':
        return paint.cloth(name, hexa, rough=rough)
    return paint.steel(name, hexa, rough=rough)


def body_high(voxel, palette=None):
    t = time.time()
    parts = figure.components()
    v, q = sculpt(Union([node for _, node in parts]), voxel)
    labels = nearest([node for _, node in parts], centres(v, q))
    names = sorted({figure.material_of(name) for name, _ in parts})
    index = {name: i for i, name in enumerate(names)}
    face_mats = np.array([index[figure.material_of(parts[i][0])] for i in labels])
    mats = [material(f'{name}-high', *(palette or CLOTH)[name]) for name in names]
    obj = blend.mesh('body-high', v, q, mats, face_mats)
    log('body', len(q), round(time.time() - t, 1))
    return obj


def outer_side(v, q):
    keep = q[cloak.draped().at(centres(v, q)) > 0]
    used, faces = np.unique(keep, return_inverse=True)
    return v[used], faces.reshape(keep.shape)


def cloak_high(voxel, grey=0xC8C8C8, thickness=0.0042, sheet=False):
    t = time.time()
    v, q = sculpt(cloak.cloak(thickness), voxel)
    if sheet:
        v, q = outer_side(v, q)
    hv, hq = sculpt(cloak.hood(), voxel * 0.8)
    verts = np.concatenate([v, hv])
    quads = np.concatenate([q, hq + len(v)])
    obj = blend.mesh('cloak-high', verts, quads, [paint.cloth('wool-high', grey, rough=0.92, weave=300.0,
                                                               fuzz=0.08)])
    log('cloak', len(quads), round(time.time() - t, 1))
    return obj


def head_frame():
    return face.frame(figure.J['neck'], tilt=4.0)


def placed(obj, m, t):
    world = Matrix.Identity(4)
    for i in range(3):
        for j in range(3):
            world[i][j] = m[i][j]
        world[i][3] = t[i]
    obj.matrix_world = world
    return obj


def soft(distance, radius):
    return np.clip(1 - distance / radius, 0, 1) ** 2


def skin_paint(local, scalp=True, beard=True):
    p = local.astype(np.float32)
    colour = np.tile(SKIN, (len(p), 1))
    mottle = NOISE.fbm(p * 70, 3)
    colour *= (1 + 0.12 * mottle)[:, None]
    rough = np.full(len(p), 0.5)
    if beard:
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        cheeks = soft(np.linalg.norm((q - vec(0.048, -0.07, -0.03)) * vec(1.0, 1.4, 1.0), axis=1), 0.035)
        nose = soft(np.linalg.norm(p - vec(0, -0.118, -0.032), axis=1), 0.022)
        ears = soft(np.linalg.norm((q - vec(0.083, 0.008, -0.008)) * vec(2.5, 1.0, 0.8), axis=1), 0.035)
        flush = np.clip(0.45 * cheeks + 0.6 * nose + 0.7 * ears, 0, 0.8)
        colour = colour * (1 - flush[:, None]) + RED * flush[:, None]
        lips = (np.abs(x) < 0.024) & (z > -0.079) & (z < -0.056) & (y < -0.082)
        colour[lips] = colour[lips] * 0.55 + LIPS * 0.45
        rough[lips] = 0.42
        shine = soft(np.linalg.norm(p - vec(0, -0.11, 0.02), axis=1), 0.06)
        rough -= 0.1 * shine
        under = soft(np.linalg.norm((q - vec(0.033, -0.076, -0.016)) * vec(1, 1.6, 2.2), axis=1), 0.02)
        colour *= (1 - 0.18 * under)[:, None]
        stubble = (hair.beard(p) | hair.moustache(p)).astype(np.float64)
        stubble *= np.clip(0.75 + 0.5 * NOISE(p * 180), 0, 1)
        colour = colour * (1 - 0.7 * stubble[:, None]) + STUBBLE * 0.7 * stubble[:, None]
        rough = rough * (1 - stubble) + 0.62 * stubble
        density = hair.beard_density(p)
        tone = np.clip(0.8 + 0.6 * hair.whiskers(p), 0.35, 1.45)
        grey = np.clip((NOISE(p * vec(300, 300, 50)) - 0.42) * 4, 0, 1) * 0.45
        bristle = hair.MID * tone[:, None] * (1 - grey[:, None]) + hair.GREY * 0.55 * grey[:, None]
        colour = colour * (1 - density[:, None]) + bristle * density[:, None]
        rough = rough * (1 - density) + 0.72 * density
        for side in (-1, 1):
            for root, _ in hair.brow_roots(side, 22):
                near = soft(np.linalg.norm(p - root, axis=1), 0.006)
                colour = colour * (1 - 0.6 * near[:, None]) + STUBBLE * 0.6 * near[:, None]
    if scalp:
        cover = hair.scalp_cover(p, NOISE(p * 120))
        colour = colour * (1 - 0.92 * cover[:, None]) + SCALP * 0.92 * cover[:, None]
        rough = rough * (1 - cover) + 0.78 * cover
    return colour, rough


def skin_high(voxel_head, voxel_hand):
    t = time.time()
    m, tr = head_frame()
    hv, hq = sculpt(hair.bearded(face.head()), voxel_head, band=0.03)
    head = placed(blend.mesh('head-high', hv, hq, [paint.painted('skin-high')]), m, tr)
    colour, rough = skin_paint(hv)
    paint.colour_layer(head, 'paint', colour)
    paint.colour_layer(head, 'rough', np.repeat(rough[:, None], 3, axis=1))
    fv, fq = sculpt(figure.fist(), voxel_hand, band=0.012)
    hands = []
    for side, (hm, ht) in figure.hands().items():
        world = fv @ hm.T.astype(np.float32) + ht.astype(np.float32)
        quads = fq[:, ::-1] if np.linalg.det(hm) < 0 else fq
        obj = blend.mesh(f'hand-{side}-high', world, quads, [head.data.materials[0]])
        colour, rough = skin_paint(fv, scalp=False, beard=False)
        knuckles = soft(np.abs(fv[:, 0] - 0.02), 0.012) * soft(np.abs(fv[:, 1] - 0.03), 0.02)
        colour = colour * (1 - 0.4 * knuckles[:, None]) + RED * 0.4 * knuckles[:, None]
        paint.colour_layer(obj, 'paint', colour)
        paint.colour_layer(obj, 'rough', np.repeat(rough[:, None], 3, axis=1))
        hands.append(obj)
    log('skin', len(hq), len(fq), round(time.time() - t, 1))
    return head, hands, hv


def gear_high(voxel):
    t = time.time()
    mats = {'steel': paint.steel('steel-high', rough=0.3), 'grip': paint.leather('grip-high', 0x1E1611, rough=0.55, grain=1200.0),
            'wood': paint.wood('wood-high')}
    parts = list(gear.sword_parts(figure.J['grip_r'], figure.SWORD, voxel))
    parts += [part[:5] for part in gear.banner_parts(figure.POLE, voxel) if part[3] != 'flag']
    highs = [blend.mesh(f'{name}-high', v, f, [mats[kind]], smooth=shade != 'sharp') for name, v, f, kind, shade in parts]
    log('gear', sum(len(o.data.polygons) for o in highs), round(time.time() - t, 1))
    return highs


def low_of(high, name, target):
    low = blend.copy(high, name)
    for key in [a.name for a in low.data.color_attributes]:
        low.data.color_attributes.remove(low.data.color_attributes[key])
    if target:
        blend.decimate(low, target)
    return low


def flag_low(size):
    v, f, uv = gear.flag_surface(figure.POLE, cols=26, rows=34)
    obj = blend.mesh('flag', v, f)
    blend.uvs(obj, uv)
    cover = gear.emblem(size, int(size * gear.FLAG_HEIGHT / gear.FLAG_WIDTH + 0.5), 2)
    wool = np.array([0.008, 0.008, 0.009])
    silver = np.array([0.62, 0.63, 0.66])
    colour = wool + (silver - wool) * cover[..., None]
    grain = 0.04 * np.sin(np.arange(cover.shape[1]) * 1.9)[None, :] * np.sin(np.arange(cover.shape[0]) * 1.9)[:, None]
    colour = colour * (1 + grain[..., None])
    height = blur(cover, 2)
    gy, gx = np.gradient(height)
    normal = np.stack([-gx * 6 + grain * 0.6, -gy * 6 + grain * 0.6, np.ones_like(gx)], axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    orm = np.stack([np.ones_like(cover), 0.86 - 0.42 * cover, 0.75 * cover], axis=-1)
    return obj, {'colour': hair.encode(colour), 'normal': normal * 0.5 + 0.5, 'orm': orm}


def blur(a, radius):
    out = a.copy()
    for _ in range(radius):
        out = (out + np.roll(out, 1, 0) + np.roll(out, -1, 0) + np.roll(out, 1, 1) + np.roll(out, -1, 1)) / 5
    return out


def eye_colour(size):
    v, u = np.mgrid[0:size, 0:size] / (size - 1)
    x, z = u * 2 - 1, v * 2 - 1
    r = np.hypot(x, z)
    theta = np.arctan2(z, x)
    iris_r, pupil_r = math.sin(0.5), math.sin(0.18)
    fibres = 0.72 + 0.28 * np.sin(theta * 41 + 1.3) * np.sin(theta * 13 + 9 * r)
    iris = IRIS * (fibres * (1.3 - 0.6 * r / iris_r))[..., None]
    red = hair.smoothstep((np.abs(x) - 0.55) / 0.4)[..., None]
    sclera = SCLERA * (1 - 0.45 * red) + VEINS * 0.45 * red
    colour = np.where((r < iris_r)[..., None], iris, sclera)
    colour = colour * (1 - 0.7 * np.exp(-(((r - iris_r) / 0.03) ** 2)))[..., None]
    colour = np.where((r < pupil_r)[..., None], np.array([0.008, 0.008, 0.01]), colour)
    shade = (1 - 0.6 * hair.smoothstep((z - 0.05) / 0.55)) * (1 - 0.25 * hair.smoothstep((-z - 0.45) / 0.4))
    return colour * shade[..., None]


def eyes(size=256):
    m, tr = head_frame()
    img = blend.image('eye-colour', size)
    blend.pixels(img, hair.encode(eye_colour(size)))
    mat = bpy.data.materials.new('eye')
    t = paint.Tree(mat)
    tex = t.add('ShaderNodeTexImage', _image=img)
    t.links.new(tex.outputs['Color'], t.bsdf.inputs['Base Color'])
    t.set('Roughness', 0.16)
    objs = []
    for side in (-1, 1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, radius=face.EYE_R)
        obj = bpy.context.active_object
        obj.name = f'eye-{"r" if side < 0 else "l"}'
        obj.data.materials.append(mat)
        obj.data.transform(Matrix.Rotation(math.radians(90), 4, 'X'))
        local = np.array([v.co for v in obj.data.vertices]) / face.EYE_R
        for name in [layer.name for layer in obj.data.uv_layers]:
            obj.data.uv_layers.remove(obj.data.uv_layers[name])
        blend.uvs(obj, 0.5 + 0.5 * local[:, [0, 2]])
        obj.data.transform(Matrix.Translation(face.eye_centre(side)))
        obj.data.shade_smooth()
        placed(obj, m, tr)
        objs.append(obj)
    return objs, img


def hair_low(head_local, body_node, budget=1.0):
    m, tr = head_frame()
    t = time.time()
    rgba = hair.atlas()
    img = blend.image('hair-colour', (rgba.shape[1], rgba.shape[0]), alpha=True)
    blend.pixels(img, rgba)
    v, f, uv, normals = hair.build(head_local, m, tr, body=body_node, budget=budget)
    obj = blend.mesh('hair', v, f)
    blend.uvs(obj, uv)
    obj.data.normals_split_custom_set_from_vertices([tuple(n) for n in normals / np.linalg.norm(normals, axis=1,
                                                                                                keepdims=True)])
    log('hair', len(f), round(time.time() - t, 1))
    return obj, img


def to_game(objs):
    scale = Matrix.Scale(GAME_HEIGHT / TOP, 4)
    for obj in objs:
        obj.data.transform(obj.matrix_world)
        obj.matrix_world = Matrix.Identity(4)
        obj.data.transform(scale)


def report(objs, path, textures):
    triangles = {o.name: blend.triangles(o) for o in objs}
    data = {'triangles': triangles, 'total': sum(triangles.values()), 'textures': textures,
            'bytes': os.path.getsize(path)}
    with open(os.path.splitext(path)[0] + '.json', 'w') as out:
        json.dump(data, out, indent=1)
    log('report', json.dumps(data))
    return data


def hide(objs, hidden=True):
    for obj in objs:
        obj.hide_render = hidden


def image_from(name, array, data=False, alpha=False):
    img = blend.image(name, (array.shape[1], array.shape[0]), data=data, alpha=alpha)
    blend.pixels(img, array)
    return img


def save_maps(folder, prefix, maps):
    paths = {}
    for key, array in maps.items():
        img = image_from(f'{prefix}-{key}', array, data=key != 'colour')
        paths[key] = blend.save(img, os.path.join(folder, f'{prefix}-{key}.png'))
    return paths


def body_collider():
    return Offset(figure.torso(), 0.05)


def shoulders():
    return Union([body_collider(), Offset(figure.arms(), 0.03)])

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import blend
import bpy
import build
import figure
import gear
import numpy as np
import paint
import stylized
from sculpt import sculpt

BUDGET = {'body': 5200, 'cloak': 3000, 'head': 1400, 'hand': 420, 'hair': 1500, 'beard': 300, 'guard': 160,
          'rings': 60, 'grip': 100, 'pommel': 90, 'fittings': 140, 'blade': 110, 'spearhead': 60, 'pole': 110,
          'crossbar': 60, 'flag': 0}
CLOAK_GREY = 0xD8D8D8
PALETTE = {
    'coat': ('leather', 0x4A3324, 0.7),
    'jerkin': ('cloth', 0x6B6A3A, 0.85),
    'lacing': ('leather', 0x2A1C14, 0.7),
    'belt': ('leather', 0x6A4528, 0.7),
    'buckle': ('steel', 0xC9B67A, 0.5),
    'sword-belt': ('leather', 0x4E3320, 0.7),
    'scabbard': ('leather', 0x3A2A20, 0.7),
    'fittings': ('steel', 0xC9B67A, 0.5),
    'pouch': ('leather', 0x7A5434, 0.7),
    'trousers': ('cloth', 0x4A4440, 0.85),
    'boot': ('leather', 0x3C291C, 0.7),
    'sole': ('leather', 0x2A1E16, 0.8),
    'straps': ('leather', 0x6A4528, 0.7),
    'strap-buckles': ('steel', 0xC9B67A, 0.5),
    'bracer': ('leather', 0x7A5230, 0.7),
    'bracer-laces': ('leather', 0x2A1C14, 0.7),
}
HEAD_SCALE = 1.2
HAND_SCALE = 1.3
SWORD_SCALE = 1.12


def arguments():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    return next((a for a in args if a.endswith('.glb')), os.path.join(build.HERE, 'out', 'b', 'aragorn.glb'))


def hair_high(head_local):
    m, t = build.head_frame()
    rng = np.random.default_rng(3)
    paths = stylized.guides(head_local, m, t, build.shoulders())
    v, q = sculpt(stylized.locks(paths, rng), 0.0016)
    tone = paint.Tree(bpy.data.materials.new('hair-high'))
    streak = tone.ramp(tone.noise(60, 3, 0.5, stretch=(1, 1, 0.08)), 0.3, 0.7)
    tone.set('Base Color', tone.mix(streak, paint.rgba(0x1E140E), paint.rgba(0x4A3424)))
    tone.set('Roughness', 0.6)
    locks = build.placed(blend.mesh('hair-high', v, q, [tone.mat]), m, t)
    bv, bq = sculpt(stylized.beard(), 0.0012)
    beard = build.placed(blend.mesh('beard-high', bv, bq, [tone.mat]), m, t)
    return locks, beard


def flag_high():
    v, f, uv = gear.flag_surface(figure.POLE)
    high = blend.mesh('flag-high', v, f)
    blend.uvs(high, uv)
    cover = gear.emblem(512, 728, 2)
    rgb = np.stack([0.06 + 0.82 * cover] * 3, axis=-1)
    rgb[..., 2] += 0.03 * cover
    img = blend.image('emblem', (cover.shape[1], cover.shape[0]))
    blend.pixels(img, np.clip(rgb, 0, 1))
    t = paint.Tree(bpy.data.materials.new('flag-high'))
    tex = t.add('ShaderNodeTexImage', _image=img)
    t.links.new(tex.outputs['Color'], t.bsdf.inputs['Base Color'])
    high.data.materials.append(t.mat)
    lv, lf, luv = gear.flag_surface(figure.POLE, cols=10, rows=12)
    low = blend.mesh('flag', lv, lf)
    blend.uvs(low, luv)
    return high, low


def main():
    out = arguments()
    folder = os.path.join(os.path.dirname(out), 'maps')
    start = time.time()
    blend.reset()
    body = build.body_high(0.004, PALETTE)
    cloak = build.cloak_high(0.004, grey=CLOAK_GREY, thickness=0.012, sheet=True)
    head, hands, head_local = build.skin_high(0.0014, 0.0012)
    eyes, _ = build.eyes()
    locks, beard = hair_high(head_local)
    gear_parts = build.gear_high(0.0012)
    flag, flag_low = flag_high()
    neck = figure.J['neck'] + np.array([0, 0, 0.02])
    stylized.scaled([head, *eyes, locks, beard], neck, HEAD_SCALE)
    for hand, side in zip(hands, ('r', 'l')):
        stylized.scaled([hand], figure.J[f'grip_{side}'], HAND_SCALE)
    sword = [g for g in gear_parts if g.name.split('-')[0] in ('blade', 'guard', 'rings', 'grip', 'pommel')]
    stylized.scaled(sword, figure.J['grip_r'], SWORD_SCALE)
    stylized.flatten(paint.materials_of(gear_parts + [body]))
    highs = [body, cloak, head, *hands, *eyes, locks, beard, *gear_parts, flag]
    lows = [build.low_of(body, 'body', BUDGET['body']), build.low_of(head, 'head', BUDGET['head']),
            build.low_of(locks, 'hair', BUDGET['hair']), build.low_of(beard, 'beard', BUDGET['beard'])]
    lows += [build.low_of(h, h.name.replace('-high', ''), BUDGET['hand']) for h in hands]
    lows += [build.low_of(g, g.name.replace('-high', ''), BUDGET[g.name.split('-')[0]]) for g in gear_parts]
    lows.append(flag_low)
    cloak_low = build.low_of(cloak, 'cloak', BUDGET['cloak'])
    slot = bpy.data.materials.new('painted-slot')
    for obj in lows:
        obj.data.materials.clear()
        obj.data.materials.append(slot)
    cloak_low.data.materials.clear()
    cloak_low.data.materials.append(bpy.data.materials.new('team-slot'))
    model = blend.join(lows, 'aragorn')
    build.log('lows', blend.triangles(model), blend.triangles(cloak_low), round(time.time() - start, 1))
    build.log('charts', blend.unwrap([model]), blend.unwrap([cloak_low]))
    build.hide([cloak_low])
    figure_map = stylized.bake_painted('aragorn', model, [h for h in highs if h is not cloak], 2048, folder)
    build.hide([cloak_low], False)
    build.hide([model, *highs])
    cloak_map = stylized.bake_cloth('cloak', cloak_low, 1024, folder, CLOAK_GREY)
    build.hide([model, *highs], False)
    for obj in highs:
        bpy.data.objects.remove(obj)
    finals = [(model, paint.textured('painted', {'colour': figure_map, 'rough': 0.85})),
              (cloak_low, paint.textured('team', {'colour': cloak_map, 'rough': 0.9}, double=True))]
    for obj, mat in finals:
        obj.data.materials.clear()
        obj.data.materials.append(mat)
    objs = [model, cloak_low]
    build.to_game(objs)
    for obj in objs:
        obj.data.shade_smooth()
    blend.export(objs, out)
    build.report(objs, out, {'painted': 2048, 'cloak': 1024})
    build.log('done', round(time.time() - start, 1))


main()

import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import blend
import bpy
import build
import paint

BUDGET = {'body': 42000, 'cloak': 16000, 'head': 9000, 'hand': 2600, 'guard': 900, 'rings': 300, 'grip': 700,
          'pommel': 500, 'fittings': 900}


def arguments():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    draft = '--draft' in args
    out = next((a for a in args if a.endswith('.glb')), os.path.join(build.HERE, 'out', 'c', 'aragorn.glb'))
    return out, draft


def separate(obj, names):
    blend.only(obj)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.separate(type='LOOSE')
    bpy.ops.object.mode_set(mode='OBJECT')
    parts = sorted(bpy.context.selected_objects, key=lambda o: -len(o.data.vertices))
    head = parts[0]
    head.name = names[0]
    rest = blend.join(parts[1:], names[1]) if len(parts) > 1 else None
    return head, rest


def main():
    out, draft = arguments()
    folder = os.path.join(os.path.dirname(out), 'maps')
    q = 2.0 if draft else 1.0
    size = 1024 if draft else 2048
    ao = 8 if draft else 24
    start = time.time()
    blend.reset()
    body = build.body_high(0.0025 * q)
    cloak = build.cloak_high(0.0025 * min(q, 1.4))
    head, hands, head_local = build.skin_high(0.0009 * q, 0.0007 * q)
    gear = build.gear_high(0.0007 * q)
    highs = [body, cloak, head, *hands, *gear]

    body_low = build.low_of(body, 'body', BUDGET['body'])
    cloak_low = build.low_of(cloak, 'cloak', BUDGET['cloak'])
    skin_parts = [build.low_of(head, 'head', BUDGET['head'])]
    skin_parts += [build.low_of(h, h.name.replace('-high', ''), BUDGET['hand']) for h in hands]
    skin_low = blend.join(skin_parts, 'skin')
    gear_parts = [build.low_of(h, h.name.replace('-high', ''), BUDGET.get(h.name.split('-')[0])) for h in gear]
    gear_low = blend.join(gear_parts, 'gear')
    lows = [body_low, cloak_low, skin_low, gear_low]
    build.log('lows', {o.name: blend.triangles(o) for o in lows}, round(time.time() - start, 1))
    for obj in lows:
        build.log('charts', obj.name, blend.unwrap([obj]))
    build.hide(lows)
    sets = [
        ('body', body_low, [body], 0.008, 0.02, size),
        ('cloak', cloak_low, [cloak], 0.004, 0.012, size),
        ('skin', skin_low, [head, *hands], 0.004, 0.01, size),
        ('gear', gear_low, gear, 0.003, 0.008, size // 2),
    ]
    paths = {}
    for name, low, sources, extrusion, distance, side in sets:
        t = time.time()
        build.hide([low], False)
        paths[name] = paint.bake_set(name, low, sources, side, folder, extrusion=extrusion, distance=distance,
                                     ao_samples=ao)
        build.hide([low])
        build.log('baked', name, round(time.time() - t, 1))
    build.hide(lows, False)
    for obj in highs:
        bpy.data.objects.remove(obj)
    finals = {'body': 'body', 'cloak': 'team', 'skin': 'skin', 'gear': 'gear'}
    for name, low, *_ in sets:
        low.data.materials.append(paint.textured(finals[name], paths[name], double=name == 'cloak'))
    head_low, hands_low = separate(skin_low, ('head', 'hands'))
    eyes, _ = build.eyes()
    flag, maps = build.flag_low(512 if draft else 1024)
    flag.data.materials.append(paint.textured('flag', build.save_maps(folder, 'flag', maps), double=True))
    hair, atlas = build.hair_low(head_local, build.shoulders(), budget=0.6 if draft else 1.0)
    hair_paths = {'colour': blend.save(atlas, os.path.join(folder, 'hair-colour.png')), 'rough': 0.7,
                  'specular': 0.2}
    hair.data.materials.append(paint.textured('hair', hair_paths, alpha=0.35, double=True))
    objs = [body_low, cloak_low, head_low, hands_low, gear_low, flag, hair, *eyes]
    build.to_game(objs)
    for obj in objs:
        if obj is not gear_low:
            obj.data.shade_smooth()
    blend.export(objs, out, tangents=True)
    build.report(objs, out, {name: side for name, _, _, _, _, side in sets})
    build.log('done', round(time.time() - start, 1))


main()

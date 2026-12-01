"""Writes manifest.json for the roster study's page (index.html, README.md here): every unit of the
roster in the sim's order, with its name, cost, livery, and for today's model and each option built,
the size of its .glb against its kind's limit, and the lengths of its idle and victory, with the options' names and notes from
notes_<id>.json. Plain Python, no Blender:

    python3 manifest.py
"""

import json
import os
import re
import struct

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..', '..', '..', '..')
UNITS = os.path.join(ROOT, 'packages', 'sim', 'src', 'data', 'units.ts')
LIVERY = os.path.join(ROOT, 'packages', 'client', 'src', 'livery.json')
PUBLIC = os.path.join(ROOT, 'packages', 'client', 'public', 'models')
SCRIPTS = os.path.join(ROOT, 'packages', 'client', 'art', 'units')
# A rigged model's size limit by kind, as rig.MAX_BYTES has them.
LIMITS = {'foot': 200_000, 'large': 300_000, 'mounted': 300_000}


def kind_of(unit):
    """A unit's rig kind, from its script: 'foot' unless its Rig says otherwise."""
    found = re.search(r"kind='([a-z-]+)'", open(os.path.join(SCRIPTS, f'{unit}.py'), encoding='utf-8').read())
    return found.group(1) if found else 'foot'


def roster():
    """(id, name, cost) of every unit, in the order units.ts lists them."""
    text = open(UNITS, encoding='utf-8').read()
    text = text[text.index('export const UNITS'):]
    found = re.findall(r"\n    id: '([a-z-]+)',\n    name: '([^']+)',\n    cost: (\d)", text)
    return [(unit, name, int(cost)) for unit, name, cost in found]


def clips(path):
    """A .glb's size in bytes and its idle and victory lengths in seconds, from its JSON chunk."""
    data = open(path, 'rb').read()
    length = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20 : 20 + length])
    lengths = {}
    for animation in gltf.get('animations', []):
        inputs = [gltf['accessors'][s['input']]['max'][0] for s in animation['samplers']]
        lengths[animation['name']] = round(max(inputs), 3)
    return {'bytes': len(data), 'seconds': {'idle': lengths.get('idle'), 'victory': lengths.get('victory')}}


def main():
    livery = json.load(open(LIVERY, encoding='utf-8'))

    def colour(unit):  # a unit's own colour, or its faction's (livery.ts)
        own = livery['units'].get(unit, livery['default'])
        return own if own.startswith('#') else livery['factions'][own]

    units = []
    for unit, name, cost in roster():
        kind = kind_of(unit)
        entry = {'id': unit, 'name': name, 'cost': cost, 'kind': kind, 'limit': LIMITS[kind], 'livery': colour(unit),
                 'today': clips(os.path.join(PUBLIC, f'{unit}.glb'))}
        notes_path = os.path.join(HERE, f'notes_{unit}.json')
        notes = json.load(open(notes_path, encoding='utf-8')) if os.path.exists(notes_path) else {}
        entry['options'] = []
        for option in ('a', 'b'):
            model = os.path.join(HERE, 'models', f'{unit}-{option}.glb')
            if option in notes and os.path.exists(model):
                entry['options'].append({'key': option, **notes[option], **clips(model)})
        units.append(entry)
    with open(os.path.join(HERE, 'manifest.json'), 'w', encoding='utf-8') as out:
        json.dump({'units': units}, out, ensure_ascii=False, indent=1)
        out.write('\n')
    done = sum(1 for u in units if len(u['options']) == 2)
    print(f'{len(units)} units, {done} with both options')


if __name__ == '__main__':
    main()

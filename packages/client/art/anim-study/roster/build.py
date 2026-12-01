"""Builds a unit with one of the roster study's options for `idle` and `victory` (README.md here), its
other clips as they ship in units/<id>.py.

    blender --background --factory-startup --python-exit-code 1 --python build.py -- <out.glb> <id> <option>

The options are in clips_<id>.py, beside this script: `OPTIONS = {'a': {'idle': spec, 'victory':
spec}, 'b': {...}}`, each spec as Rig takes it (a style's name, with options, or a function of the
rig). The study lets an idle last up to 4 s (rig.LENGTHS: 1.5 to 3 s) and a model be 30% bigger than
its limit, for its own builds only, so each option's cost in bytes shows rather than stops it.
"""

import importlib
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..', '..')
sys.path[:0] = [ART, os.path.join(ART, 'units'), HERE, os.path.join(HERE, '..')]

import rig as rig_kit  # noqa: E402

rig_kit.LENGTHS['idle'] = (1.5, 4.0)
for kind, limit in list(rig_kit.MAX_BYTES.items()):
    rig_kit.MAX_BYTES[kind] = limit * 13 // 10

from kit import LARGE_BUDGET, MOUNTED_BUDGET, UNIT_BUDGET, finish  # noqa: E402

# The triangle budget a unit's own script passes finish(), by its rig's kind.
BUDGETS = {'foot': UNIT_BUDGET, 'mounted': MOUNTED_BUDGET, 'large': LARGE_BUDGET}


def options_of(unit):
    """The unit's study options, from clips_<id>.py, loaded by its path, since an id may have a hyphen."""
    path = os.path.join(HERE, f'clips_{unit}.py')
    spec = importlib.util.spec_from_file_location(f'clips_{unit.replace("-", "_")}', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module.OPTIONS


def main():
    args = sys.argv[sys.argv.index('--') + 1 :]
    unit, option = args[1], args[2]
    chosen = options_of(unit)[option]
    model = importlib.import_module(unit)
    rig = model.build()
    rig.specs = dict(rig.specs, idle=chosen['idle'], victory=chosen['victory'])
    finish(unit, budget=BUDGETS[rig.kind], rig=rig)


if __name__ == '__main__':
    main()

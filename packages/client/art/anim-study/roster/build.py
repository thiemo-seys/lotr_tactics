import importlib
import importlib.util
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..', '..')
sys.path[:0] = [ART, os.path.join(ART, 'units'), HERE, os.path.join(HERE, '..')]

import rig as rig_kit

rig_kit.LENGTHS['idle'] = (1.5, 4.0)
for kind, limit in list(rig_kit.MAX_BYTES.items()):
    rig_kit.MAX_BYTES[kind] = limit * 13 // 10

from kit import LARGE_BUDGET, MOUNTED_BUDGET, UNIT_BUDGET, finish

BUDGETS = {'foot': UNIT_BUDGET, 'mounted': MOUNTED_BUDGET, 'large': LARGE_BUDGET}


def options_of(unit):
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

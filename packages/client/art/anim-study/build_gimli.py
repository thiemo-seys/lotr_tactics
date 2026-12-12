import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..')
sys.path[:0] = [ART, os.path.join(ART, 'units'), HERE]

import rig as rig_kit

rig_kit.LENGTHS['idle'] = (1.5, 4.0)
rig_kit.MAX_BYTES['foot'] = 260_000

from kit import finish
from study_clips import STYLES

gimli = importlib.import_module('gimli')


def main():
    args = sys.argv[sys.argv.index('--') + 1 :]
    name = args[1]
    idle, victory = STYLES[name]
    rig = gimli.build()
    rig.specs = dict(rig.specs, idle=idle, victory=victory)
    finish('gimli', rig=rig)


if __name__ == '__main__':
    main()

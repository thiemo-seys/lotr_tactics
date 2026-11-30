"""Builds Gimli with one of the study's pairs of `idle` and `victory` (study_clips.py, README.md here),
his other five clips as they are in units/gimli.py.

    blender --background --factory-startup --python-exit-code 1 --python build_gimli.py -- <out.glb> <style>

The study's clips are longer than the rig kit allows (rig.LENGTHS: idle 1.5 to 3 s, victory 0.5 to
1 s), and a longer clip is a bigger file, so this script widens the limits for its own build only:
idle to 4 s, victory to 3 s, and a figure on foot to 260,000 bytes.
"""

import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..')
sys.path[:0] = [ART, os.path.join(ART, 'units'), HERE]

import rig as rig_kit  # noqa: E402

rig_kit.LENGTHS['idle'] = (1.5, 4.0)
rig_kit.LENGTHS['victory'] = (0.5, 3.0)
rig_kit.MAX_BYTES['foot'] = 260_000  # the longer clips cost bytes: the README records each model's size

from kit import finish  # noqa: E402
from study_clips import STYLES  # noqa: E402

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

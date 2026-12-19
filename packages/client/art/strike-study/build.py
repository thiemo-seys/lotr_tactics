import importlib
import os
import sys

ART = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path[:0] = [ART, os.path.join(ART, 'units')]

from clips import fit
from kit import finish


def main():
    path, = sys.argv[sys.argv.index('--') + 1:]
    if os.path.basename(path) != 'sweep.glb':
        raise SystemExit('Expected sweep.glb')
    grunt = importlib.import_module('orc-grunt')
    rig = grunt.build()
    clips = {
        'move': lambda r: grunt.low_run(r, bound=True),
        'attack': lambda r: grunt.axe_strike(r, sweep=True),
    }
    rig.specs.update(fit(clips, between=True))
    finish('orc-grunt', rig=rig)


if __name__ == '__main__':
    main()

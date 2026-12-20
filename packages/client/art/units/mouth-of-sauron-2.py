import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from kit import EYES, GEAR_BUDGET, V, finish, material, part

mouth = importlib.import_module('mouth-of-sauron')
M = mouth.M

EYE_RED = 0xB3261B
EYE = [(-0.064, 1.458), (-0.034, 1.481), (0.0, 1.49), (0.034, 1.481), (0.064, 1.458), (0.034, 1.435), (0.0, 1.426),
       (-0.034, 1.435)]
EYE_FACES = [(0, 1, 7), (1, 2, 6, 7), (2, 3, 5, 6), (3, 4, 5)]
SLIT = [(0.0, 1.488), (0.011, 1.458), (0.0, 1.428), (-0.011, 1.458)]
SLIT_FACES = [(0, 1, 3), (1, 2, 3)]


def eye():
    M['device'] = material('red-eye', EYE_RED, roughness=0.6, emission=EYE_RED, emission_strength=0.6)
    M['pupil'] = material('pupil', EYES, roughness=0.6)
    for name, points, faces, lift, mat in (('helm-eye', EYE, EYE_FACES, 0.004, 'device'),
                                           ('helm-pupil', SLIT, SLIT_FACES, 0.007, 'pupil')):
        verts = [V(x, mouth.helm_front(x, z) - lift, z) for x, z in points]
        part(name, verts, faces, M[mat], outward=V(0, -1, 0))


def main():
    rig = mouth.build(eye=eye)
    finish('mouth-of-sauron-2', budget=GEAR_BUDGET, rig=rig.geared())


if __name__ == '__main__':
    main()

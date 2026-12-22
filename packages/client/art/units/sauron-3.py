import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import LARGE_BOOK_BUDGET, V, finish

sauron = importlib.import_module('sauron')
gear = importlib.import_module('sauron-2')

R_ELBOW = V(-0.62, 0.0, 1.6)
R_WRIST = V(-0.47, -0.22, 1.68)
R_FIST = R_WRIST + 0.075 * (R_WRIST - R_ELBOW).normalized()
HAFT = V(-0.02, -0.15, 0.99)
L_SHOULDER = V(0.4, 0.03, 1.45)
L_WRIST = V(0.66, -0.25, 1.4)

HELM_STRETCH = 0.3
CROWN_SPIKES = [(0, 0.38), (24, 0.32), (-24, 0.32), (50, 0.29), (-50, 0.29), (78, 0.25), (-78, 0.25),
                (108, 0.2), (-108, 0.2), (140, 0.16), (-140, 0.16), (180, 0.14)]

PAULDRON_TILT = {-1: V(-0.75, 0.04, 1), 1: V(0.42, 0, 1)}
PAULDRON_SIZE = 1.1
PAULDRON_SPIKES = [(-70, 0.26), (-35, 0.36), (0, 0.4), (35, 0.36), (70, 0.26)]


def great_pauldron(s):
    return {'centre': V(s * 0.39, 0.02, 1.43), 'axis': PAULDRON_TILT[s], 'size': PAULDRON_SIZE,
            'spikes': PAULDRON_SPIKES}


def build(**arms):
    return sauron.build(haute=gear.haute_pieces, crown=(HELM_STRETCH, CROWN_SPIKES), mantle=great_pauldron, **arms)


def main():
    moment = stance(lambda: build(raised=((sauron.R_SHOULDER, R_ELBOW, R_WRIST, R_FIST), HAFT),
                                  ring_arm=(L_SHOULDER, L_WRIST)))
    rig = build()
    finish('sauron-3', budget=LARGE_BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()

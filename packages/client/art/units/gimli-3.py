import importlib
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..'), HERE]
from book import stance
from kit import BOOK_BUDGET, V, finish

gimli = importlib.import_module('gimli')
gear = importlib.import_module('gimli-2')

R_ELBOW, R_WRIST, R_FIST = V(-0.445, 0.045, 0.765), V(-0.425, -0.065, 0.825), V(-0.42, -0.115, 0.845)
HAFT = V(0.05, 0.12, 1.0).normalized()
GRIP = 0.1
RAISED = (R_ELBOW, R_WRIST, R_FIST, HAFT, GRIP)
NOTCH = [(0.2565, 0.065), (0.218, 0.045), (0.2615, 0.025)]


def main():
    moment = stance(lambda: gimli.build(cap=gear.war_cap, axe_hand=RAISED, notch=NOTCH))
    rig = gimli.build(cap=gear.war_cap, notch=NOTCH)
    finish('gimli-3', budget=BOOK_BUDGET, rig=rig.booked(moment))


if __name__ == '__main__':
    main()

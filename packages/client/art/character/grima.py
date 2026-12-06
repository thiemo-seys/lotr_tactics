"""Gríma's idle and victory, "Wormtongue" (../README.md, Idle and victory).

- idle: Stooped and furtive, his weight shifting, he wrings his hands before his chest, the knife kept
  low against his wrist, and his head darts from side to side, glancing round him.
- victory: He creeps forward a step over the fallen, rubbing his hands, then straightens a little and
  lifts the knife before his face to look along it, sneering, and holds it there.

Made for him when he joined the roster, in the manner of the roster study's picks (../anim-study/roster/).
"""

import math

from clips import Body, Keys, fit, frames_for, wave
from rig import Clip, V
from character.common import feet


def wringing(rig, hand='r', seconds=2.8):
    """Stooped, his weight shifting from foot to foot; his hands meet before his chest and wring, the
    knife low; his head darts from side to side, lingering at each side."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        shift = wave(f, n, 1)
        wring = math.sin(math.tau * 3 * u)
        glance = math.tanh(2.5 * math.sin(math.tau * u + 0.6))  # darts, then lingers
        ch = feet(b, V(0.02, 0, 0), V(-0.02, 0, 0))
        ch['hips_at'] = V(0.03 * leg * shift, 0, -0.04 * leg)
        ch['hips'] = V(2, -3.0 * shift, 2.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(6 + 1.5 * wring, 2.0 * shift, b.yaw(-4.0 * glance))
        ch['head'] = V(4, -1.5 * shift, b.yaw(30.0 * glance))
        ch.update(b.arm('r', b.near(-0.25, -0.5, -0.32 + 0.02 * wring), b.tip(-10 + 8 * wring), (0.7, 0.3, -0.6)))
        ch.update(b.arm('l', b.near(-0.3, -0.52, -0.3 - 0.02 * wring, 'l'), b.tip(8 * wring), (0.7, 0.3, -0.6)))
        return ch

    return Clip(n, pose, loop=True)


def sneer(rig, hand='r', seconds=2.4):
    """A creeping step forward over the fallen, rubbing his hands; then straightening a little, the
    knife lifted before his face to look along it, his head cocked, sneering; held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    rub = [b.arm('r', b.near(-0.25, -0.5, -0.3), b.tip(-6), (0.7, 0.3, -0.6)),
           b.arm('r', b.near(-0.22, -0.52, -0.33), b.tip(6), (0.7, 0.3, -0.6))]
    rub_l = [b.arm('l', b.near(-0.3, -0.52, -0.33, 'l'), b.tip(6), (0.7, 0.3, -0.6)),
             b.arm('l', b.near(-0.28, -0.5, -0.29, 'l'), b.tip(-6), (0.7, 0.3, -0.6))]
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, -0.06 * leg, -0.06 * leg), spine=V(12, 0, 0), head=V(6, 0, b.yaw(8)), **rub[0], **rub_l[0],
          **feet(b, V(0, -0.04 * leg, 0.06 * leg), None))
    for i, f in enumerate(range(12, 32, 4)):
        k.key(f, hips_at=V(0, -0.08 * leg, -0.07 * leg), spine=V(12, 0, 0), head=V(4, 0, b.yaw(-6 if i % 2 else 6)),
              **rub[i % 2], **rub_l[i % 2], **feet(b, V(0, -0.06 * leg, 0), None))
    look = b.arm('r', b.near(-0.3, -0.62, 0.32), b.tip(-25), (0.6, 0.3, -0.7))
    k.key(44, 'out', hips_at=V(0, -0.06 * leg, -0.03 * leg), spine=V(2, 0, b.yaw(-6)), head=V(-6, 8, b.yaw(10)),
          **look, **b.arm('l', b.wrist('l', 0.05, 0.05, -0.1)))
    k.key(n, hips_at=V(0, -0.06 * leg, -0.035 * leg), spine=V(3, 0, b.yaw(-6)), head=V(-5, 8, b.yaw(12)))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory})
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(wringing, sneer)

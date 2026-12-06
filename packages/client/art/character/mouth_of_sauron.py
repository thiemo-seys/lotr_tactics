"""The Mouth of Sauron's idle and victory, "The Herald" (../README.md, Idle and victory).

- idle: Tall and still, his weight shifting slowly, he holds the tokens up before him and gives them a
  slow shake, as if to show them, while his open hand turns over at his side in scorn and his helm
  tilts, mocking.
- victory: He throws his head back and laughs, his body jerking with it, his open hand spread wide
  and the tokens held high; then lowers his head to leer at the fallen, and holds.

Made for him when he joined the roster, in the manner of the roster study's picks (../anim-study/roster/).
"""

import math

from clips import Body, Keys, fit, frames_for, wave
from rig import Clip, V
from character.common import feet


def herald(rig, hand='r', seconds=3.2):
    """Tall, his weight shifting slowly; the tokens held up and shaken slowly twice a loop; his open
    hand turning over at his side; his helm tilting one way, then the other."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        shift = wave(f, n, 1)
        shake = math.sin(math.tau * 2 * f / n) * max(0.0, math.sin(math.tau * f / n))
        ch = feet(b, V(0.02, 0, 0), V(-0.02, 0, 0))
        ch['hips_at'] = V(0.03 * leg * shift, 0, -0.02 * leg)
        ch['hips'] = V(0, -2.0 * shift, 2.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(-2, 1.5 * shift, b.yaw(4.0 * wave(f, n, 1, 0.15)))
        ch['head'] = V(-3, 10.0 * wave(f, n, 1, 0.3), b.yaw(-6.0 * wave(f, n, 1, 0.1)))
        ch.update(b.arm('l', b.wrist('l', 0.02 * shake, -0.05, 0.12 + 0.04 * shake), b.tip(6 * shake)))
        ch.update(b.arm('r', b.wrist('r', 0.0, 0.0, -0.05 * (1 + shift)), b.tip(-20.0 * wave(f, n, 1, 0.25))))
        return ch

    return Clip(n, pose, loop=True)


def laughs(rig, hand='r', seconds=2.6):
    """Head thrown back, laughing, the body jerking with each laugh, the open hand flung out wide and
    the tokens held high; then the head lowered to leer at the fallen; held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = b.arm('r', b.near(0.55, -0.3, -0.2), b.tip(-30), (0.9, 0.3, -0.3))
    high = b.arm('l', b.near(0.1, -0.35, 0.6, 'l'), None, (0.9, 0.3, -0.4))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(8, 'out', hips_at=V(0, 0.02 * leg, 0.0), spine=V(-10, 0, 0), head=V(-24, 0, 0), **wide, **high)
    for i, f in enumerate(range(11, 39, 4)):
        jerk = 1 if i % 2 == 0 else 0
        k.key(f, hips_at=V(0, 0.02 * leg, -0.015 * leg * jerk), spine=V(-10 + 4 * jerk, 0, 0),
              head=V(-24 + 8 * jerk, 0, 0))
    k.key(50, 'smooth', hips_at=V(0, -0.02 * leg, -0.03 * leg), spine=V(8, 0, b.yaw(-6)), head=V(14, 6, b.yaw(10)),
          **b.arm('r', b.near(0.35, -0.5, -0.4), b.tip(-20), (0.9, 0.3, -0.3)))
    k.key(n, hips_at=V(0, -0.02 * leg, -0.03 * leg), spine=V(9, 0, b.yaw(-6)), head=V(15, 6, b.yaw(10)))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory})
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(herald, laughs)

"""Galadriel's idle and victory, "Lady of Light" (../README.md, Idle and victory).

- idle: She seems to float, rising, sinking and swaying, the light carried round in a slow circle
  before her and her other hand weaving under it.
- victory: Bowed over the light, she rises tall with both arms flung up, head back, as the power
  shakes her, then sinks back to calm, the light held to her breast.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, fit, frames_for, robed, wave
from rig import Clip, V


def glass(b, x, y, z, elbow=(0.9, 0.2, -0.3)):
    """The light's hand at a point by its shoulder, (x outwards, y, z) shares of the arm's reach."""
    return b.arm(b.hand, b.near(x, y, z), None, elbow)


def palm(b, x, y, z, elbow=(0.8, 0.1, -0.5)):
    """The open hand at a point by its shoulder, (x outwards, y, z) shares of the arm's reach."""
    return b.arm(b.off, b.near(x, y, z, b.off), None, elbow)


def lady_idle(rig, hand='r', seconds=3.2):
    """Seeming to float: rising and sinking slowly, swaying in a figure of eight, the light carried
    round in a slow circle before her at the height of her face and her open hand weaving under it the
    other way, the head tilting after it."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        c, s = math.cos(math.tau * f / n), math.sin(math.tau * f / n)
        lift = wave(f, n, 2, 0.25)  # twice a loop
        ch = b.planted()
        ch['hips_at'] = V(0.05 * leg * s, 0, -0.06 * leg + 0.055 * leg * lift)
        ch['hips'] = V(0, -4 * s, 6 * wave(f, n, 2))
        ch['spine'] = V(-4 - 3 * lift, 6 * s, -8 * wave(f, n, 2) + 6 * c)
        ch['head'] = V(-6 - 4 * lift, -10 * s, 12 * c)
        ch.update(glass(b, 0.15 + 0.3 * c, -0.65 + 0.1 * s, 0.2 + 0.3 * s, (0.8, 0.2, -0.5)))
        ch.update(palm(b, 0.1 - 0.25 * c, -0.65 - 0.1 * s, -0.3 - 0.15 * s))
        return ch

    return Clip(n, pose, loop=True)


def lady_victory(rig, hand='r', seconds=2.8):
    """The light drawn in to her breast as she bows over it; then she rises tall with both arms flung
    up and out, the light high, the head thrown back, and the power shakes her; then she sinks back to
    calm, the light held to her breast, the open hand out low beside her, the head a little bowed."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(9, hips_at=V(0, 0, -0.1 * leg), spine=V(16, 0, 0), head=V(10, 0, 0), **glass(b, -0.25, -0.7, -0.25),
          **palm(b, -0.25, -0.55, -0.15))
    k.key(20, 'out', hips_at=V(0, 0, 0.05 * leg), spine=V(-16, 0, 0), head=V(-30, 0, 0),
          **glass(b, 0.35, -0.15, 1.0, (0.9, 0.2, -0.3)), **palm(b, 0.6, -0.1, 0.65, (0.7, 0.3, -0.6)))
    for i, f in enumerate(range(23, 44, 2)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 11
        k.key(f, hips_at=V(0.01 * s * fade * leg, 0, 0.05 * leg), spine=V(-16, 2.5 * s * fade, 0),
              head=V(-30, -2 * s * fade, 3 * s * fade))
    k.key(56, hips_at=V(0, 0, -0.04 * leg), spine=V(4, 0, 0), head=V(10, 0, 0), **glass(b, -0.25, -0.65, 0.0),
          **palm(b, 0.45, -0.35, -0.55))
    k.key(n, hips_at=V(0, 0, -0.03 * leg), spine=V(2, 0, 0), head=V(8, 0, 0), **glass(b, -0.25, -0.65, 0.02),
          **palm(b, 0.47, -0.35, -0.53))
    return Clip(n, k)


B = robed(fit({'idle': lady_idle, 'victory': lady_victory}))


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = {'idle': B['idle'], 'victory': B['victory']}

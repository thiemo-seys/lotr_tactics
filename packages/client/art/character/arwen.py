"""Arwen's idle and victory, "Flight to the Ford" (../README.md, Idle and victory).

- idle: Asfaloth restless under her, stamping and tossing his head, as she looks back over her left
  shoulder and then her right for the riders behind, Hadhafang held up beside her; then she leans to lay
  her open hand on his neck, steadying him, and looks ahead again.
- victory: Asfaloth stamps once and tosses his head as she lifts Hadhafang high; then the sword is
  lowered to her side, her left hand on the Evenstar at her breast, her head bowed.

Made for her when she joined the roster with slice C, in the manner of the roster study's picks
(../anim-study/roster/), with the Riders' helpers (eomer.py). Neither rears: she rides as the Elves
ride, light in the saddle, and her horse answers her without reins.
"""

import math

from clips import Body, Keys, Steed, fit, frames_for, hanging, hoof, mount_grounded, seated, wave
from rig import Clip, V
from character.common import bob
from character.eomer import darting, restless, up, window


def kept(clips):
    """Her clips' wrapping (units/arwen.py)."""
    return hanging(fit(clips, between=True), bone='hair')


def ready(b, lift=0.0):
    """Hadhafang held up beside her, a little higher than it rests, `lift` raising it."""
    return b.arm(b.hand, b.wrist(b.hand, 0.04, -0.04, 0.08 + 0.1 * lift), b.tip(-8 - 6 * lift))


def stroke(b, u):
    """Her left hand laid on Asfaloth's neck, `u` 0 to 1 of the way there from her thigh."""
    if u <= 0.0:
        return {}
    at = b.wrist(b.off).lerp(b.wrist(b.off, -0.12, -0.36, 0.1), u)
    return b.arm(b.off, at, b.tip(-30 * u), (0.8, 0.2, -0.5))


def breast(b):
    """Her left hand on the Evenstar at her breast."""
    return b.arm(b.off, b.near(-0.45, -0.45, -0.35, b.off), None, (0.8, 0.0, -0.6))


def ford_idle(rig, hand='r', seconds=3.2):
    """Asfaloth restless, stamping and tossing his head; she looks back over each shoulder for the
    riders behind, Hadhafang up beside her, then leans to lay her hand on his neck."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)

    def pose(f):
        ch = restless(rig, m, f, n, (('fore_l', 0.1, 0.14, 0.14), ('hind_r', 0.42, 0.12, 0.06)),
                      ((0.12, 0.18), (0.55, 0.16)), sidle=0.6, arch=0.3)
        look = darting(f, n, (0, 0, 34, 34, -30, 0, 0, 0), 0.35)
        calm = window(f, n, 0.62, 0.32)
        u = math.sin(math.pi * calm) if calm >= 0.0 else 0.0
        ch['hips'] = V(0, 0, b.yaw(-0.25 * look))
        ch['spine'] = V(4 + 10 * u, 0, b.yaw(-0.5 * look))
        ch['head'] = V(-4 + 8 * u, 0, b.yaw(-0.8 * look))
        ch['cape'] = V(5 + 2 * bob(f, n, 2), 0, 0)
        ch['hair'] = V(2 * bob(f, n, 2, 0.3), 0, 0)
        ch.update(ready(b, 0.3 * wave(f, n, 2) * (1 - u)))
        ch.update(stroke(b, u))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def ford_victory(rig, hand='r', seconds=2.6):
    """Hadhafang lifted high as Asfaloth stamps and tosses his head; then lowered to her side, her hand
    on the Evenstar, her head bowed."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    k = Keys(lag={'head': 1, 'cape': 2, 'hair': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(6, **ready(b), spine=V(6, 0, 0), head=V(4, 0, 0), mount_neck=V(4, 0, 0))
    # The sword lifted high, the horse stamping and tossing his head.
    k.key(14, 'out', **up(b, -6, 0.95, out=0.12), spine=V(-8, 0, b.yaw(-4)), head=V(-20, 0, b.yaw(-6)),
          cape=V(12, 0, 0), hair=V(10, 0, 0), **hoof(m, 'fore_r', -0.12, 0.4, 85), mount_neck=V(-12, 0, 0),
          mount_head=V(-8, 0, 0), mount_tail=V(10, 0, 0))
    k.key(20, 'in', **m.planted('fore_r'), **m.body(2, 0, 0, at=V(0, 0, -0.03 * h)), mount_neck=V(6, 0, 0),
          mount_head=V(4, 0, 0))
    proud = dict(m.stance(), mount_neck=V(-8, 0, 3), mount_head=V(-6, 0, 0))
    k.key(28, **up(b, -2, 0.98, out=0.12), spine=V(-9, 0, b.yaw(-4)), head=V(-22, 0, b.yaw(-6)), **proud)
    k.key(34, mount_neck=V(-4, 0, -3), mount_head=V(2, 0, 0))
    # Lowered to her side, her hand on the Evenstar, her head bowed.
    lowered = b.arm(b.hand, b.wrist(b.hand, 0.08, 0.04, -0.1), b.aim((0.3, 0.2, -1), (0, -1, 0)),
                    (0.9, 0.2, -0.3), world=1.0)
    k.key(48, 'out', **lowered, **breast(b), spine=V(6, 0, 0), head=V(14, 0, 0), cape=V(4, 0, 0), hair=V(-4, 0, 0),
          mount_neck=V(0, 0, 0), mount_head=V(6, 0, 0), mount_tail=V(4, 0, 0))
    k.key(n, spine=V(5, 0, 0), head=V(12, 0, 0), cape=V(2, 0, 0))
    return Clip(n, mount_grounded(rig, m, k))


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = kept({'idle': ford_idle, 'victory': ford_victory})

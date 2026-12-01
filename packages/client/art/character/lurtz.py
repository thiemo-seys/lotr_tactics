"""Lurtz's idle and victory, "Hunter" (../README.md, Idle and victory).

- idle: A slow, heavy stalk, his weight rolling from foot to foot and his shoulders heaving with
  snarling breaths, the drawn bow tracking one foe across the field.
- victory: Still at the draw, he rears back with the bow flung up, stamps forward into a bellow over
  the fallen foe, then draws deeper, slow and deliberate, aimed down at it to finish it.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Bow, Keys, ROOM, fit, frames_for, kept, wave
from rig import Clip, V
from character.common import bob, feet


BOW = 'l'


def stalk_idle(rig, seconds=3.2):
    """A slow, heavy stalk on the spot: his weight rolling from foot to foot, a heel lifting as it
    leaves it, his shoulders heaving with two snarling breaths a loop, the drawn bow tracking one foe
    across the field and back with his chest, his head down along the arrow."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        roll = wave(f, n, 1)  # weight to his left on the rise
        heave = bob(f, n, 2, 0.1) ** 2  # a sharp intake, a slow let-out
        track = math.sin(math.tau * f / n + 0.6 * math.sin(math.tau * f / n))  # lingers at either end
        ch = feet(b, V(0.03, 0, 0.04 * max(0.0, -roll) ** 3), V(-0.03, 0, 0.04 * max(0.0, roll) ** 3))
        ch['hips_at'] = V(0.07 * leg * roll, 0, -0.1 * leg + 0.025 * leg * roll * roll)
        ch['hips'] = V(3, -6.0 * roll, 5.0 * wave(f, n, 1, 0.15))
        ch['spine'] = V(9 - 7.0 * heave, 6.0 * roll, 12.0 * track)
        ch['head'] = V(-6 + 5.0 * heave, -5.0 * roll, -4.0 * track)
        ch['cape'] = V(-3 + 6.0 * heave, -4.0 * roll, 0)
        ch.update(w.swung(-4.0 + 5.0 * heave, 0.02 * heave))
        return ch

    return Clip(n, pose, loop=True)


def finish_victory(rig, seconds=2.6):
    """Still at the draw, the bow flung up as he rears back, then swung down at the fallen foe as he
    stamps forward and bellows over it, bowed and shaking with it; then he straightens, raises the bow a little and draws it deeper,
    slowly, aimed down at the foe to finish it, and holds."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    planted = V(-0.02, -0.12, 0)  # his right foot brought forward
    k = Keys(lag={'cape': 2})  # the head keeps with the chest, so the drawing hand stays at the jaw
    k.key(0, **b.still())
    step = V(-0.02, -0.04, 0.14 * leg)  # his right foot lifted high, to stamp
    k.key(6, 'out', hips_at=V(0, 0.02 * leg, 0.01 * leg), spine=V(-12, 0, b.yaw(6)), head=V(-22, 0, 0),
          cape=V(12, 0, 0), **w.swung(28, 0.0, 0.0), **feet(b, None, step))
    k.key(10, 'in', hips_at=V(0, -0.06 * leg, -0.13 * leg), spine=V(16, 0, b.yaw(-4)), head=V(-4, 0, 0),
          cape=V(-6, 0, 0), **w.swung(-14, 0.03, 0.02), **feet(b, None, planted))
    k.key(13, 'out', hips_at=V(0, -0.05 * leg, -0.11 * leg), spine=V(20, 0, b.yaw(-6)), head=V(-14, 0, 0),
          cape=V(10, 0, 0), **w.swung(-18, 0.03, 0.02))
    for i, f in enumerate(range(16, 35, 3)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 7
        k.key(f, spine=V(19 + 3 * s * fade, 2 * s * fade, b.yaw(-6)), head=V(-14 + 2 * s * fade, 0, 2 * s * fade),
              cape=V(10 + 3 * s * fade, 0, 0), **w.swung(-18 + 3 * s * fade, 0.03, 0.02))
    k.key(42, 'smooth', hips_at=V(0, -0.04 * leg, -0.07 * leg), spine=V(14, 0, b.yaw(-6)), head=V(-2, 0, 0),
          cape=V(2, 0, 0), **w.swung(-8, 0.0, 0.0))
    k.key(58, 'out', hips_at=V(0, -0.045 * leg, -0.09 * leg), spine=V(18, 0, b.yaw(-8)), head=V(0, 0, 0),
          cape=V(-2, 0, 0), **w.swung(-8, 0.0, 0.0))
    k.key(n, hips_at=V(0, -0.045 * leg, -0.09 * leg), spine=V(18, 0, b.yaw(-8)), head=V(0, 0, 0), cape=V(0, 0, 0),
          **w.swung(-8, 0.005, 0.0))
    pose = kept(rig, k, ROOM)  # the bow hand kept in the hex, as fit() keeps it, before the string follows it
    s_keys = Keys().key(0, s=0.0).key(44, s=0.0).key(58, 'smooth', s=-0.12).key(n, s=-0.14)

    def eased(f):
        ch = pose(f)
        s = s_keys.value('s', f)
        w.strung(ch, s, nocked=True)
        ch.update(w.on_string(ch, s))
        return ch

    return Clip(n, eased)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, bow=BOW)
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = {'idle': fitted(stalk_idle, None)['idle'], 'victory': finish_victory}

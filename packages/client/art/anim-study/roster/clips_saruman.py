"""Saruman's options in the roster study (README.md here).

A, Berserker: the wizard's battle stance of Gandalf's A (clips_gandalf.py), the palantir held out
before him like a shield; a roar with the staff and the palantir flung wide, the staff slammed twice
on the ground before him, and raised high.
B, In character (The White Hand): he bows his head into the palantir held up before his face, then
looks up and sweeps the staff across the field, choosing his prey; the palantir and the staff raised
high together, the staff planted with a crack, and he draws himself up, turned half away, chin up in
disdain.

Wrapped as units/saruman.py wraps his clips: his beard hangs (hanging()), his robe hangs plumb
(robed()), the staff is his to move (fit()'s `free`), kept in the hex and out of the ground.
"""

import math

from clips import Body, Keys, Pole, frames_for, wave
from rig import Clip, V

from clips_gandalf import (
    berserker_staff_idle,
    berserker_staff_victory,
    off_hand,
    staff,
    wizard,
)

# The palantir in its cup, upright as it rests: held out before him, flung wide, drawn in to the chest
# as the staff comes down, and before him at the end.
ORB = {
    'guard': ((0.05, -0.75, -0.2), None, (0.8, 0.1, -0.6)),
    'wide': ((0.72, 0.0, 0.42), None, (0.6, 0.4, -0.7)),
    'gather': ((0.05, -0.5, -0.55), None, (0.8, 0.2, -0.4)),
    'braced': ((0.15, -0.45, -0.45), None, (0.8, 0.2, -0.4)),
    'end': ((0.3, -0.55, -0.15), None, (0.8, 0.2, -0.5)),
}


def berserker_idle(rig):
    return berserker_staff_idle(rig, others=ORB)


def berserker_victory(rig):
    return berserker_staff_victory(rig, others=ORB)


def white_hand_idle(rig, hand='r', seconds=3.2):
    """Half the loop bowed into the palantir held up before his face, the staff planted; then the head
    comes up, the palantir sinks to his chest and the staff is lifted and swept across the field from
    his right to his left, pointing out his prey, the body turning after it; and set down again."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        gaze = 0.5 + 0.5 * math.cos(math.tau * u)  # 1 at the seam, 0 halfway
        point = 1.0 - gaze
        sweep = -math.cos(math.pi * min(max((u - 0.25) / 0.5, 0.0), 1.0))  # -1 to 1 across the middle
        ch = b.planted()
        ch['hips_at'] = V(0.03 * leg * sweep * point, 0, -0.04 * leg + 0.02 * leg * point)
        ch['hips'] = V(0, 0, b.yaw(8) * sweep * point)
        ch['spine'] = V(9 * gaze - 6 * point, 0, b.yaw(18) * sweep * point + 3 * wave(f, n, 2))
        ch['head'] = V(16 * gaze - 12 * point, 4 * gaze * wave(f, n, 2, 0.1), b.yaw(14) * sweep * point)
        ch.update(staff(b, p, 0.1 * point, -0.25 * point, 0.55 * point, 30 * point, 45 * sweep * point, 6 * point))
        ch.update(off_hand(b, -0.08 + 0.18 * point, -0.65 + 0.05 * point, 0.55 - 0.75 * point, None, (0.8, 0.0, -0.6)))
        return ch

    return Clip(n, pose, loop=True)


def white_hand_victory(rig, hand='r', seconds=2.8):
    """Gathered over the palantir, then the palantir and the staff raised high together, the head
    thrown back; the staff brought down and planted with a crack, the palantir drawn to his chest; then
    he draws himself up, turned half away from the fallen, chin up, looking down on them."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(8, hips_at=V(0, 0, -0.08 * leg), spine=V(12, 0, 0), head=V(14, 0, 0), **staff(b, p, -0.05, -0.05, 0.15, 3),
          **off_hand(b, -0.05, -0.6, -0.35, None, (0.8, 0.1, -0.6)))
    k.key(17, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0),
          **staff(b, p, 0.4, -0.05, 1.15, -4, 0, 14), **off_hand(b, 0.3, -0.2, 1.0, None, (0.9, 0.2, -0.3)))
    k.key(27, hips_at=V(0, 0, 0.025 * leg), spine=V(-12, 0, 0), head=V(-24, 0, 0),
          **staff(b, p, 0.42, -0.05, 1.18, -4, 0, 15), **off_hand(b, 0.32, -0.2, 1.02, None))
    k.key(35, 'in', hips_at=V(0, -0.02 * leg, -0.1 * leg), spine=V(14, 0, b.yaw(-4)), head=V(-6, 0, 0),
          **p.planted(), **off_hand(b, 0.0, -0.6, -0.3, None, (0.8, 0.1, -0.6)))
    k.key(41, 'out', hips_at=V(0, 0, -0.06 * leg), spine=V(8, 0, b.yaw(-4)))
    k.key(52, hips_at=V(0, 0, 0.0), hips=V(0, 0, b.yaw(24)), spine=V(-10, 0, b.yaw(18)), head=V(-20, 6, b.yaw(16)),
          **off_hand(b, 0.05, -0.55, -0.15, None))
    k.key(n, hips_at=V(0, 0, -0.005 * leg), hips=V(0, 0, b.yaw(26)), spine=V(-9, 0, b.yaw(19)),
          head=V(-19, 6, b.yaw(18)), **off_hand(b, 0.05, -0.55, -0.13, None))
    return Clip(n, k)


A = wizard(berserker_idle, berserker_victory)
B = wizard(white_hand_idle, white_hand_victory)

OPTIONS = {
    'a': {'idle': A['idle'], 'victory': A['victory']},
    'b': {'idle': B['idle'], 'victory': B['victory']},
}

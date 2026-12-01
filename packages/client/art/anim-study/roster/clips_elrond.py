"""Elrond's options in the roster study (README.md here).

A, Berserker: the battle stance of Gandalf's A (clips_gandalf.py) as the herald of Gil-galad: the
staff in his left hand raised like a weapon and his open right hand held up palm out to ward, light
on his toes; a roar with the staff and the hand flung wide, the staff slammed twice on the ground
before him, and raised high.
B, In character (Lord of Imladris): a lord's watch, the staff planted and the open hand held out
warding, swept slowly across the field as he turns after it; a deep bow, then the hand swept up from
his knee to high over his head in a blessing as he rises and the staff is lifted and struck down.

Wrapped as units/elrond.py wraps his clips: his robe hangs plumb (robed()); the staff, in his left
hand, is his to move in A and in B's victory (fit()'s `free`), and planted in B's idle.
"""

import math

from clips import Body, Keys, Pole, fit, frames_for, robed, wave
from rig import Clip, V

from clips_gandalf import berserker_staff_idle, berserker_staff_victory, off_hand, staff

HAND = 'l'  # the staff's; the right hand is open

# His open hand, which stands raised with the palm to the front: held out to ward, flung wide, drawn
# in as he gathers, back as the staff comes down, and raised in blessing at the end.
PALM = {
    'guard': ((0.12, -0.55, 0.25), None, (0.8, 0.1, -0.6)),
    'wide': ((0.75, 0.05, 0.5), None, (0.6, 0.4, -0.7)),
    'gather': ((0.15, -0.45, -0.35), None, (0.8, 0.2, -0.4)),
    'braced': ((0.35, -0.4, -0.15), None, (0.8, 0.2, -0.4)),
    'end': ((0.35, -0.3, 0.45), None, (0.8, 0.2, -0.5)),
}


def berserker_idle(rig):
    return berserker_staff_idle(rig, hand=HAND, others=PALM, low=0.1, out=14.0, grip=(0.1, -0.4, 0.25))


def berserker_victory(rig):
    return berserker_staff_victory(rig, hand=HAND, others=PALM, flung=12.0)


def lord_idle(rig, hand=HAND, seconds=3.0):
    """The staff planted, the open hand held out palm first to ward, swept slowly across the field from
    his right to his left and back, the body turning after it and the weight shifting, the head
    leading; at each end of the sweep the palm is thrust out, as if to hold back what comes."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        across = math.cos(math.tau * u)  # 1: out on his right; -1: across to his left
        push = math.cos(math.tau * u) ** 8  # at each end of the sweep
        ch = b.planted()
        ch['hips_at'] = V(-0.05 * leg * across, -0.015 * leg * push, -0.05 * leg)
        ch['hips'] = V(2, 2.5 * across, -10 * across)
        ch['spine'] = V(6 + 3 * push, 3 * across, -16 * across)
        ch['head'] = V(-4, 0, -14 * across + 4 * wave(f, n, 2, 0.15))
        x = 0.25 + 0.3 * across
        ch.update(off_hand(b, x, -0.65 - 0.12 * push, 0.12 + 0.08 * wave(f, n, 2), None, (0.8, 0.1, -0.6)))
        return ch

    return Clip(n, pose, loop=True)


def lord_victory(rig, hand=HAND, seconds=2.6):
    """A deep bow, the open hand drawn to his breast and the staff held close; then the hand swept out
    and up from beside his knee, across the front to high over his head in a blessing as he rises, the
    staff lifted with it and struck down on the ground as the hand reaches the top, the head up; held."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    # The bow, the hand to his breast.
    k.key(12, hips_at=V(0, 0.03 * leg, -0.08 * leg), hips=V(10, 0, 0), spine=V(24, 0, 0), head=V(14, 0, 0),
          **off_hand(b, -0.35, -0.5, -0.35, None, (0.8, 0.1, -0.5)), **staff(b, p, -0.04, 0.0, 0.0, 4))
    k.key(18, hips_at=V(0, 0.03 * leg, -0.08 * leg), hips=V(10, 0, 0), spine=V(25, 0, 0), head=V(16, 0, 0))
    # The sweep up: low by his knee, out in front, high overhead; the staff rising with it.
    k.key(25, 'in', hips_at=V(0, 0, -0.06 * leg), hips=V(4, 0, 0), spine=V(10, 0, 0), head=V(2, 0, 0),
          **off_hand(b, 0.45, -0.45, -0.7, None, (0.8, 0.2, -0.4)), **staff(b, p, 0.0, -0.05, 0.35, 0))
    k.key(32, hips_at=V(0, 0, 0.0), hips=V(0, 0, 0), spine=V(-6, 0, 0), head=V(-10, 0, 0),
          **off_hand(b, 0.4, -0.7, 0.2, None, (0.8, 0.1, -0.6)), **staff(b, p, 0.05, -0.08, 0.6, -3))
    k.key(39, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-12, 0, 0), head=V(-20, 0, 0),
          **off_hand(b, 0.3, -0.25, 1.0, None, (0.9, 0.2, -0.3)), **staff(b, p, 0.05, -0.08, 0.75, -4))
    # The staff struck down as the hand reaches the top.
    k.key(43, 'in', hips_at=V(0, 0, -0.03 * leg), spine=V(-8, 0, 0), head=V(-16, 0, 0), **p.planted())
    k.key(49, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-10, 0, 0), head=V(-18, 0, 0),
          **off_hand(b, 0.32, -0.25, 0.97, None))
    k.key(n, hips_at=V(0, 0, 0.0), spine=V(-9, 0, 0), head=V(-16, 0, 0), **off_hand(b, 0.32, -0.25, 0.96, None))
    return Clip(n, k)


A = robed(fit({'idle': berserker_idle, 'victory': berserker_victory}, pole=HAND, free=('idle', 'victory')))
B = robed(fit({'idle': lord_idle, 'victory': lord_victory}, pole=HAND, free=('victory',)))

OPTIONS = {
    'a': {'idle': A['idle'], 'victory': A['victory']},
    'b': {'idle': B['idle'], 'victory': B['victory']},
}

"""Radagast's options in the roster study (README.md here).

A, Berserker: the wizard's battle stance of Gandalf's A (clips_gandalf.py), the staff in his left hand
and the bird on his right fist held out at the foe like a falconer's, ready to loose; a roar with the
staff and the bird flung wide, the staff slammed twice on the ground before him, and raised high.
B, In character (Bird-tongue): twitchy and birdlike, hopping from foot to foot, pecking and cocking
his head, chattering to the bird on his fist as he rocks on the staff; a jig, hopping from foot to
foot with the staff waved overhead, the bird tossed up off his fist and caught again, and a grin with
the staff and the bird held up.

Wrapped as units/radagast.py wraps his clips: his robe hangs plumb (robed()), the staff, in his left
hand, is his to move (fit()'s `free`), kept in the hex and out of the ground.
"""

import math

from clips import Body, Keys, Pole, degrees_of, frames_for, wave
from mathutils import Quaternion
from rig import Clip, V
from study_clips import bob, feet

from clips_gandalf import (
    berserker_staff_idle,
    berserker_staff_victory,
    off_hand,
    staff,
    wizard,
)

HAND = 'l'  # the staff's; the bird is on his right fist

# The bird on his fist: held out at the foe, flung wide, drawn in as the staff comes down, and up at
# the end, the fist upright as it rests so the bird stays on its feet.
BIRD = {
    'guard': ((0.12, -0.7, 0.05), None, (0.8, 0.1, -0.6)),
    'wide': ((0.72, 0.0, 0.42), None, (0.6, 0.4, -0.7)),
    'gather': ((0.3, -0.6, -0.4), None, (0.8, 0.2, -0.4)),
    'braced': ((0.4, -0.55, -0.3), None, (0.8, 0.2, -0.4)),
    'end': ((0.35, -0.45, 0.25), None, (0.8, 0.2, -0.5)),
}


def berserker_idle(rig):
    return berserker_staff_idle(rig, hand=HAND, others=BIRD, out=8.0, grip=(0.18, -0.4, 0.22))


def berserker_victory(rig):
    return berserker_staff_victory(rig, hand=HAND, others=BIRD, flung=6.0)


def bird_up(rig, ch, fist, rise):
    """The bird lifted `rise` off the fist, upright in the model's frame, as the fist is posed in `ch`."""
    if rise <= 1e-4:
        return
    perch = rig.solve(ch)[f'hand_{fist}'].turn
    ch['bird_at'] = perch.inverted() @ V(0, 0, rise)


def chatter_idle(rig, hand=HAND, seconds=2.4):
    """Twitchy as a bird: hopping from foot to foot, the head cocked from side to side and pecking in
    quick nods, chattering to the bird on his fist held up by his face; the staff, planted, rocked from
    side to side as he hops."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    up = V(0, 0, 0.07 * leg)

    def pose(f):
        u = f / n
        hop_l = max(0.0, math.sin(math.tau * 2 * u)) ** 2  # the left foot up, twice a loop
        hop_r = max(0.0, -math.sin(math.tau * 2 * u)) ** 2
        peck = max(0.0, math.sin(math.tau * 4 * u)) ** 6  # quick, sharp nods
        cock = math.copysign(abs(math.sin(math.tau * u)) ** 0.4, math.sin(math.tau * u))  # snaps from side to side
        ch = feet(b, up * hop_l, up * hop_r)
        ch['hips_at'] = V(0.06 * leg * (hop_r - hop_l), 0, -0.06 * leg + 0.03 * leg * (hop_l + hop_r))
        ch['hips'] = V(0, 6 * (hop_r - hop_l), 4 * wave(f, n, 1))
        ch['spine'] = V(8 + 4 * peck, -5 * (hop_r - hop_l), 6 * wave(f, n, 1, 0.1))
        ch['head'] = V(-4 + 18 * peck, 16 * cock, b.yaw(-12) + 10 * wave(f, n, 2, 0.3))
        ch.update(p.leaning(p.butt, 3 + 5 * (hop_r - hop_l), V(1, 0, 0)))
        ch.update(off_hand(b, 0.18, -0.65 + 0.05 * peck, 0.35 + 0.08 * bob(f, n, 4, 0.2), None, (0.8, 0.0, -0.6)))
        bird_up(rig, ch, off, 0.03 * max(0.0, math.sin(math.tau * 4 * u + 1.2)) ** 4)
        return ch

    return Clip(n, pose, loop=True)


def jig_victory(rig, hand=HAND, seconds=2.8):
    """A jig: four hops from foot to foot, the staff waved round overhead and the bird tossed up off
    his fist and caught again; then a last hop and a grin, the staff held up high and the bird on his
    fist held up beside it, the head cocked."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    up = V(0, 0, 0.1 * leg)
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(6, hips_at=V(0, 0, -0.1 * leg), spine=V(12, 0, 0), head=V(4, 0, 0), **staff(b, p, -0.05, -0.1, 0.2, 2),
          **off_hand(b, 0.28, -0.6, -0.2, None, (0.8, 0.1, -0.6)))
    # Four hops, from foot to foot, the staff waved round overhead, the fist pumping.
    for i, f in enumerate(range(12, 49, 9)):
        s = 1 if i % 2 else -1  # +1: up on the left foot, the right kicked up
        turn = math.tau * i / 4
        k.key(f, 'out', **feet(b, up if s < 0 else None, up if s > 0 else None),
              hips_at=V(-s * 0.05 * leg, 0, 0.01 * leg), hips=V(0, -s * 6, s * 8), spine=V(-6, s * 8, -s * 6),
              head=V(-12, -s * 14, s * 10),
              **staff(b, p, 0.25 + 0.1 * math.cos(turn), -0.1 + 0.1 * math.sin(turn), 0.95, -8 + 6 * math.sin(turn), 0,
                      6 + 8 * math.cos(turn)),
              **off_hand(b, 0.4, -0.3, 0.55 if i % 2 else 0.2, None, (0.8, 0.2, -0.5)))
        k.key(f + 4, 'in', **feet(b), hips_at=V(0, 0, -0.07 * leg), spine=V(4, 0, 0), head=V(-4, s * 6, 0))
    k.key(56, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(0, 0, 0), **staff(b, p, 0.1, -0.1, 0.5, 0),
          **off_hand(b, 0.2, -0.45, -0.05, None))
    k.key(63, 'out', **feet(b, up, up), hips_at=V(0, 0, 0.04 * leg), spine=V(-10, 0, 0), head=V(-16, 14, 0),
          **staff(b, p, 0.25, -0.05, 1.1, -4, 0, 6), **off_hand(b, 0.4, -0.3, 0.6, None, (0.9, 0.2, -0.3)))
    k.key(68, 'in', **feet(b), hips_at=V(0, 0, -0.04 * leg), spine=V(-6, 0, 0))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-8, 0, 0), head=V(-14, 16, b.yaw(-6)),
          **staff(b, p, 0.25, -0.05, 1.05, -3, 0, 6), **off_hand(b, 0.4, -0.3, 0.55, None))
    # The bird tossed up off the fist as it is pumped up, and caught again.
    toss = Keys()
    toss.key(0, rise=0.0, spin=0.0)
    for f in (18, 36):
        toss.key(f - 2, rise=0.0, spin=0.0)
        toss.key(f + 3, 'out', rise=0.28, spin=0.5)
        toss.key(f + 8, 'in', rise=0.0, spin=1.0)
    toss.key(n, rise=0.0, spin=1.0)

    def pose(f):
        ch = k(f)
        rise = toss.value('rise', f)
        if rise > 1e-4:
            perch = rig.solve(ch)[f'hand_{off}'].turn
            back = perch.inverted()
            ch['bird_at'] = back @ V(0, 0, rise)
            ch['bird'] = degrees_of(back @ _spun(toss.value('spin', f)) @ perch)
        return ch

    return Clip(n, pose)


def _spun(u):
    """A turn of u of the way round about the upright: the bird spins once as it is tossed."""
    return Quaternion((0, 0, 1), math.tau * u)


A = wizard(berserker_idle, berserker_victory, pole=HAND, beard=False)
B = wizard(chatter_idle, jig_victory, pole=HAND, beard=False)

OPTIONS = {
    'a': {'idle': A['idle'], 'victory': A['victory']},
    'b': {'idle': B['idle'], 'victory': B['victory']},
}

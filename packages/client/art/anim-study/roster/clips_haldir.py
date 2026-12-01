"""Haldir's options in the roster study (README.md here).

A is the archers' Berserker (clips_faramir.py): the low, wide crouch and the bounce, the bow up
before him and an arrow on the string, the draw tugged with each bounce; the roar with the arms flung wide, then
the bow thrust up twice and held high.

B is the march-warden's watch: tall and stern, the great bow lifted from a level aim to a high volley
and lowered again, the draw deepened at the top and the body leaning back into it, the gaze sweeping
the field; winning, he holds the bow out level before him and bows his head over it, then sweeps it
up and holds it level over his head, the cloak streaming.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. The bow is in the left hand.
"""

from clips import Body, Bow, Keys, frames_for, wave
from clips_faramir import arrow_way, at_draw, berserker_bow_idle, berserker_bow_victory, level, won
from rig import Clip, V
from study_clips import bob


def volley_idle(rig, seconds=3.0, draw=0.15):
    """Tall and watchful: the bow lifted from a level aim to a high volley over a beat, the draw
    deepened and held at the top with the body leaning back into it, then lowered again, the gaze
    sweeping from one side of the field to the other as it goes; the cloak lifts as he leans back."""
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    lift = Keys().key(0, u=0.0).key(round(0.38 * n), 'in', u=1.0).key(round(0.6 * n), u=1.0).key(n, 'smooth', u=0.0)

    def pose(f):
        u = lift.value('u', f)
        look = wave(f, n, 1, 0.1)
        breath = wave(f, n, 3)
        ch = b.planted()
        ch['hips_at'] = V(-0.03 * leg * u, 0.02 * leg * u, -0.04 * leg + 0.02 * leg * u)
        ch['hips'] = V(-3 * u, 2.0 * u, 10.0 * look)
        ch['spine'] = V(6 - 14 * u - 1.5 * breath, -3.0 * u, 12.0 * look)
        ch['head'] = V(-2 - 6 * u, 0, 14.0 * wave(f, n, 1, 0.22))
        ch['cape'] = V(4 + 6 * u + 2 * breath, 0, 0)
        ch.update(w.swung(-14 + 22 * u + 2 * breath, 0.02))
        return ch

    return Clip(n, pose, loop=True), lambda f: draw - (draw + 0.1) * lift.value('u', f) + 0.05 * (bob(f, n, 3) - 0.5)


def salute_victory(rig, seconds=2.6):
    """The string let down as he gathers; the bow brought round and held out level before him at arm's
    length, his head bowed over it, the arrow at his side; then swept up and held level over his head,
    chest out and looking up, the cloak streaming, and held."""
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    side = arrow_way(w, b, (0.05, 0.6, -0.6), b.wrist(draw, 0.12, 0.0, -0.7), (0.3, 0.8, -0.2))
    k = Keys(lag={'head': 2, 'cape': 3})
    k.key(0, **b.still())
    k.key(7, hips_at=V(0, 0, -0.06 * leg), spine=V(6, 0, 0), head=V(2, 0, 0), cape=V(-2, 0, 0),
          **w.swung(-22, 0.0, 0.04), **arrow_way(w, b, (0.2, -0.6, -0.7), b.wrist(draw, 0.12, -0.12, -0.3)))
    # Held out level before him, his head bowed over it.
    before = level(b, w, b.near(-0.35, -0.75, -0.15), 15.0, (0.7, 0.2, -0.7))
    k.key(18, 'out', hips_at=V(0, 0, -0.04 * leg), spine=V(14, 0, 0), head=V(22, 0, 0), cape=V(-6, 0, 0),
          **before, **side)
    k.key(30, hips_at=V(0, 0, -0.05 * leg), spine=V(16, 0, 0), head=V(26, 0, 0), cape=V(-4, 0, 0),
          **level(b, w, b.near(-0.35, -0.72, -0.2), 15.0, (0.7, 0.2, -0.7)))
    # Swept up over his head, held level.
    k.key(36, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(6, 0, 0), cape=V(-2, 0, 0),
          **level(b, w, b.near(-0.3, -0.5, 0.2), 30.0, (0.8, 0.2, -0.5)))
    overhead = level(b, w, b.near(-0.35, -0.1, 0.98), 10.0, (0.9, 0.2, -0.3))
    k.key(44, 'out', hips_at=V(0, 0, 0.02 * leg), spine=V(-12, 0, 0), head=V(-22, 0, 0), cape=V(18, 0, 0),
          **overhead, **arrow_way(w, b, (0.05, 0.6, -0.6), b.wrist(draw, 0.15, 0.0, -0.7), (0.3, 0.8, -0.2)))
    k.key(54, hips_at=V(0, 0, -0.01 * leg), spine=V(-9, 0, 0), head=V(-16, 0, 0), cape=V(8, 0, 0),
          **level(b, w, b.near(-0.35, -0.1, 0.94), 10.0, (0.9, 0.2, -0.3)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-9, 0, 0), head=V(-16, 0, 0), cape=V(4, 0, 0))
    return Clip(n, k)


OPTIONS = {
    'a': {'idle': at_draw(lambda rig: berserker_bow_idle(rig, draw=0.2, pulse=0.2, raise_=-10.0)),
          'victory': won(berserker_bow_victory, clench=(0.35, -0.2, 0.0))},
    'b': {'idle': at_draw(volley_idle), 'victory': won(salute_victory)},
}

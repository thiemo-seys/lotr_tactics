"""Lurtz's options in the roster study (README.md here): the first of the Uruk-hai, upright and
heavy, at the draw with a great black bow in his left hand, drawn to his jaw (units/lurtz.py).

A, Berserker: Gimli's Berserker carried over to the bow: the low, wide crouch bouncing on his toes,
the drawn bow swinging from foe to foe; the roar with the arms flung wide and shaking, then the bow
brandished at the foe twice and held aloft.

B, In character: the hunter who shot Boromir. A slow, heavy stalk, his weight rolling from foot to
foot and his shoulders heaving with snarling breaths, the drawn bow tracking one foe across the field;
then, still at the draw, he rears back with the bow flung up and stamps forward into a bellow over
the fallen foe, the drawn bow swung down at it,
and the draw pulled deeper, slow and deliberate, aimed down at it to finish it, held.

His idles are fitted as his shipped clips are (fit(bow='l')): the drawing hand stays on the string
wherever the bow goes. A's victory lets the string down and keeps the arrow in his fingers, as
fit(bow=...) does; B's keeps the drawing hand on the string all through, and draws it deeper.
"""

import math

from clips import ROOM, Body, Bow, Keys, fit, frames_for, kept, turned, wave
from rig import Clip, V, aligning
from study_clips import bob, feet

BOW = 'l'


def held_up(b, w, out, height, lean, ahead=0.0):
    """The bow held up at arm's length, upright on its string's line, its face out to its side (as the
    library's `aloft`), `ahead` of the shoulder (a share of the arm, forward when positive)."""
    up = turned(V(0, 0, 1), (0, b.yaw(-lean), 0))
    face = b.out(1, 0, 0)
    face = (face - face.dot(up) * up).normalized()
    return b.arm(BOW, b.near(out, -ahead, height), aligning(w.chord, w.aim, up, face), (0.9, 0.3, -0.3))


def pointing(w, b, x, y, z):
    """The drawing hand's turn that points the arrow in its fingers along (x outwards, y, z)."""
    return w.aim.rotation_difference(b.out(x, y, z, w.draw).normalized())


# A, Berserker ------------------------------------------------------------------------------------


def berserker_idle(rig, seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in over the drawn bow, which
    swings from foe to foe as his chest turns and bobs with each bounce; the head darting."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.045

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.14 * leg + 0.045 * leg * hop)
        ch['hips'] = V(4, 0, 6.0 * wave(f, n, 1))
        ch['spine'] = V(10 - 3.0 * hop, 2.0 * wave(f, n, 1), -9.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-10 + 2.0 * hop, 0, 10.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-6 + 4.0 * hop, 0, 0)
        ch.update(w.swung(4.0 * wave(f, n, 2, 0.25) - 3.0 * hop, 0.03 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, seconds=2.2):
    """A crouch as the string is let down, then a roar: the bow and the arrow hand flung wide and high,
    head thrown back and the body shaking with it; then the bow brandished at the foe twice, thrust up
    and out before him, and held aloft as he roars again."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    d = w.draw
    flung = b.arm(d, b.near(0.55, 0.0, 0.5, d), pointing(w, b, 0.15, 0.1, 1.0), (0.5, 0.4, -0.7))
    wide = {**held_up(b, w, 0.6, 0.45, -6), **flung}
    fist = b.arm(d, b.wrist(d, 0.25, -0.1, -0.3), pointing(w, b, 0.2, -0.25, 1.0), (0.7, 0.4, -0.6))
    cocked = held_up(b, w, 0.6, 0.8, -4, ahead=-0.05)
    thrust = held_up(b, w, 0.3, 0.5, 18, ahead=0.45)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.14 * leg), spine=V(12, 0, 0), head=V(2, 0, 0), cape=V(-6, 0, 0),
          **w.swung(-25, 0.0, 0.03),
          **b.arm(d, b.wrist(d, 0.15, -0.05, -0.25), w.aim.rotation_difference(V(0.75, -0.43, -0.5).normalized()),
                  (0.7, 0.4, -0.6)))
    k.key(11, **b.arm(d, b.near(0.35, -0.3, 0.0, d), pointing(w, b, 0.2, -0.6, 0.75), (0.5, 0.4, -0.7)))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0), **flung)
    k.key(41, hips_at=V(0, 0, -0.07 * leg), spine=V(2, 0, b.yaw(6)), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **cocked, **fist)
    k.key(45, 'in', hips_at=V(0, 0, -0.04 * leg), spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), **thrust)
    k.key(50, 'out', spine=V(2, 0, b.yaw(6)), head=V(-4, 0, 0), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), **thrust)
    k.key(60, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-10, 0, 0), head=V(-22, 0, 0), cape=V(12, 0, 0),
          **held_up(b, w, 0.7, 0.72, 12))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-8, 0, 0), head=V(-18, 0, 0), cape=V(6, 0, 0),
          **held_up(b, w, 0.7, 0.7, 10))
    return Clip(n, k)


# B, In character: the hunter ----------------------------------------------------------------------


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


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': {'idle': fitted(stalk_idle, None)['idle'], 'victory': finish_victory},
}

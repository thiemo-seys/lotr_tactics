"""Gorbag's options in the roster study (README.md here): an Orc archer of Minas Morgul, at the draw
with a short horn bow in his left hand, drawn to under his chin (units/gorbag.py).

A, Berserker: Gimli's Berserker carried over to the bow: the low, wide crouch bouncing on his toes,
the drawn bow swinging from foe to foe; the roar with the arms flung wide and shaking, then the bow
brandished at the foe twice and held aloft.

B, In character: a jeering Orc: a bow-legged waddle from foot to foot, the drawn bow snapping from
one target to the next and his head bobbing in a cackle; then the arrow jabbed at the fallen foe
twice, his fist with it beaten on his chest, a cackle with the bow shaken over his head, and a leer
down at the foe, the arrow pointed at it.

Both are fitted as his shipped clips are (fit(bow='l', between=True)): in idle the drawing hand stays
on the string wherever the bow goes; in victory the string is let down and the arrow stays in his
fingers.
"""

import math

from clips import Body, Bow, Keys, fit, frames_for, turned, wave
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


# A, Berserker ------------------------------------------------------------------------------------


def berserker_idle(rig, seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in over the drawn bow, which
    swings from foe to foe as his chest turns and bobs with each bounce; the head darting."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.04

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.13 * leg + 0.04 * leg * hop)
        ch['hips'] = V(3, 0, 6.0 * wave(f, n, 1))
        ch['spine'] = V(6 - 3.0 * hop, 2.0 * wave(f, n, 1), -9.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-10 + 2.0 * hop, 0, 10.0 * wave(f, n, 2, 0.2))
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
    up_out = w.aim.rotation_difference(b.out(0.15, 0.1, 1.0, d).normalized())  # the arrow pointing up and out
    down_out = w.aim.rotation_difference(b.out(0.2, -0.25, 1.0, d).normalized())
    flung = b.arm(d, b.near(0.55, 0.0, 0.5, d), up_out, (0.5, 0.4, -0.7))
    wide = {**held_up(b, w, 0.75, 0.45, -10), **flung}
    fist = b.arm(d, b.wrist(d, 0.25, -0.1, -0.3), down_out, (0.7, 0.4, -0.6))
    cocked = held_up(b, w, 0.45, 0.85, 6, ahead=-0.2)
    thrust = held_up(b, w, 0.35, 0.45, 25, ahead=0.65)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.14 * leg), spine=V(12, 0, 0), head=V(2, 0, 0), **w.swung(-25, 0.0, 0.03),
          **b.arm(d, b.wrist(d, 0.15, -0.05, -0.25), w.aim.rotation_difference(V(0.75, -0.43, -0.5).normalized()),
                  (0.7, 0.4, -0.6)))
    k.key(11, **b.arm(d, b.near(0.35, -0.3, 0.0, d), w.aim.rotation_difference(b.out(0.2, -0.6, 0.75, d).normalized()),
                      (0.5, 0.4, -0.7)))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s),
              **flung)
    k.key(41, hips_at=V(0, 0, -0.07 * leg), spine=V(2, 0, b.yaw(6)), head=V(-4, 0, 0), **cocked, **fist)
    k.key(45, 'in', hips_at=V(0, 0, -0.04 * leg), spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), **thrust)
    k.key(50, 'out', spine=V(2, 0, b.yaw(6)), head=V(-4, 0, 0), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), **thrust)
    k.key(60, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-10, 0, 0), head=V(-22, 0, 0),
          **held_up(b, w, 0.7, 0.75, 12))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-8, 0, 0), head=V(-18, 0, 0), **held_up(b, w, 0.7, 0.72, 10))
    return Clip(n, k)


# B, In character: the jeer ------------------------------------------------------------------------


def snap(u, turns=2, sharp=5.0):
    """-1 to 1 over a loop, held one way, then snapped to the other, `turns` times each way."""
    return math.tanh(sharp * math.sin(math.tau * turns * u)) / math.tanh(sharp)


def jeer_idle(rig, seconds=2.4):
    """A bow-legged waddle from foot to foot, a heel lifting with each, the drawn bow snapping from one
    target to the next as the chest turns, his head thrust forward and bobbing in a cackle twice a loop."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        rock = wave(f, n, 2)  # weight to his left on the rise
        lift_l = 0.035 * max(0.0, -rock) ** 2  # the foot the weight is off lifts
        lift_r = 0.035 * max(0.0, rock) ** 2
        cackle = sum(bob(f, n, 1, p) ** 6 for p in (0.0, 0.5))  # a burst at either end of the waddle
        shake = math.sin(math.tau * 12 * f / n) * cackle
        ch = feet(b, V(0.02, 0, lift_l), V(-0.02, 0, lift_r))
        ch['hips_at'] = V(0.05 * leg * rock, 0, -0.1 * leg + 0.02 * leg * abs(rock))
        ch['hips'] = V(2, -7.0 * rock, 4.0 * wave(f, n, 1))
        ch['spine'] = V(4 + 3.0 * cackle, 8.0 * rock, -10.0 * snap(f / n + 0.12))
        ch['head'] = V(-8 + 7.0 * shake, -4.0 * rock, 8.0 * snap(f / n + 0.06) + 3.0 * shake)
        ch.update(w.swung(3.0 * wave(f, n, 2, 0.3) + 2.0 * shake))
        return ch

    return Clip(n, pose, loop=True)


def jeer_victory(rig, seconds=2.6):
    """The bow dropped to his side as he leans in over the fallen foe and jabs the arrow at it twice,
    jeering; then his fist, the arrow in it, beaten twice on his chest; a cackle, head back and the
    bow shaken over his head; and he leans in again, leering, the arrow pointed down at the foe."""
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    d = w.draw
    low = {**w.swung(-35, 0.0, 0.05)}
    jab_back = b.arm(d, b.near(0.5, -0.15, -0.3, d), None, (0.8, 0.3, -0.5))
    at_foe = w.aim.rotation_difference(V(0.15, -0.8, -0.55).normalized())  # the arrow pointed down at the foe
    jab = b.arm(d, b.near(0.0, -0.5, -0.18, d), at_foe, (0.8, 0.3, -0.5))
    point = b.arm(d, b.near(0.05, -0.45, -0.25, d), at_foe, (0.8, 0.3, -0.5))
    chest_off = b.arm(d, b.near(0.35, -0.55, -0.25, d), None, (0.8, 0.3, -0.5))
    chest_on = b.arm(d, b.near(-0.3, -0.37, -0.42, d), None, (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(3, **b.arm(d, b.wrist(d, 0.22, -0.05, -0.05)))
    k.key(6, hips_at=V(0, 0, -0.08 * leg), spine=V(8, 0, b.yaw(-4)), head=V(-6, 0, 0), **low, **jab_back)
    k.key(10, 'in', hips_at=V(0, -0.02 * leg, -0.11 * leg), spine=V(16, 0, b.yaw(-10)), head=V(-14, 0, 6), **jab)
    k.key(14, 'out', spine=V(10, 0, b.yaw(-4)), head=V(-8, 0, -4), **jab_back)
    k.key(6, **{f'hand_{d}_aim': b.rest[f'hand_{d}_aim']})
    k.key(18, 'in', spine=V(16, 0, b.yaw(-10)), head=V(-14, 0, 6), **jab)
    k.key(24, 'out', hips_at=V(0, 0, -0.05 * leg), spine=V(-4, 0, 0), head=V(-12, 0, 0), **chest_off,
          **{f'hand_{d}_aim': b.rest[f'hand_{d}_aim']})
    k.key(28, 'in', spine=V(-8, 0, 0), head=V(-16, 0, 0), **chest_on)
    k.key(32, 'out', spine=V(-4, 0, 0), head=V(-12, 0, 0), **chest_off)
    k.key(36, 'in', spine=V(-8, 0, 0), head=V(-16, 0, 0), **chest_on, **low)
    k.key(44, 'out', hips_at=V(0, 0, -0.03 * leg), spine=V(-12, 0, 0), head=V(-26, 0, 0),
          **held_up(b, w, 0.35, 0.85, 20), **b.arm(d, b.wrist(d, 0.0, 0.02, -0.25), w.aim.rotation_difference(V(-0.3, -0.3, -0.9).normalized()),
                 (0.8, 0.3, -0.5)))
    for i, f in enumerate(range(47, 66, 3)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 7
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s * fade) * leg), spine=V(-12 + 3 * s * fade, 3 * s * fade, 0),
              head=V(-26 + 6 * s * fade, 0, 4 * s * fade),
              **held_up(b, w, 0.35 + 0.08 * s * fade, 0.85, 20 + 12 * s * fade))
    k.key(n - 6, 'out', hips_at=V(0, -0.02 * leg, -0.08 * leg), spine=V(16, 0, b.yaw(-8)), head=V(-18, 0, 6),
          **w.swung(-30, 0.0, 0.04), **point)
    k.key(n, hips_at=V(0, -0.02 * leg, -0.07 * leg), spine=V(14, 0, b.yaw(-8)), head=V(-16, 0, 5))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, bow=BOW, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': fitted(jeer_idle, jeer_victory),
}

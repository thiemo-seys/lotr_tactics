"""Gorbag's idle and victory, "Jeer" (../README.md, Idle and victory).

- idle: A bow-legged waddle from foot to foot, the drawn bow snapping from one target to the next,
  his head bobbing in a cackle.
- victory: He leans in and jabs the arrow at the fallen foe twice, beats his chest with it, cackles
  with the bow shaken over his head, then leers down at the foe, the arrow pointed at it.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Bow, Keys, fit, frames_for, turned, wave
from rig import Clip, V, aligning
from character.common import bob, feet


BOW = 'l'


def held_up(b, w, out, height, lean, ahead=0.0):
    """The bow held up at arm's length, upright on its string's line, its face out to its side (as the
    library's `aloft`), `ahead` of the shoulder (a share of the arm, forward when positive)."""
    up = turned(V(0, 0, 1), (0, b.yaw(-lean), 0))
    face = b.out(1, 0, 0)
    face = (face - face.dot(up) * up).normalized()
    return b.arm(BOW, b.near(out, -ahead, height), aligning(w.chord, w.aim, up, face), (0.9, 0.3, -0.3))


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


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(jeer_idle, jeer_victory)

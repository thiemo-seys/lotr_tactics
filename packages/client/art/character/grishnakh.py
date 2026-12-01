"""Grishnákh's idle and victory, "Sneak" (../README.md, Idle and victory).

- idle: Low and creeping, weaving from side to side like a snake, his blades circling and flicking
  out in turn, his head darting about and lifting to sniff.
- victory: Gloating over the fallen foe, he whets the knife twice along the dagger, holds it up to
  admire it, and cackles, hunched and shaking, in a leering crouch.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, sweep_dir, wave
from rig import Clip, V
from character.common import bob, feet


HAND = 'r'


def dagger(b, x, y, z, theta=80.0, yaw=0.0, elbow=(0.9, 0.2, -0.4)):
    """The dagger hand at a point by its shoulder (Body.near()), its blade `theta` degrees from upright
    towards the front (arc()), turned `yaw` degrees in."""
    aim, face = arc(theta, b.side * -yaw)
    return b.arm(b.off, b.near(x, y, z, b.off), b.rig.aim(b.off, aim, face), elbow)


def creep_idle(rig, hand=HAND, seconds=2.4):
    """Low and creeping, weaving from side to side like a snake, a heel lifting as the weight leaves
    it; the blades circling and flicking out in turn, the head darting about and tipping up to sniff."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        weave = wave(f, n, 1)  # weight to his left on the rise
        sniff = bob(f, n, 1, 0.35) ** 8  # once a loop, a quick lift of the nose
        dart = math.tanh(4 * math.sin(math.tau * 2 * f / n + 0.6)) / math.tanh(4)
        ch = feet(b, V(0.04, 0, 0.03 * max(0.0, -weave) ** 2), V(-0.04, 0, 0.03 * max(0.0, weave) ** 2))
        ch['hips_at'] = V(0.08 * leg * weave, 0.02 * leg * wave(f, n, 2), -0.12 * leg + 0.02 * leg * wave(f, n, 2, 0.25))
        ch['hips'] = V(4, -6.0 * weave, 10.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(8 + 3.0 * wave(f, n, 2, 0.25), 9.0 * weave, -12.0 * wave(f, n, 1, 0.3))
        ch['head'] = V(-10 - 14.0 * sniff, -6.0 * weave, 16.0 * dart)
        ch['cape'] = V(-3 + 4.0 * wave(f, n, 2), -4.0 * weave, 0)
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        flick_r = bob(f, n, 2, 0.0) ** 4
        flick_l = bob(f, n, 2, 0.5) ** 4
        aim, face = arc(70 + 15 * s - 20 * flick_r, b.yaw(10))
        ch.update(b.arm(hand, b.near(0.25 + 0.06 * c, -0.45 - 0.2 * flick_r, -0.5 + 0.06 * s + 0.1 * flick_r),
                        b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4)))
        ch.update(dagger(b, 0.25 - 0.06 * c, -0.45 - 0.2 * flick_l, -0.5 - 0.06 * s + 0.1 * flick_l,
                         70 - 15 * s - 20 * flick_l, -10))
        return ch

    return Clip(n, pose, loop=True)


def gloat_victory(rig, hand=HAND, seconds=2.8):
    """Gloating over the fallen foe: the dagger held up before his chest and the knife whetted along
    it twice, long scraping strokes; then the knife held up before his eyes, his head cocked to admire
    it; and a hunched cackle that shakes his shoulders, which ends in a crooked, leering crouch, the
    knife still up and the dagger low."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hone = dagger(b, -0.15, -0.65, -0.2, 70, 60, (0.9, 0.0, -0.5))  # level across before his chest
    aim, face = sweep_dir(300, 10)  # the knife across in front of him, its point to his left
    near = b.arm(hand, b.near(0.15, -0.7, -0.05), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.4))
    aim, face = sweep_dir(310, 25)
    far = b.arm(hand, b.near(-0.25, -0.85, -0.12), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.4))
    admire = b.arm(hand, b.near(0.0, -0.7, 0.3), b.rig.aim(hand, *arc(-10, b.yaw(30))), (0.9, 0.0, -0.5))
    low = dagger(b, 0.3, -0.35, -0.75, 100, -10)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.1 * leg), spine=V(12, 0, b.yaw(6)), head=V(-8, 0, 0), **hone, **near)
    for start in (8, 22):
        k.key(start + 7, 'in', spine=V(14, 0, b.yaw(-6)), head=V(-10, 0, b.yaw(-8)), **far)
        k.key(start + 14, 'smooth', spine=V(12, 0, b.yaw(6)), head=V(-8, 0, 0), **near)
    k.key(44, 'out', hips_at=V(0, 0, -0.06 * leg), spine=V(2, 4, b.yaw(10)), head=V(-12, 14, b.yaw(-14)),
          cape=V(2, 0, 0), **admire, **low)
    k.key(52, hips_at=V(0, 0, -0.07 * leg), spine=V(4, 6, b.yaw(10)), head=V(-12, 18, b.yaw(-18)))
    for i, f in enumerate(range(56, 76, 3)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 7
        k.key(f, hips_at=V(0, 0, (-0.1 + 0.02 * s * fade) * leg), spine=V(18 + 5 * s * fade, 2 * s * fade, b.yaw(6)),
              head=V(-18 + 5 * s * fade, 4 * s * fade, b.yaw(-6)), cape=V(4 + 3 * s * fade, 0, 0))
    k.key(n, hips_at=V(0, 0, -0.1 * leg), spine=V(16, 0, b.yaw(6)), head=V(-16, 6, b.yaw(-6)), cape=V(2, 0, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(creep_idle, gloat_victory)

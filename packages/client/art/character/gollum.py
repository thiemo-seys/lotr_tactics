"""Gollum's idle and victory, "Precious" (../README.md, Idle and victory).

- idle: Sat up on his haunches, rubbing his hands together before his chest and rocking eagerly, his
  head bobbing and tipping as he gloats.
- victory: Two gleeful hops, arms flung out; then his hands clutched to his chest and a cackle, head
  thrown back, that shakes him.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, TOUCH, frames_for, grounded, pinned, wave
from rig import Clip, V
from character.common import bob, feet


def floored(rig, ch):
    """`ch` with each hand lifted, where it would reach under the ground, to rest its lowest point on
    it, in the frame the hand is given in."""
    for s in ('l', 'r'):
        if f'hand_{s}_at' not in ch:
            continue
        low = rig.lowest(ch, [f'hand_{s}'])
        if low < TOUCH:
            w = float(ch.get(f'hand_{s}_world', 0.0))
            lift = V(0, 0, TOUCH - low)
            if w < 1.0:  # in the chest's frame, which turns: move it as the model's frame would
                chest = rig.solve(ch)['spine'].turn
                lift = (1 - w) * (chest.inverted() @ lift) + w * lift
            ch[f'hand_{s}_at'] = ch[f'hand_{s}_at'] + lift
    return ch


def clutched(b, rub=0.0, lift=0.0):
    """Both hands together before his chest, in its frame, rubbing round each other by `rub` (a turn,
    0 to 1), raised `lift` of the arm's reach."""
    c, s = math.cos(math.tau * rub), math.sin(math.tau * rub)
    ch = {}
    for hand, sign in ((b.hand, 1), (b.off, -1)):
        r = 0.08 * sign
        ch.update(b.arm(hand, b.near(-0.3, -0.5 + r * c, -0.68 + lift + r * s, hand), b.tip(-30), (0.9, -0.2, -0.4),
                        world=0.0))
    return ch


def precious_idle(rig, hand='r', seconds=2.4):
    """His glee: sat up on his haunches, his hands together before his chest, rubbing round each other,
    rocking eagerly forward and back twice a loop, his head bobbing and tipping from side to side as
    he gloats, quick breaths."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        rock = wave(f, n, 2)
        tip = wave(f, n, 1, 0.2)
        ch = b.planted()
        ch['hips_at'] = V(0.015 * leg * wave(f, n, 1), 0.03 * leg - 0.02 * leg * rock,
                          0.03 * leg + 0.015 * leg * bob(f, n, 4))
        ch['hips'] = V(-8 + 4 * rock, -3 * tip, 0)
        ch['spine'] = V(-14 + 8 * rock + 1.5 * wave(f, n, 8), 4 * tip, 4 * wave(f, n, 1, 0.4))
        ch['head'] = V(4 - 10 * rock, 16 * tip, 10 * wave(f, n, 1, 0.45))
        ch.update(clutched(b, 3 * f / n, 0.05 * rock))
        return floored(rig, ch)

    return Clip(n, grounded(rig, pose), loop=True)


def glee_victory(rig, hand='r', paw='l', seconds=2.6):
    """His glee: two hops on all fours, springing up with his arms flung out; then the hands clutched
    to his chest, hunched over them; then a cackle, head thrown back and the body shaking with it;
    then hunched again, gloating, his head on one side, held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **pinned(rig, {}, paw), **{f'hand_{hand}_world': 0.0})
    k.key(5, hips_at=V(0, 0.02 * leg, -0.1 * leg), spine=V(10, 0, 0), head=V(8, 0, 0))
    flung = dict(**b.arm(hand, b.near(0.6, -0.3, 0.3), elbow=(0.6, 0.4, -0.6), world=0.0),
                 **b.arm(off, b.near(0.6, -0.3, 0.3, off), rig.rest[f'hand_{off}_aim'], (0.6, 0.4, -0.6), world=0.0))
    for start, yaw in ((5, 18), (19, -18)):
        up = V(0, 0, 0.16 * leg)
        k.key(start + 6, 'out', hips_at=V(0, -0.03 * leg, 0.22 * leg), hips=V(-10, 0, b.yaw(yaw)), spine=V(-20, 0, 0),
              head=V(-22, 0, b.yaw(-yaw / 2)), **feet(b, up, up), **flung)
        k.key(start + 12, 'in', hips_at=V(0, 0.0, -0.08 * leg), hips=V(4, 0, b.yaw(yaw / 3)), spine=V(8, 0, 0),
              head=V(6, 0, 0), **feet(b))
    hunched = {'hips_at': V(0, 0.02 * leg, 0.0), 'hips': V(-6, 0, 0), 'spine': V(-4, 0, 0), 'head': V(16, 0, 0)}
    k.key(37, **hunched, **clutched(b, 0.0, 0.1))
    k.key(43, 'out', hips_at=V(0, 0.04 * leg, 0.05 * leg), hips=V(-12, 0, 0), spine=V(-26, 0, 0), head=V(-30, 0, 0),
          **clutched(b, 0.25, 0.0))
    for i, f in enumerate(range(46, 61, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0.04 * leg, (0.05 + 0.015 * s) * leg), spine=V(-26 + 3 * s, 3 * s, 0),
              head=V(-30 + 6 * s, -3 * s, 4 * s), **clutched(b, 0.25 + 0.15 * (i + 1), 0.0))
    k.key(68, 'out', hips_at=V(0, 0.02 * leg, 0.01 * leg), hips=V(-6, 0, 0), spine=V(-8, 6, b.yaw(-6)),
          head=V(10, 18, b.yaw(10)), **clutched(b, 1.25, 0.1))
    k.key(n, spine=V(-9, 6, b.yaw(-6)), head=V(9, 20, b.yaw(12)))

    def pose(f):
        ch = k(f)
        return floored(rig, ch)

    return Clip(n, grounded(rig, pose))


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = {'idle': precious_idle, 'victory': glee_victory}

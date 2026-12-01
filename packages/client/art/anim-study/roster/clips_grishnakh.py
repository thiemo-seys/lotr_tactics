"""Grishnákh's options in the roster study (README.md here): a lanky, crooked Orc of Mordor, a long
knife in his right fist and a curved dagger in his left (units/grishnakh.py).

A, Berserker: Gimli's Berserker carried over to two blades: the low, wide crouch bouncing on his toes,
the knife cocked by his head and the dagger held out before him in place of a shield; the roar with
the arms flung wide that shakes him, then the knife beaten twice across the dagger, and raised.

B, In character: the sneak who would have the Ring off the hobbits. A low, creeping weave from side to
side, his blades circling and flicking and his head darting and sniffing about; then, gloating over
the fallen foe, the knife whetted twice along the dagger, held up before his eyes to admire, and a
hunched, shaking cackle.

Both are fitted as his shipped clips are (fit(between=True)).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, sweep_dir, wave
from rig import Clip, V
from study_clips import axe_up, bob, feet

HAND = 'r'


def dagger(b, x, y, z, theta=80.0, yaw=0.0, elbow=(0.9, 0.2, -0.4)):
    """The dagger hand at a point by its shoulder (Body.near()), its blade `theta` degrees from upright
    towards the front (arc()), turned `yaw` degrees in."""
    aim, face = arc(theta, b.side * -yaw)
    return b.arm(b.off, b.near(x, y, z, b.off), b.rig.aim(b.off, aim, face), elbow)


# A, Berserker ------------------------------------------------------------------------------------


def berserker_idle(rig, hand=HAND, seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in, the knife cocked by his
    head and circling, the dagger held out before him, point at the foe, the head darting."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.045

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.13 * leg + 0.04 * leg * hop)
        ch['hips'] = V(3, 0, 7.0 * wave(f, n, 1))
        ch['spine'] = V(6 - 3.0 * hop, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-12 + 2.0 * hop, 0, 14.0 * wave(f, n, 2, 0.2))
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        aim, face = arc(-35 + 8 * s)
        ch.update(b.arm(hand, b.near(0.3 + 0.05 * c, -0.3, 0.1 + 0.05 * s), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.4)))
        ch.update(dagger(b, 0.05 + 0.03 * s, -0.6, -0.35 + 0.04 * hop, 75 + 6 * c, 15))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand=HAND, seconds=2.2):
    """A crouch, then a roar: arms flung wide, both blades high, head thrown back and the body shaking
    with it; then the knife beaten twice across the dagger held up before him, and held high as he
    roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.55, -20, out=0.7), **dagger(b, 0.7, 0.0, 0.4, -15, 0, (0.6, 0.4, -0.7))}
    guard = dagger(b, -0.1, -0.6, -0.15, 30, 50)
    cocked = b.arm(hand, b.near(0.3, -0.15, 0.5), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
    aim, face = arc(85, b.yaw(-55))
    beat = b.arm(hand, b.near(-0.05, -0.75, -0.15), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(16, 0, 0), head=V(2, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.05, -0.08, 0.0), b.tip(0)), **dagger(b, 0.05, -0.4, -0.55, 60, 0))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0))
    k.key(41, hips_at=V(0, 0, -0.07 * leg), spine=V(4, 0, b.yaw(-6)), head=V(-6, 0, 0), cape=V(4, 0, 0),
          **cocked, **guard)
    k.key(45, 'in', spine=V(10, 0, b.yaw(8)), **beat)
    k.key(50, 'out', spine=V(2, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(8)), **beat)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0), cape=V(12, 0, 0),
          **axe_up(b, 0.98, 0), **dagger(b, 0.3, -0.35, -0.3, 60, 0))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


# B, In character: the sneak -----------------------------------------------------------------------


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


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': fitted(creep_idle, gloat_victory),
}

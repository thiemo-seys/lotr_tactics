"""Balin's options in the roster study (README.md here). A is Gimli's Berserker carried over to the
old captain with his walking axe and Durin's standard: the crouch and the bounce with the axe cocked
out by his shoulder and the standard planted, the roar with the standard heaved up, and the standard
driven into the ground twice for the signature; B is the Lord of Moria: rallying his kin, the axe
pointed at the foe and beckoning them on, then the standard waved high, planted, and a bow, at your
service.

His clips are fitted as his script fits them (units/balin.py): kept in his hex, the standard held by
fit(pole='l'), planted as he stands, and his beard hanging from his chin (hanging()). The victories,
and B's idle, move the standard themselves (`free`), with the pole's channels (clips.Pole).

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw)
degrees: pitch tips the top forward, tilt to its left, yaw turns the front to its left.
"""

import math

from clips import Body, Keys, Pole, arc, fit, frames_for, hanging, wave
from clips_frodo import blade, looped, roar
from rig import Clip, V, turn_of
from study_clips import axe_up, bob, feet


def standard(p, lift=0.0, tilt=0.0, dx=0.0):
    """The standard's channels: lifted by `lift`, moved out by `dx` and tipped `tilt` degrees out to
    his left about the hand, in the model's frame."""
    return p.channels(p.wrist + V(dx, 0, lift), turn_of((0, tilt, 0)))


# A: Berserker ------------------------------------------------------------------------------------


def balin_berserk_idle(rig, hand='r', seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in, the walking axe
    cocked out by his shoulder and circling, its long haft down past his side, the standard planted
    in his other hand, the head darting from foe to foe."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.04

    def pose(f):
        up = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.17 * leg + 0.055 * leg * up)
        ch['hips'] = V(4, 0, 6.0 * wave(f, n, 1))
        ch['spine'] = V(12 - 3.0 * up, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-12 + 2.0 * up, 0, 16.0 * wave(f, n, 2, 0.2))
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        ch.update(blade(b, -40 + 10 * s, b.near(0.55 + 0.05 * c, -0.25, 0.3 + 0.06 * s), (0.9, 0.3, -0.4)))
        return ch

    return Clip(n, pose, loop=True)


def balin_berserk_victory(rig, hand='r', seconds=2.4):
    """A crouch under the standard, then a roar: the standard heaved up and out, the axe flung wide,
    head thrown back and the body shaking with it; then the standard driven into the ground twice,
    a stamp with each, the axe cocked; then the axe thrust up high, the standard lifted beside it."""
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    cocked = blade(b, -30, b.near(0.5, -0.2, 0.45), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1})
    k.key(0, **{**b.still(), **p.planted()})
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(18, 0, b.yaw(-6)), head=V(-2, 0, 0), **standard(p),
          **b.arm(hand, b.wrist(hand, 0.08, -0.05, -0.05), b.tip(0)))
    roar(k, b, 14, 35, {**axe_up(b, 0.55, -20, out=0.75), **standard(p, 0.22, 6)})
    # Driven down twice, a stamp with each.
    for f in (40, 49):
        k.key(f, 'out', **standard(p, 0.16), hips_at=V(0, 0, -0.02 * leg), spine=V(0, 0, b.yaw(-10)), head=V(-8, 0, b.yaw(-8)),
              **cocked)
        k.key(f + 4, 'in', **standard(p), hips_at=V(0, 0, -0.15 * leg), spine=V(12, 0, b.yaw(-6)), head=V(-2, 0, b.yaw(-6)))
    # The axe thrust up high, the standard lifted beside it.
    k.key(62, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-12, 0, 0), head=V(-24, 0, 0),
          **axe_up(b, 0.98, -4, out=0.3), **standard(p, 0.12))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), **axe_up(b, 0.95, -2, out=0.3),
          **standard(p, 0.1))
    return Clip(n, k)


# B: In character ---------------------------------------------------------------------------------


def rally_idle(rig, hand='r', seconds=3.6):
    """Rallying his kin: the axe pointed at the foe, leaning in after it; a look back over his
    shoulder, beckoning them on with the axe, twice; then the standard heaved up and thumped down
    with a stamp, and a nod."""
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    held = blade(b, 6, b.near(0.48, -0.35, -0.08), (0.9, 0.3, -0.4))
    rest = dict(hips_at=V(0, 0, -0.05 * leg), hips=V(0, 0, 0), spine=V(4, 0, 0), head=V(-4, 0, 0))
    k = Keys()
    k.key(0, **held, **rest, **p.planted())
    # The axe pointed at the foe.
    k.key(12, 'out', **blade(b, 38, b.near(0.42, -0.85, 0.15), (0.7, 0.4, -0.4)), hips_at=V(0, -0.04 * leg, -0.1 * leg),
          hips=V(2, 0, b.yaw(6)), spine=V(14, 0, b.yaw(12)), head=V(-10, 0, b.yaw(-4)))
    k.key(24, **blade(b, 34, b.near(0.42, -0.83, 0.18), (0.7, 0.4, -0.4)), spine=V(12, 0, b.yaw(10)))
    # A look back over his shoulder, beckoning his kin on with the axe.
    look = dict(hips=V(0, 0, b.yaw(10)), spine=V(-2, 0, b.yaw(26)), head=V(-6, 0, b.yaw(45)))
    k.key(34, **look, hips_at=V(0, 0, -0.04 * leg), **blade(b, -10, b.near(0.55, -0.1, 0.2), (0.9, 0.2, -0.3)))
    for f in (40, 50):
        k.key(f, 'in', **blade(b, 30, b.near(0.5, -0.5, 0.25), (0.9, 0.2, -0.3)), spine=V(4, 0, b.yaw(22)))
        k.key(f + 5, 'out', **blade(b, -14, b.near(0.55, -0.05, 0.3), (0.9, 0.2, -0.3)), spine=V(-2, 0, b.yaw(26)))
    k.key(62, **held, **rest)
    # The standard heaved up and thumped down, a stamp, a nod.
    k.key(70, 'out', **standard(p, 0.14), hips_at=V(0, 0, 0.0), spine=V(-2, 0, b.yaw(-10)), head=V(-8, 0, b.yaw(-10)))
    k.key(74, 'in', **p.planted(), hips_at=V(0, 0, -0.13 * leg), spine=V(10, 0, b.yaw(-5)), head=V(6, 0, b.yaw(-4)))
    k.key(80, 'out', hips_at=V(0, 0, -0.08 * leg), spine=V(6, 0, 0), head=V(-6, 0, 0))
    k.key(n, **held, **rest, **p.planted())

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch.update(b.planted())
        return ch

    return Clip(n, pose, loop=True)


def lord_victory(rig, hand='r', seconds=2.8):
    """The standard heaved up and waved high from side to side, the axe raised with it, his head
    up to watch it fly; then planted with a stamp; then a deep, courtly bow, the axe swept out wide:
    at your service."""
    b = Body(rig, hand)
    p = Pole(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2})
    k.key(0, **{**b.still(), **p.planted()})
    k.key(6, **standard(p, 0.06), hips_at=V(0, 0, -0.1 * leg), spine=V(8, 0, b.yaw(-10)), head=V(0, 0, b.yaw(-10)),
          **b.arm(hand, b.wrist(hand, 0.05, 0.0, -0.03)))
    # Waved high, out to his left and back in, twice, the body swaying with it.
    for i, f in enumerate((13, 21, 29, 37)):
        out = i % 2 == 0
        k.key(f, **standard(p, 0.26, 8 if out else -14, 0.02 if out else -0.05),
              spine=V(-8, 5 if out else -3, b.yaw(-8)), head=V(-22, 3 if out else -3, b.yaw(-14 if out else -6)),
              hips_at=V((0.03 if out else -0.02) * leg, 0, 0.01 * leg),
              **axe_up(b, 0.85 if out else 0.95, -6, out=0.35))
    # Planted with a stamp.
    k.key(44, 'out', **standard(p, 0.16), spine=V(-4, 0, b.yaw(-6)), head=V(-12, 0, b.yaw(-6)), hips_at=V(0, 0, 0))
    k.key(48, 'in', **p.planted(), hips_at=V(0, 0, -0.14 * leg), spine=V(10, 0, b.yaw(-4)), head=V(0, 0, 0),
          **blade(b, 10, b.near(0.5, -0.4, 0.05), (0.9, 0.3, -0.4)))
    k.key(53, 'out', hips_at=V(0, 0, -0.05 * leg), spine=V(2, 0, 0), head=V(-6, 0, 0))
    # The bow: low and slow, the axe swept out wide and low.
    bow = dict(hips_at=V(0, 0.04 * leg, -0.06 * leg), hips=V(10, 0, 0), spine=V(24, 0, b.yaw(4)), head=V(12, 0, 0),
               **blade(b, 140, b.near(0.85, -0.15, -0.35), (0.9, 0.2, -0.2), yaw=30))
    k.key(66, 'out', **bow)
    k.key(n, **bow)
    return Clip(n, k)


OPTIONS = {
    'a': hanging(fit({'idle': balin_berserk_idle, 'victory': balin_berserk_victory}, pole='l', free=('victory',))),
    'b': hanging(fit({'idle': rally_idle, 'victory': lord_victory}, pole='l', free=('idle', 'victory'))),
}

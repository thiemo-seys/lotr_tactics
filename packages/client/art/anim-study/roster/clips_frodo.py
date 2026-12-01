"""Frodo's options in the roster study (README.md here). A is Gimli's Berserker carried over to a
hobbit with Sting and a free hand: crouched lower and bouncing higher for his size, the free hand up
for a guard, and Sting slashed in a cross for the signature; B is the Ring-bearer: wary, watching
over each shoulder, a hand at the Ring under his shirt, then Sting held up to the light and thrown
high in defiance.

Frodo is the Hobbits' reference rig, so Sam's and Bilbo's options (clips_sam.py, clips_bilbo.py)
use the helpers here: `looped()`, `blade()`, `berserk_idle()` and `roar()`.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw)
degrees: pitch tips the top forward, tilt to its left, yaw turns the front to its left.
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from study_clips import axe_up, bob, feet, shield_at

# Helpers -----------------------------------------------------------------------------------------


def looped(k, f, n, lag):
    """A looping clip's keyed channels at frame f, those in `lag` that many frames behind, wrapping
    round the loop so it still ends where it starts."""
    ch = k(f)
    for name, frames in lag.items():
        if name in ch:
            ch[name] = k.value(name, (f - frames) % n)
    return ch


def blade(b, theta, at, elbow=(0.8, 0.3, -0.4), yaw=0.0, tilt=0.0, hand=None):
    """A hand at `at` (Body.near()), what it holds swung over the top to `theta` (arc()), turned by
    `yaw` (towards the weapon's side) and tipped by `tilt` degrees."""
    hand = hand or b.hand
    aim, face = arc(theta, b.yaw(yaw), tilt)
    return b.arm(hand, at, b.rig.aim(hand, aim, face), elbow)


def berserk_idle(rig, hand='r', seconds=1.6, crouch=0.25, hop=0.08, wide=0.04, dart=18.0, lean=16.0,
                 cocked=(0.3, -0.25, 0.15), theta=-45.0, circle=0.05, guard=None):
    """Gimli's Berserker idle (../study_clips.py) for any figure: a low, wide crouch (`crouch` of the
    leg), bouncing on the toes four times a loop (`hop`), leaning in, the weapon cocked by the head
    (`cocked`, by the shoulder, pointing `theta` from upright) and circling, the head darting from
    foe to foe (`dart` degrees). `guard(b, f, n)` gives the other hand's channels."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        up = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.025 * leg * wave(f, n, 1), 0, -crouch * leg + hop * leg * up)
        ch['hips'] = V(5, 0, 8.0 * wave(f, n, 1))
        ch['spine'] = V(lean - 4.0 * up, 4.0 * wave(f, n, 1), -7.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-lean + 3.0 * up, 0, dart * wave(f, n, 2, 0.2))
        if 'cape' in rig.bones:
            ch['cape'] = V(-8 + 6.0 * up, 0, 0)
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        x, y, z = cocked
        ch.update(blade(b, theta + 8 * s, b.near(x + circle * c, y, z + circle * s), (0.9, 0.3, -0.4)))
        if guard is not None:
            ch.update(guard(b, f, n))
        return ch

    return Clip(n, pose, loop=True)


def roar(k, b, start, end, arms, lean=-16.0, head=-28.0):
    """The Berserker's roar, keyed from frame `start`: the arms flung wide (`arms`, channels), the
    chest thrown out and the head back, and the body shaking with it every 3 frames to `end`."""
    leg = b.leg
    k.key(start, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(lean, 0, 0), head=V(head, 0, 0), cape=V(18, 0, 0),
          **arms)
    for i, f in enumerate(range(start + 3, end + 1, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.014 * s) * leg), spine=V(lean, 5 * s, 3 * s),
              head=V(head, -4 * s, 7 * s), cape=V(16 + 4 * s, 0, 0))


# A: Berserker ------------------------------------------------------------------------------------


def open_guard(b, f, n):
    """The free hand up before him, open, rising and falling with the bounce."""
    up = bob(f, n, 4)
    return shield_at(b, -0.2, -0.7, -0.3 + 0.05 * up, elbow=(0.9, 0.1, -0.4))


def frodo_berserk_idle(rig):
    return berserk_idle(rig, guard=open_guard)


def frodo_berserk_victory(rig, hand='r', seconds=2.4):
    """A crouch, then the roar: arms flung wide, Sting high, head back, shaking with it; then Sting
    slashed down across him from high on his right to low on his left and backhanded up and out, and thrust up
    high as he roars again, the free fist up."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.2 * leg), spine=V(22, 0, 0), head=V(-2, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.1, -0.1, -0.05), b.tip(10)), **shield_at(b, 0.05, -0.5, -0.7))
    roar(k, b, 14, 32, {**axe_up(b, 0.55, -25, out=0.75), **shield_at(b, 0.75, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))})
    # The cross: drawn back high on his right, slashed down to his left, then backhanded up and out,
    # swept back up to his right, the body turning with each.
    k.key(38, **blade(b, -30, b.near(0.35, -0.15, 0.6), (0.9, 0.3, -0.3), yaw=-20), hips_at=V(0, 0, -0.1 * leg),
          spine=V(2, 0, b.yaw(18)), head=V(-8, 0, b.yaw(-10)), cape=V(4, 0, 0), **shield_at(b, -0.1, -0.6, -0.3))
    k.key(42, 'in', **blade(b, 125, b.near(-0.35, -0.75, -0.3), (0.6, 0.5, -0.5), yaw=-45),
          hips_at=V(0, -0.03 * leg, -0.16 * leg), spine=V(16, 0, b.yaw(-16)), head=V(-4, 0, b.yaw(8)), cape=V(10, 0, 0))
    k.key(46, 'out', **blade(b, 118, b.near(-0.3, -0.7, -0.25), (0.6, 0.5, -0.5), yaw=-48),
          hips_at=V(0, -0.03 * leg, -0.15 * leg), spine=V(15, 0, b.yaw(-18)), head=V(-4, 0, b.yaw(9)))
    k.key(50, 'in', **blade(b, 30, b.near(0.5, -0.55, 0.3), (0.9, 0.3, -0.3), yaw=50),
          hips_at=V(0, -0.01 * leg, -0.08 * leg), spine=V(4, 0, b.yaw(18)), head=V(-10, 0, b.yaw(-8)), cape=V(10, 0, 0))
    k.key(53, 'out', **blade(b, 20, b.near(0.5, -0.5, 0.36), (0.9, 0.3, -0.3), yaw=55), spine=V(2, 0, b.yaw(18)))
    # Thrust up high, the free fist up beside it: the roar again, held.
    k.key(61, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-14, 0, 0), head=V(-24, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, -4, out=0.35), **shield_at(b, 0.45, -0.1, 0.55, elbow=(0.7, 0.3, -0.6)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0), cape=V(5, 0, 0),
          **axe_up(b, 0.95, -2, out=0.35), **shield_at(b, 0.42, -0.1, 0.5, elbow=(0.7, 0.3, -0.6)))
    return Clip(n, k)


# B: In character ---------------------------------------------------------------------------------


def ring_at(b, lift=0.0):
    """The free hand closed on the Ring under his shirt, at the middle of his chest."""
    return shield_at(b, -0.42, -0.72, -0.16 + lift, elbow=(0.8, 0.2, -0.6))


def watch_idle(rig, hand='r', seconds=3.2):
    """The Ring-bearer's watch: crouched and wary, Sting held out, he snaps a look over his right
    shoulder, then his left, Sting swinging round with him; his hand goes to the Ring at his chest as
    he hunches over it; then he lifts Sting before his eyes to see whether it glows."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.025, 0.0, 0), V(-0.025, 0.0, 0))
    out = blade(b, 70, b.near(0.05, -0.65, -0.25), (0.8, 0.4, -0.4))
    low_hand = shield_at(b, 0.1, -0.5, -0.65)
    guard = dict(hips_at=V(0, 0, -0.1 * leg), hips=V(3, 0, 0), spine=V(10, 0, 0), head=V(-8, 0, 0))
    k = Keys()
    k.key(0, **wide, **out, **low_hand, **guard)
    # A look over his right shoulder, snapped round, Sting with him.
    k.key(5, 'in', hips=V(3, 0, b.yaw(18)), spine=V(6, 0, b.yaw(30)), head=V(-6, 0, b.yaw(45)), hips_at=V(0, 0, -0.13 * leg),
          **blade(b, 55, b.near(0.35, -0.45, -0.15), (0.9, 0.3, -0.3)))
    k.key(14, hips=V(3, 0, b.yaw(16)), spine=V(7, 0, b.yaw(27)), head=V(-4, 0, b.yaw(40)))
    # And over his left.
    k.key(20, 'in', hips=V(3, 0, b.yaw(-18)), spine=V(6, 0, b.yaw(-30)), head=V(-6, 0, b.yaw(-45)),
          **blade(b, 70, b.near(-0.2, -0.7, -0.15), (0.6, 0.5, -0.4)), **shield_at(b, 0.3, -0.3, -0.5))
    k.key(29, hips=V(3, 0, b.yaw(-16)), spine=V(7, 0, b.yaw(-27)), head=V(-4, 0, b.yaw(-40)))
    k.key(36, **out, **guard, **low_hand)
    # The hand to the Ring, hunched over it, looking down.
    k.key(44, 'out', **ring_at(b), hips_at=V(0, 0.02 * leg, -0.16 * leg), spine=V(22, 0, 0), head=V(12, 0, 0),
          **blade(b, 95, b.near(0.15, -0.55, -0.4), (0.8, 0.4, -0.4)))
    k.key(56, **ring_at(b, 0.03), hips_at=V(0, 0.02 * leg, -0.15 * leg), spine=V(20, 0, b.yaw(-4)), head=V(10, 0, b.yaw(6)))
    # Sting lifted before his eyes, turned to see whether it glows.
    k.key(66, 'out', **blade(b, 5, b.near(-0.1, -0.78, 0.2), (0.6, 0.5, -0.4), tilt=b.side * 10),
          hips_at=V(0, 0, -0.06 * leg), spine=V(0, 0, b.yaw(6)), head=V(-12, 0, b.yaw(10)), **shield_at(b, 0.1, -0.5, -0.6))
    k.key(78, **blade(b, 0, b.near(-0.08, -0.8, 0.24), (0.6, 0.5, -0.4), tilt=b.side * -14),
          spine=V(-2, 0, b.yaw(8)), head=V(-15, 0, b.yaw(12)))
    k.key(n, **wide, **out, **low_hand, **guard)

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 4))
        return ch

    return Clip(n, pose, loop=True)


def bearer_victory(rig, hand='r', seconds=2.6):
    """Sting raised before his eyes and turned to the light; then his hand closes on the Ring and he
    hunches over it, shaking; then he throws it off, head back, Sting thrust up high, his fist on his
    heart."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(9, 'out', **blade(b, 5, b.near(-0.08, -0.78, 0.28), (0.6, 0.5, -0.4), tilt=b.side * 12),
          hips_at=V(0, 0, 0.0), spine=V(-6, 0, b.yaw(6)), head=V(-16, 0, b.yaw(10)), **shield_at(b, 0.25, -0.5, -0.55))
    k.key(15, **blade(b, 0, b.near(-0.06, -0.8, 0.32), (0.6, 0.5, -0.4), tilt=b.side * -14))
    k.key(20, **blade(b, 3, b.near(-0.08, -0.78, 0.3), (0.6, 0.5, -0.4), tilt=b.side * 8))
    # The Ring's weight: his hand closes on it and he hunches over it, trembling.
    k.key(29, 'in', **ring_at(b), hips_at=V(0, 0.02 * leg, -0.2 * leg), spine=V(26, 0, 0), head=V(14, 0, 0),
          cape=V(-6, 0, 0), **blade(b, 75, b.near(0.25, -0.5, -0.4), (0.8, 0.4, -0.4)))
    for i, f in enumerate(range(32, 42, 2)):
        s = 1 if i % 2 else -1
        k.key(f, spine=V(25, 2 * s, 2 * s), head=V(14, -2 * s, 0), hips_at=V(0, 0.02 * leg, (-0.2 + 0.01 * s) * leg))
    # Thrown off: up out of the crouch, head back, Sting thrust high, the fist on his heart.
    k.key(50, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, -6, out=0.35), **ring_at(b, 0.04))
    k.key(57, hips_at=V(0, 0, -0.02 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-12, 0, b.yaw(3)), head=V(-21, 0, 0), cape=V(4, 0, 0),
          **axe_up(b, 0.96, -3, out=0.35), **ring_at(b, 0.04))
    return Clip(n, k)


OPTIONS = {
    'a': fit({'idle': frodo_berserk_idle, 'victory': frodo_berserk_victory}, between=True),
    'b': fit({'idle': watch_idle, 'victory': bearer_victory}, between=True),
}

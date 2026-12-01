"""Sam's options in the roster study (README.md here). A is Gimli's Berserker carried over to a
hobbit with a sword and his pan for a shield, crouched lower and bouncing higher for his size, the
sword beaten on the pan for the signature; B is Sam's grit: the pan swung like a club and the sword
jabbed out at the foe, then a great clang of the pan on a foe's head, and a look at the pan with a
nod, as if he were getting the hang of this.

The Hobbits' helpers are Frodo's (clips_frodo.py). Coordinates are the rig's: z up, the model faces
-Y, its left is +X. Turns are (pitch, tilt, yaw) degrees: pitch tips the top forward, tilt to its
left, yaw turns the front to its left.
"""

from clips import Body, Keys, arc, fit, frames_for
from clips_frodo import berserk_idle, blade, looped, roar
from rig import Clip, V
from study_clips import axe_up, bob, feet, shield_at

# A: Berserker ------------------------------------------------------------------------------------


def pan_up(b, f, n):
    """The pan up before him as a shield, rising and falling with the bounce."""
    up = bob(f, n, 4)
    return shield_at(b, -0.15, -0.62, -0.4 + 0.04 * up)


def sam_berserk_idle(rig):
    return berserk_idle(rig, guard=pan_up)


def sam_berserk_victory(rig, hand='r', seconds=2.3):
    """A crouch, then the roar: arms flung wide, the sword and the pan high, head thrown back and the
    body shaking with it; then the sword beaten twice on the pan with a clang, and held high, the
    pan up beside it, as he roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.55, -25, out=0.75), **shield_at(b, 0.75, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))}
    guard = shield_at(b, -0.12, -0.62, -0.28)
    cocked = blade(b, -50, b.near(0.35, -0.15, 0.55), (0.9, 0.2, -0.3))
    beat = blade(b, 88, b.near(0.05, -0.75, -0.12), (0.9, 0.2, -0.3), yaw=-40)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.2 * leg), spine=V(22, 0, 0), head=V(-2, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.05, -0.08, -0.04), b.tip(0)), **shield_at(b, 0.0, -0.45, -0.72))
    roar(k, b, 14, 35, wide)
    k.key(41, hips_at=V(0, 0, -0.1 * leg), spine=V(6, 0, b.yaw(-6)), head=V(-6, 0, 0), **cocked, **guard)
    k.key(45, 'in', hips_at=V(0, 0, -0.14 * leg), spine=V(12, 0, b.yaw(8)), head=V(-2, 0, 0), **beat)
    k.key(50, 'out', hips_at=V(0, 0, -0.1 * leg), spine=V(4, 0, b.yaw(-6)), head=V(-6, 0, 0), **cocked)
    k.key(54, 'in', hips_at=V(0, 0, -0.14 * leg), spine=V(12, 0, b.yaw(8)), head=V(-2, 0, 0), **beat)
    k.key(61, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-14, 0, 0), head=V(-24, 0, 0),
          **axe_up(b, 0.98, -4, out=0.35), **shield_at(b, 0.4, -0.15, 0.35, elbow=(0.7, 0.3, -0.6)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0),
          **axe_up(b, 0.95, -2, out=0.35), **shield_at(b, 0.38, -0.15, 0.3, elbow=(0.7, 0.3, -0.6)))
    return Clip(n, k)


# B: In character ---------------------------------------------------------------------------------


def pan(b, theta, at, elbow=(0.8, 0.2, -0.5), yaw=0.0, tilt=0.0):
    """The pan swung by its handle over the top to `theta` (arc(): 0 upright, its bottom to the
    front; 90 level ahead, its bottom down), at `at` by the left shoulder, turned by `yaw` degrees
    towards the left and tipped `tilt` degrees out to the left."""
    aim, face = arc(theta, -b.yaw(yaw), -b.side * tilt)
    return b.arm(b.off, b.near(*at, b.off), b.rig.aim(b.off, aim, face), elbow)


def grit_idle(rig, hand='r', seconds=2.8):
    """Squared up and stubborn: he hefts the pan high and swings it down at the foe like a club,
    jabs the sword out twice, then stamps and sets his chin."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.03, 0.0, 0), V(-0.03, 0.0, 0))
    sword = blade(b, 60, b.near(0.1, -0.55, -0.1), (0.8, 0.3, -0.4))
    buckler = pan(b, 0, (-0.1, -0.72, -0.3))
    rest = dict(hips_at=V(0, 0, -0.12 * leg), hips=V(3, 0, 0), spine=V(10, 0, 0), head=V(-8, 0, 0))
    k = Keys()
    k.key(0, **wide, **sword, **buckler, **rest)
    # The pan hefted up over his left shoulder and swung down before him.
    k.key(9, **pan(b, -35, (0.55, 0.0, 0.45), (0.8, 0.3, -0.3), tilt=25), hips_at=V(0, 0.02 * leg, -0.08 * leg),
          hips=V(0, 0, b.yaw(-6)), spine=V(-4, 0, b.yaw(-16)), head=V(-10, 0, b.yaw(8)),
          **blade(b, 40, b.near(0.25, -0.35, -0.1), (0.8, 0.3, -0.4)))
    k.key(13, 'in', **pan(b, 100, (-0.1, -0.85, -0.15), (0.7, 0.4, -0.5), yaw=-25), hips_at=V(0, -0.04 * leg, -0.18 * leg),
          hips=V(5, 0, b.yaw(6)), spine=V(20, 0, b.yaw(14)), head=V(0, 0, b.yaw(-8)))
    k.key(16, 'out', **pan(b, 92, (-0.1, -0.8, -0.1), (0.7, 0.4, -0.5), yaw=-25), spine=V(18, 0, b.yaw(12)))
    k.key(26, **sword, **buckler, **rest)
    # Two jabs of the sword at the foe.
    for f in (32, 42):
        k.key(f, **blade(b, 70, b.near(0.15, -0.3, -0.05), (0.9, 0.3, -0.3)), hips_at=V(0, 0.02 * leg, -0.1 * leg),
              spine=V(6, 0, b.yaw(8)))
        k.key(f + 4, 'in', **blade(b, 85, b.near(0.0, -0.95, -0.12), (0.5, 0.5, -0.5)), hips_at=V(0, -0.05 * leg, -0.15 * leg),
              spine=V(16, 0, b.yaw(-10)), head=V(-4, 0, b.yaw(6)))
    k.key(54, **sword, **rest)
    # A stamp of the right foot, and the chin set.
    k.key(60, 'out', **feet(b, V(0.03, 0, 0), V(-0.03, -0.02, 0.12 * leg)), spine=V(4, 0, 0), head=V(-12, 0, 0),
          hips_at=V(-0.02 * leg, 0, -0.06 * leg))
    k.key(65, 'in', **wide, hips_at=V(0, 0, -0.16 * leg), spine=V(14, 0, 0), head=V(4, 0, 0))
    k.key(72, head=V(-2, 0, 0), spine=V(12, 0, 0), hips_at=V(0, 0, -0.14 * leg))
    k.key(n, **wide, **sword, **buckler, **rest)

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 2))
        return ch

    return Clip(n, pose, loop=True)


def hang_of_it_victory(rig, hand='r', seconds=2.6):
    """The pan heaved high and brought down with a clang on a foe's head; then held up before his
    face and looked at, with two nods, as if he were getting the hang of this; then hoisted high,
    the sword's fist on his hip, chest out."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hip = b.arm(hand, b.wrist(hand, 0.25, 0.25, -0.15), b.rig.aim(hand, *arc(200)), (0.9, 0.4, 0.0))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(9, **pan(b, -40, (0.55, 0.05, 0.5), (0.8, 0.3, -0.3), tilt=25), hips_at=V(0, 0.02 * leg, -0.05 * leg),
          hips=V(-2, 0, b.yaw(-8)), spine=V(-8, 0, b.yaw(-18)), head=V(-8, 0, b.yaw(10)),
          **blade(b, 50, b.near(0.45, -0.4, -0.1), (0.9, 0.3, -0.3)))
    k.key(13, 'in', **pan(b, 15, (-0.05, -0.35, 0.85), (0.8, 0.3, -0.2)), spine=V(0, 0, b.yaw(-8)))
    k.key(16, 'in', **pan(b, 105, (-0.12, -0.88, -0.15), (0.7, 0.4, -0.5), yaw=-20), hips_at=V(0, -0.04 * leg, -0.22 * leg),
          hips=V(6, 0, b.yaw(6)), spine=V(24, 0, b.yaw(14)), head=V(-4, 0, b.yaw(-8)))
    k.key(19, 'out', **pan(b, 96, (-0.12, -0.84, -0.08), (0.7, 0.4, -0.5), yaw=-20), spine=V(21, 0, b.yaw(12)),
          hips_at=V(0, -0.04 * leg, -0.2 * leg))
    k.key(25, spine=V(19, 0, b.yaw(10)))
    # Held up before his face and looked at, with a nod, and another.
    look = pan(b, -8, (-0.05, -0.92, 0.22), (0.8, 0.2, -0.6), yaw=10)
    k.key(34, 'out', **look, hips_at=V(0, 0, -0.05 * leg), hips=V(0, 0, 0), spine=V(0, 0, b.yaw(-10)),
          head=V(0, 4, b.yaw(-16)), **blade(b, 30, b.near(0.4, -0.4, -0.1), (0.9, 0.3, -0.3)))
    for f in (40, 48):
        k.key(f, 'in', head=V(14, 4, b.yaw(-16)), hips_at=V(0, 0, -0.07 * leg))
        k.key(f + 4, 'out', head=V(-2, 4, b.yaw(-16)), hips_at=V(0, 0, -0.05 * leg))
    k.key(52, **look)
    # Hoisted high, the sword's fist on his hip, chest out.
    k.key(62, 'out', **pan(b, -5, (0.3, -0.05, 0.95), (0.7, 0.3, -0.6)), **hip, hips_at=V(0, 0, 0.0),
          spine=V(-12, 0, b.yaw(-6)), head=V(-18, 0, b.yaw(-8)))
    k.key(n, **pan(b, -3, (0.28, -0.05, 0.92), (0.7, 0.3, -0.6)), hips_at=V(0, 0, -0.01 * leg),
          spine=V(-10, 0, b.yaw(-5)), head=V(-15, 0, b.yaw(-6)))
    return Clip(n, k)


OPTIONS = {
    'a': fit({'idle': sam_berserk_idle, 'victory': sam_berserk_victory}, between=True),
    'b': fit({'idle': grit_idle, 'victory': hang_of_it_victory}, between=True),
}

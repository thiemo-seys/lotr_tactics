"""Balin's idle and victory, "Lord of Moria" (../README.md, Idle and victory).

- idle: Rallying his kin: the axe pointed at the foe, a look back over his shoulder beckoning them
  on, then the standard heaved up and thumped down with a stamp and a nod.
- victory: The standard heaved up and waved high from side to side, the axe raised with it, then
  planted with a stamp, and a deep, courtly bow with the axe swept out wide: at your service.

Chosen as option B of the roster study (../anim-study/roster/).
"""

from clips import Body, Keys, Pole, fit, frames_for, hanging
from rig import Clip, V, turn_of
from character.frodo import blade, looped
from character.common import axe_up


def standard(p, lift=0.0, tilt=0.0, dx=0.0):
    """The standard's channels: lifted by `lift`, moved out by `dx` and tipped `tilt` degrees out to
    his left about the hand, in the model's frame."""
    return p.channels(p.wrist + V(dx, 0, lift), turn_of((0, tilt, 0)))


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


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = hanging(fit({'idle': rally_idle, 'victory': lord_victory}, pole='l', free=('idle', 'victory')))

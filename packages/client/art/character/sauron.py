"""Sauron's idle and victory, "The Dark Lord" (../README.md, Idle and victory).

- idle: Searching like the Eye, his head sweeping slowly across the field as his weight rolls from
  foot to foot, the mace on his shoulder and the Ring hand held out, turned slowly over as if
  crushing what it holds.
- victory: Rising to his full height, the Ring hand thrust high over his head, then brought slowly
  down, palm down, as he looms over the fallen and bows his head to it, the mace lifted behind him.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from mathutils import Quaternion
from rig import Clip, V
from character.common import bob, feet


HAND = 'r'


OUT = 0.3  # how far out from his shoulder the mace goes up (his shipped raise's `out`)


LEAN = 10.0  # and how far its head tips out to its side as it does (raise's `lean`)


def turn(axis, degrees):
    return Quaternion(axis, math.radians(degrees))


PALM_UP = turn((0, 1, 0), 180) @ turn((1, 0, 0), 90)  # the open hand's fingers ahead, its palm up


PALM_DOWN = turn((1, 0, 0), 90)  # and turned over, palm down


def mace_up(b, height, theta=0.0, out=OUT, ahead=-0.05):
    """The mace held up, its fist `height` arm's reach over the shoulder, its head `theta` degrees from
    upright towards the front and tipped LEAN degrees out to its side, as his shipped raise holds it."""
    aim, _ = arc(theta, 0.0, b.yaw(LEAN))
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def claw(b, x, y, z, aim=None, elbow=(0.7, 0.2, -0.6)):
    """The Ring hand at a point by its shoulder (Body.near()), turned `aim` from where it rests."""
    return b.arm(b.off, b.near(x, y, z, b.off), aim, elbow)


def shouldered(b, rock=0.0):
    """The mace resting back on his right shoulder, its head up behind him."""
    aim, face = arc(-55 + 6 * rock, 0.0, b.yaw(15))
    return b.arm(b.hand, b.near(0.3, -0.35, -0.05 + 0.03 * rock), b.rig.aim(b.hand, aim, face), (0.9, 0.2, -0.5))


def eye_idle(rig, hand=HAND, seconds=3.6):
    """Searching like the Eye: his head sweeping slowly across the field, lingering at either side,
    as his weight rolls ponderously from foot to foot and he breathes slow and deep; the mace resting
    back on his shoulder, the Ring hand held out before him palm up, slowly turned over and down as if
    crushing what it holds, and opened again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        roll = wave(f, n, 1)
        breath = wave(f, n, 2, -0.1)
        search = math.sin(math.tau * u + 0.5 * math.sin(math.tau * u))  # lingers at either end
        crush = bob(f, n, 1, 0.5) ** 2  # palm up at frame 0, over and down halfway
        ch = feet(b, V(0.03, 0, 0), V(-0.03, 0, 0))
        ch['hips_at'] = V(0.06 * leg * roll, 0, -0.04 * leg + 0.015 * leg * breath)
        ch['hips'] = V(0, -4.0 * roll, 4.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(2 - 3.0 * breath + 5.0 * crush, 4.0 * roll, 10.0 * search)
        ch['head'] = V(-4 + 2.0 * breath + 6.0 * crush, -3.0 * roll, 26.0 * search)
        ch.update(shouldered(b, breath))
        aim = PALM_UP.slerp(PALM_DOWN, crush)
        ch.update(claw(b, 0.15 - 0.05 * crush, -0.85, -0.25 - 0.2 * crush, aim, (0.9, 0.2, -0.6)))
        return ch

    return Clip(n, pose, loop=True)


def dominion_victory(rig, hand=HAND, seconds=2.8):
    """Rising to his full height, the Ring hand thrust high over his head, head thrown back; held a
    moment, the iron frame trembling with power; then the hand brought slowly down before him, palm
    down, as he looms forward over the fallen and bows his head to it, pressing it into the dust, the
    mace lifted high behind him."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    high = claw(b, 0.15, -0.15, 0.95, turn((1, 0, 0), -30), (0.6, 0.3, -0.6))
    press = claw(b, -0.05, -0.85, -0.45, PALM_DOWN, (0.9, 0.2, -0.6))
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(10, hips_at=V(0, 0, -0.08 * leg), spine=V(8, 0, b.yaw(-4)), head=V(4, 0, 0), **shouldered(b),
          **claw(b, 0.25, -0.4, -0.35, turn((1, 0, 0), 30)))
    k.key(22, 'out', hips_at=V(0, 0, 0.015 * leg), spine=V(-10, 0, b.yaw(4)), head=V(-26, 0, 0), **high)
    for i, f in enumerate(range(26, 43, 4)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (0.01 + 0.005 * s) * leg), spine=V(-10, 1.5 * s, b.yaw(4)), head=V(-26, -1.5 * s, 2 * s),
              **claw(b, 0.15 + 0.02 * s, -0.15, 0.95, turn((1, 0, 0), -30 + 6 * s), (0.6, 0.3, -0.6)))
    k.key(48, 'smooth', hips_at=V(0, 0, -0.02 * leg), spine=V(-4, 0, 0), head=V(-14, 0, 0),
          **claw(b, 0.1, -0.55, 0.35, PALM_DOWN, (0.8, 0.3, -0.6)))
    k.key(68, 'out', hips_at=V(0, -0.04 * leg, -0.08 * leg), spine=V(16, 0, b.yaw(-4)), head=V(14, 0, 0), **press,
          **mace_up(b, 0.75, -15, out=0.4, ahead=0.05))
    k.key(n, hips_at=V(0, -0.04 * leg, -0.085 * leg), spine=V(17, 0, b.yaw(-4)), head=V(16, 0, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fitted(eye_idle, dominion_victory)

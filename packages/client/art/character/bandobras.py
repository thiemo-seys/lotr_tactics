"""Bandobras's idle and victory, "Green Fields" (../README.md, Idle and victory).

- idle: His horse shifting and stamping under him, tossing its head, as he waggles the club over its
  right shoulder like a golfer at the tee, eyes on the field; then a practice swing, short and low, and
  the club back up beside him.
- victory: Up in his stirrups, the club whirled round over his head, the horse stamping and tossing its
  head; then down in the saddle, the club laid on his shoulder, and a great laugh that shakes him.

Made for him when he joined the roster with slice C, in the manner of the roster study's picks
(../anim-study/roster/), with the Riders' helpers (eomer.py). Neither rears: his horse is a small one.
"""

import math

from clips import Body, Keys, Steed, arc, fit, frames_for, mount_grounded, seated
from rig import Clip, V
from character.common import bob
from character.eomer import rein, restless, window


def club(b, theta, at, elbow=(0.8, 0.4, -0.2), yaw=0.0):
    """The club hand at `at` (Body.near()), the club swung over the top to `theta` (arc()) and turned
    `yaw` to his side."""
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


def shouldered(b, lift=0.0):
    """The club laid back on his right shoulder, `lift` raising it off."""
    return club(b, -60 + 12 * lift, (0.15, 0.05, 0.3 + 0.1 * lift), (0.9, 0.2, -0.3), 10)


def tee_idle(rig, hand='r', seconds=3.2):
    """The horse shifting and stamping, tossing its head; the club waggled low over its right shoulder,
    then a short practice swing and back up beside him."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)

    def pose(f):
        u = f / n
        ch = restless(rig, m, f, n, (('fore_r', 0.15, 0.14, 0.12), ('hind_l', 0.6, 0.12, 0.06)),
                      ((0.45, 0.18),), sidle=0.4)
        address = math.sin(math.pi * min(max(u / 0.6, 0.0), 1.0)) ** 2  # the club down to the tee
        practice = window(f, n, 0.62, 0.3)
        waggle = math.sin(math.tau * 3 * u) * address
        theta, at, yaw = 20.0, (0.2, -0.1, 0.2), 10.0
        theta += (150 - theta) * address + 8 * waggle
        at = (0.2 + 0.18 * address, -0.1 + 0.05 * address, 0.2 - 0.45 * address)
        if practice >= 0.0:
            p = math.sin(math.pi * practice)
            theta = 150 - 190 * math.sin(math.pi * practice) if practice < 0.5 else -40 + 60 * (practice - 0.5) * 2
            at = (0.3, 0.1 * p, 0.0 + 0.35 * p)
            yaw = 25 * p
        ch.update(club(b, theta, at, (0.8, 0.4, -0.2), yaw))
        ch['spine'] = V(6 * address, 0, b.yaw(8 * address))
        ch['head'] = V(8 * address - 4, 0, b.yaw(12 * address) + 6 * math.sin(math.tau * u))
        ch['cape'] = V(4 + 2 * bob(f, n, 2), 0, 0)
        ch.update(rein(b, 0.0, -0.04, 0.04))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def fields_victory(rig, hand='r', seconds=2.8):
    """Up in his stirrups, the club whirled round over his head, the horse stamping; then down in the
    saddle, the club on his shoulder, laughing."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    # Up in the stirrups, the club whirled round over his head.
    for i, f in enumerate(range(6, 40, 4)):
        a = 90 * i
        k.key(f, hips_at=V(0, 0, 0.05), spine=V(-6, 0, b.yaw(6 * math.sin(math.radians(a)))), head=V(-14, 0, 0),
              cape=V(14, 0, 0), **club(b, 0, (0.42 + 0.1 * math.cos(math.radians(a)), 0.1 * math.sin(math.radians(a)),
                                              0.82), (0.9, 0.2, -0.3), -a))
    for f, leg in ((10, 'fore_r'), (22, 'fore_l'), (34, 'fore_r')):
        k.key(f - 3, **m.planted(leg))
        k.key(f, **m.foot(leg, V(0, -0.05 * m.height, 0.2 * m.height), 60))
        k.key(f + 4, **m.planted(leg))
    k.key(18, mount_neck=V(-10, 0, 0), mount_head=V(-6, 0, 0))
    k.key(30, mount_neck=V(6, 0, 4), mount_head=V(4, 0, 0))
    # Down in the saddle, the club on his shoulder, laughing.
    k.key(46, 'in', hips_at=V(0, 0, 0.0), spine=V(-8, 0, 0), head=V(-18, 0, 0), cape=V(6, 0, 0), **shouldered(b),
          mount_neck=V(-4, 0, 0), mount_head=V(2, 0, 0))
    for i, f in enumerate(range(50, 76, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, 0.006 * s), spine=V(-9 + 2 * s, 0, 0), head=V(-20 - 3 * s, 0, 0),
              **shouldered(b, 0.1 + 0.1 * s))
    k.key(n, spine=V(-6, 0, 0), head=V(-12, 0, 0), **shouldered(b), **rein(b, 0.0, -0.04, 0.04))
    return Clip(n, mount_grounded(rig, m, k))


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fit({'idle': tee_idle, 'victory': fields_victory}, between=True)

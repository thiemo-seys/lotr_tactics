import math

from clips import (
    Body,
    Keys,
    Steed,
    fit,
    frames_for,
    haunches,
    hoof,
    into_book,
    mount_grounded,
    seated,
    sweep_dir,
    together,
)
from rig import Clip, V

from character.bandobras import club
from character.common import bob
from character.eomer import rein, restless

SNORTING = (('fore_l', 0.04, 0.12, 0.4), ('fore_l', 0.16, 0.12, 0.4), ('fore_r', 0.56, 0.12, 0.4),
            ('fore_r', 0.68, 0.12, 0.4))


def bullroarer_idle(rig, hand='r', seconds=2.8):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    turns = 3

    def pose(f):
        ch = restless(rig, m, f, n, SNORTING, ((0.3, 0.16), (0.82, 0.16)), sidle=0.8, low=0.5)
        phi = 360 * turns * f / n
        c, s = math.cos(math.radians(phi)), math.sin(math.radians(phi))
        aim, face = sweep_dir(b.yaw(-phi), 45 + 25 * c)
        ch.update(b.arm(hand, b.near(0.3 + 0.06 * c, -0.02 - 0.06 * s, 0.94), b.rig.aim(hand, aim, face), (0.8, 0.3, -0.4)))
        roar = max(0.0, math.sin(math.tau * f / n)) ** 2
        ch['hips'] = V(3 * roar, 0, 0)
        ch['spine'] = V(8 + 8 * roar, 0, b.yaw(6 * s))
        ch['head'] = V(-10 - 14 * roar + 3 * roar * math.sin(math.tau * 8 * f / n), 0, b.yaw(12 * math.cos(math.tau * f / n)))
        ch['cape'] = V(4 + 6 * bob(f, n, turns), 2 * s, 0)
        ch.update(rein(b, 0.0, -0.06 - 0.03 * roar, 0.03))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def golfimbul_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(9, **planted, **club(b, -70, (0.7, 0.3, 0.2), (0.8, 0.4, 0.2), 5), spine=V(-4, 0, b.yaw(30)),
          hips=V(0, 0, b.yaw(10)), head=V(4, 0, b.yaw(-24)), cape=V(-2, 0, 0), mount_neck=V(6, 0, 0),
          **m.body(2, 0, 0, at=V(0, 0.01, -0.05 * h)), **rein(b, 0.0, 0.02, 0.04))
    k.key(12, 'in', **club(b, -150, (0.6, 0.05, -0.05), (0.7, 0.4, -0.2), 10), spine=V(8, 0, b.yaw(10)))
    k.key(15, 'linear', **club(b, -230, (0.75, -0.4, 0.05), (0.6, 0.4, -0.4), 24), spine=V(10, 0, b.yaw(-14)),
          head=V(4, 0, b.yaw(10)), cape=V(16, 0, 0), **m.body(-2, 0, 0, at=V(0, 0, 0)))
    k.key(20, 'out', **club(b, -300, (0.1, -0.3, 0.75), (0.8, 0.3, -0.2), -20), spine=V(-6, 0, b.yaw(-28)),
          hips=V(0, 0, b.yaw(-10)), head=V(-16, 0, b.yaw(20)), cape=V(6, 0, 0))
    resting = club(b, -50, (0.42, 0.0, 0.25), (0.9, 0.2, -0.3), 0)
    pointing = b.arm(b.off, b.near(0.4, -0.7, 0.5, b.off), b.tip(-55), (0.9, 0.1, -0.4))
    k.key(32, 'smooth', **resting, **pointing, hips_at=V(0, 0, 0.04), hips=V(0, 0, 0), spine=V(8, 0, b.yaw(-6)),
          head=V(-14, 0, b.yaw(6)), cape=V(2, 0, 0), mount_neck=V(-10, 0, 0), mount_head=V(-6, 0, 0))
    k.key(50, **pointing, spine=V(10, 0, b.yaw(4)), head=V(-2, 0, b.yaw(-6)), hips_at=V(0, 0, 0.04))
    gathered = together(*(hoof(m, leg, -0.08 + 0.05 * i, 0.4 + 0.06 * i, 88) for i, leg in enumerate(m.fore)),
                        *(m.planted(leg) for leg in m.hind))
    k.key(56, **planted, **m.body(3, 0, 0, at=V(0, 0, -0.05 * h)), hips_at=V(0, 0, 0), spine=V(12, 0, 0), head=V(4, 0, 0),
          **rein(b, 0.0, -0.02, 0.02), mount_neck=V(8, 0, 0), mount_head=V(4, 0, 0))
    k.key(65, 'out', **gathered, **m.body(-13, 0, 0, at=V(0, 0.02, 0), about=hind), mount_neck=V(-8, 0, 0),
          **club(b, -20, (0.12, 0.0, 0.8), (0.9, 0.2, -0.3)), spine=V(4, 0, 0), head=V(-18, 0, 0), cape=V(14, 0, 0))
    return into_book(rig, Clip(n, mount_grounded(rig, m, k)), 67, seconds=0.35, hold=0.4, ease='in')


CLIPS = fit({'idle': bullroarer_idle, 'victory': golfimbul_victory, 'moment': ('pose', {})}, between=True)

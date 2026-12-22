import math

from clips import (
    Body,
    Keys,
    Steed,
    arc,
    frames_for,
    haunches,
    hoof,
    into_book,
    mount_grounded,
    seated,
    sweep_dir,
    together,
    wave,
)
from rig import Clip, V

from character.common import bob
from character.eomer import restless
from character.witch_king import fire, kept


def sword(b, theta, at, yaw=0.0, elbow=(0.8, 0.4, -0.4)):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


TREAD = (('fore_l', 0.02, 0.24, 0.5), ('fore_r', 0.46, 0.24, 0.5))


def hour_idle(rig, hand='r', seconds=3.8):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 2})
    low = sword(b, 118, (0.55, -0.2, -0.35), -20)
    for f in (0, n):
        k.key(f, **low, spine=V(10, 0, b.yaw(6)), head=V(10, 0, 0), **fire(b, 0.0, 0.04, -0.1))
    k.key(22, **low, spine=V(12, 0, b.yaw(8)), head=V(12, 0, b.yaw(-6)))
    k.key(50, 'smooth', **sword(b, 10, (0.45, -0.25, 0.6), -12, (0.9, 0.3, -0.3)), spine=V(-8, 0, b.yaw(-4)),
          head=V(-20, 0, b.yaw(6)), **b.arm(b.off, b.near(0.35, -0.6, 0.25, b.off), b.tip(-6), (0.9, 0.0, -0.4)))
    k.key(78, **sword(b, 6, (0.45, -0.22, 0.64), -12, (0.9, 0.3, -0.3)), spine=V(-10, 0, b.yaw(-6)),
          head=V(-22, 0, b.yaw(-8)))
    k.key(98, 'in', **sword(b, 112, (0.5, -0.35, -0.25), -16), spine=V(12, 0, b.yaw(4)), head=V(2, 0, 0),
          **fire(b, 0.0, 0.0, -0.06))

    def pose(f):
        ch = restless(rig, m, f, n, TREAD, (), sidle=0.5, tail=0.5)
        ch.update(k(f if f < n else 0))
        laughing = max(0.0, 1 - abs(f - 64) / 16)
        ch['spine'] = ch['spine'] + V(2.5 * laughing * math.sin(math.tau * f / 6), 0, 0)
        ch['head'] = ch['head'] + V(4 * laughing * math.sin(math.tau * f / 6 - 0.6), 0, 0)
        swing = math.sin(math.tau * f / n)
        ch['mount_neck'] = ch['mount_neck'] + V(8, 0, 10 * swing)
        ch['mount_head'] = ch['mount_head'] + V(6, 0, 6 * swing)
        ch['hips'] = V(0, 0, 0)
        ch['cape'] = V(4 + 6 * bob(f, n, 2), 2 * wave(f, n, 2, 0.2), 0)
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def gate_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(8, **planted, **m.body(-3, 0, 0, at=V(0, 0.02, -0.02 * h), about=hind),
          **sword(b, -35, (0.45, 0.2, 0.65), 20, (0.8, 0.4, 0.1)), spine=V(-6, 0, b.yaw(18)), head=V(-2, 0, b.yaw(-12)),
          cape=V(-2, 0, 0), **fire(b, 0.0, 0.06, -0.02))
    for f, phi, rise, reach in ((12, 235, 20, 0.35), (15, 285, -10, 0.2), (18, 325, -22, 0.05)):
        aim, face = sweep_dir(phi, rise)
        k.key(f, 'linear', **b.arm(hand, b.near(reach, -0.62, 0.1 - 0.012 * (f - 12)), b.rig.aim(hand, aim, face),
                                   (0.7, 0.4, -0.4)))
    k.key(18, 'in', spine=V(14, 0, b.yaw(-20)), head=V(-6, 0, b.yaw(10)), cape=V(14, 6, 0),
          **m.body(3, 0, 0, at=V(0, -0.01, -0.03 * h)), mount_neck=V(8, 0, 6))
    k.key(24, 'out', spine=V(12, 0, b.yaw(-22)))
    k.key(33, 'out', **sword(b, 88, (0.3, -0.72, 0.1), 0, (0.8, 0.3, -0.4)), spine=V(12, 0, b.yaw(-10)),
          head=V(-8, 0, b.yaw(8)), cape=V(4, 0, 0), **hoof(m, 'fore_r', -0.14, 0.42, 85), mount_neck=V(6, 0, 0))
    k.key(40, 'in', **m.planted('fore_r'), **m.body(2, 0, 0, at=V(0, 0, -0.03 * h)),
          **sword(b, 90, (0.3, -0.74, 0.08), 0, (0.8, 0.3, -0.4)), mount_neck=V(12, 0, 0))
    k.key(47, 'out', **hoof(m, 'fore_l', -0.14, 0.42, 85), spine=V(14, 0, b.yaw(-10)), head=V(-4, 0, b.yaw(6)))
    k.key(54, 'in', **m.planted('fore_l'), **m.body(2, 0, 0, at=V(0, 0, -0.03 * h)),
          **sword(b, 96, (0.32, -0.68, 0.0), 0, (0.8, 0.3, -0.4)))
    book = into_book(rig, Clip(n, mount_grounded(rig, m, k)), 55, seconds=0.65, hold=0.5, ease='smooth')

    def pose(f):
        ch = book.pose(f)
        since = f - 74
        if since > 0:
            grown = min(1.0, since / 8)
            ch['spine'] = V(*ch['spine']) + V(-4 * grown, 0, 0)
            ch['head'] = V(*ch['head']) + V(-6 * grown + 2.5 * math.sin(math.tau * since / 6), 0, 0)
        return ch

    return book.with_pose(pose)


CLIPS = kept({'idle': hour_idle, 'victory': gate_victory, 'moment': ('pose', {})})

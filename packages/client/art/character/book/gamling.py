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
)
from rig import Clip, V

from character.common import bob
from character.eomer import rein, restless
from character.gamling import HORN, kept, sounding


def horn(b, theta, at, yaw=0.0, tilt=0.0, elbow=(0.9, 0.3, -0.4)):
    aim, face = arc(theta, b.yaw(yaw), b.yaw(tilt))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


WATCHFUL = (('fore_r', 0.06, 0.12, 0.3), ('fore_r', 0.18, 0.12, 0.3), ('hind_l', 0.42, 0.1, 0.1),
            ('fore_l', 0.62, 0.14, 0.4))


def dike_idle(rig, hand=HORN, seconds=3.6):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 2, 'cape': 3})
    resting = horn(b, 40, (0.35, -0.35, -0.35), 25)
    for f in (0, n):
        k.key(f, **resting, spine=V(8, 0, b.yaw(6)), head=V(-2, 6, b.yaw(10)), cape=V(2, 0, 0))
    k.key(14, 'out', **resting, spine=V(16, 0, b.yaw(20)), head=V(-8, 0, b.yaw(30)))
    k.key(34, spine=V(17, 0, b.yaw(20)), head=V(-8, 0, b.yaw(32)))
    k.key(46, 'out', **resting, spine=V(16, 0, b.yaw(-16)), head=V(-8, 0, b.yaw(-26)))
    k.key(60, spine=V(16, 0, b.yaw(-16)), head=V(-8, 0, b.yaw(-28)))
    k.key(70, 'out', **horn(b, -14, (0.35, 0.0, 0.78), 0), spine=V(-10, 0, b.yaw(8)), head=V(-14, 0, b.yaw(14)),
          cape=V(10, 0, 0))
    k.key(77, 'in', **horn(b, 60, (0.3, -0.5, 0.45), 10), spine=V(4, 0, b.yaw(2)))
    k.key(84, 'out', **horn(b, -10, (0.35, -0.02, 0.76), 0), spine=V(-8, 0, b.yaw(8)))
    k.key(91, 'in', **horn(b, 60, (0.3, -0.5, 0.45), 10), spine=V(6, 0, b.yaw(2)), head=V(-8, 0, b.yaw(8)))

    def pose(f):
        ch = restless(rig, m, f, n, WATCHFUL, ((0.68, 0.16),), sidle=0.7, arch=0.2)
        ch.update(k(f if f < n else 0))
        ch['hips'] = V(0, 0, 0)
        ch['spine'] = ch['spine'] + V(1.5 * bob(f, n, 3), 0, 0)
        ch.update(rein(b, 0.0, -0.1, 0.02 + 0.03 * bob(f, n, 3, 0.2)))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def helm_victory(rig, hand=HORN, seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m), u=0.0)
    k.key(6, **planted, **m.body(3, 0, 0, at=V(0, 0, -0.05 * h)), spine=V(12, 0, b.yaw(10)), head=V(-6, 0, 0),
          mount_neck=V(8, 0, 0), **rein(b, 0.0, -0.06, 0.02), u=0.0)
    for i, phi in enumerate(range(200, 200 + 721, 60)):
        aim, face = sweep_dir(b.yaw(-phi), 38)
        k.key(8 + 2 * i, 'linear' if i else 'smooth',
              **b.arm(hand, b.near(0.16, -0.05, 0.92), b.rig.aim(hand, aim, face), (0.7, 0.4, -0.4)))
    for i, f in enumerate((12, 20, 28)):
        leg = m.fore[i % 2]
        k.key(f - 3, **m.planted(leg))
        k.key(f, **hoof(m, leg, -0.14, 0.45, 88), **m.body(-4, 0, 0, at=V(0, 0.01, 0)), spine=V(-8, 0, b.yaw(6 - 12 * (i % 2))),
              head=V(-14, 0, 0), cape=V(14, 0, 0), mount_neck=V(-6, 0, 5 - 10 * (i % 2)))
        k.key(f + 4, 'in', **m.planted(leg), **m.body(2, 0, 0, at=V(0, 0, -0.03 * h)), mount_neck=V(4, 0, 0))
    k.key(36, **planted, **m.body(4, 0, 0, at=V(0, 0.01, -0.06 * h), about=hind), mount_neck=V(10, 0, 0),
          mount_head=V(4, 0, 0), spine=V(10, 0, 0), head=V(4, 0, 0), cape=V(2, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.06, -0.04, 0.12), b.tip(-10)), **rein(b, 0.0, -0.1, 0.03), u=0.0)
    k.key(42, u=1.0)
    ridden = mount_grounded(rig, m, lambda f: {c: v for c, v in k(f).items() if c != 'u'})
    blown = into_book(rig, Clip(n, lambda f: sounding(rig, b, ridden(f), k.value('u', f))), 38, seconds=0.5, hold=1.1,
                      ease='out')

    def pose(f):
        ch = blown.pose(f)
        since = f - 53
        if since > 0:
            swell = min(1.0, since / 6)
            shiver = swell * math.sin(math.tau * since / 7)
            ch['spine'] = V(*ch['spine']) + V(-3 * swell + 0.8 * shiver, 0, 0)
            ch['mount_neck'] = V(*ch['mount_neck']) + V(-4 * swell, 0, 2 * shiver)
            ch['cape'] = V(*ch['cape']) + V(5 * swell + 2 * shiver, 0, 0)
            for i, leg in enumerate(m.fore):
                ch[f'mount_{leg}_at'] = ch[f'mount_{leg}_at'] + V(0, 0, 0.03 * swell * math.sin(math.tau * since / 14 + i * 2))
        return ch

    return blown.with_pose(pose)


CLIPS = kept({'idle': dike_idle, 'victory': helm_victory, 'moment': ('pose', {})})

import math

from clips import (
    Body,
    Keys,
    Steed,
    arc,
    fit,
    frames_for,
    hanging,
    haunches,
    hoof,
    mount_grounded,
    seated,
    sweep_dir,
    together,
)
from clips_eomer import fury_idle, fury_victory, rein, restless, up
from rig import Clip, V
from study_clips import bob


def kept(clips):
    return hanging(hanging(fit(clips, between=True)), bone='hair')


def theoden_idle(rig, hand='r', seconds=2.0):
    return fury_idle(rig, hand, seconds, cock=(0.3, -0.2, 0.32), theta=-30.0, off=shield_low)


def shield_low(b, f, n):
    return rein(b, 0.0, -0.1, 0.02 + 0.02 * bob(f, n, 4))


def theoden_victory(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    guard = b.arm(b.off, b.near(0.0, -0.74, -0.42, b.off), elbow=(0.9, 0.1, -0.4))
    aim, face = arc(94, b.yaw(-38))
    struck = b.arm(hand, b.near(0.14, -0.76, -0.28), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    return fury_victory(rig, hand, seconds, beat='shield', guard=guard, struck=struck,
                        off_finale=rein(b, 0.0, -0.1, 0.02))


PIAFFE = (('fore_l', 0.0, 0.22, 0.4), ('hind_r', 0.0, 0.22, 0.14), ('fore_r', 0.25, 0.22, 0.4),
          ('hind_l', 0.25, 0.22, 0.14), ('fore_l', 0.5, 0.22, 0.4), ('hind_r', 0.5, 0.22, 0.14),
          ('fore_r', 0.75, 0.22, 0.4), ('hind_l', 0.75, 0.22, 0.14))


def rally_idle(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)

    def pose(f):
        ch = restless(rig, m, f, n, PIAFFE, ((0.4, 0.18),), sidle=0.5, arch=0.6)
        sweep = math.sin(math.tau * f / n)
        call = max(0.0, math.cos(math.tau * 2 * f / n - 0.6)) ** 3
        beat = 0.5 - 0.5 * math.cos(math.tau * 4 * f / n)
        ch['hips_at'] = V(0, 0, 0.01 * beat)
        ch['hips'] = V(-1, 0, b.yaw(6 * sweep))
        ch['spine'] = V(-4 - 3 * call, 0, b.yaw(14 * sweep))
        ch['head'] = V(-6 - 10 * call, 0, b.yaw(18 * sweep))
        ch['cape'] = V(6 + 4 * beat, 0, 0)
        aim, face = arc(38 + 10 * call, b.yaw(-55 * sweep + 10))
        ch.update(b.arm(hand, b.near(0.22 + 0.12 * sweep, -0.25, 0.62 + 0.18 * call), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.3)))
        ch.update(rein(b, 0.0, -0.1, 0.02 + 0.02 * beat))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def forth_victory(rig, hand='r', seconds=2.5):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    planted = together(*(m.planted(leg) for leg in m.legs))

    def blade(theta, at, yaw=0.0, elbow=(0.9, 0.3, -0.3)):
        aim, face = arc(theta, b.yaw(yaw))
        return b.arm(hand, b.near(*at), b.rig.aim(hand, aim, face), elbow)

    k.key(6, **planted, **m.body(-4, 0, 0, at=V(0, 0.03, -0.03 * h), about=hind), mount_neck=V(-6, 0, 0),
          mount_head=V(4, 0, 0), spine=V(-4, 0, b.yaw(10)), head=V(-4, 0, 0), cape=V(2, 0, 0),
          **blade(-45, (0.3, 0.15, 0.7), 10), **rein(b, 0.0, 0.02, 0.04))
    reach = together(*(hoof(m, leg, -0.3 + 0.08 * i, 0.3, 30) for i, leg in enumerate(m.fore)),
                     *(m.planted(leg) for leg in m.hind))
    k.key(13, 'out', **reach, **m.body(-3, 0, 0, at=V(0, -0.015, 0.03 * h)), mount_neck=V(-2, 0, 0),
          mount_head=V(-6, 0, 0), mount_tail=V(16, 0, 0), hips=V(3, 0, 0), spine=V(20, 0, b.yaw(-4)),
          head=V(-16, 0, 0), cape=V(22, 0, 0), **blade(80, (0.28, -0.35, 0.45), -6), **rein(b, 0.0, -0.12, 0.0))
    landed = together(*(m.planted(leg, (-0.16 + 0.06 * i) * m.reach[leg], -6) for i, leg in enumerate(m.fore)),
                      *(m.planted(leg) for leg in m.hind))
    k.key(18, 'in', **landed, **m.body(2, 0, 0, at=V(0, -0.005, -0.03 * h)), mount_neck=V(-3, 0, 0),
          mount_head=V(-2, 0, 0), spine=V(22, 0, b.yaw(-4)), **blade(88, (0.28, -0.38, 0.38), -6))
    half = together(*(hoof(m, leg, -0.08 + 0.06 * i, 0.42 + 0.06 * i, 90) for i, leg in enumerate(m.fore)),
                    *(m.planted(leg) for leg in m.hind))
    k.key(25, 'out', **half, **m.body(-15, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-14, 0, 0),
          mount_head=V(4, 0, 0), mount_tail=V(8, 0, 0), hips=V(2, 0, 0), spine=V(12, 0, 0), head=V(-14, 0, 0),
          cape=V(14, 0, 0), **rein(b, 0.0, -0.02, 0.12))
    for i, phi in enumerate(range(180, 541, 60)):
        aim, face = sweep_dir(phi, 34)
        k.key(22 + 3 * i, 'linear' if i else 'smooth',
              **b.arm(hand, b.near(0.22, 0.0, 0.95), b.rig.aim(hand, aim, face), (0.7, 0.4, -0.4)))
    k.key(36, **m.body(-12, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(10, 0, 0))
    k.key(43, 'in', **planted, **m.body(3, 0, 0, at=V(0, 0, -0.04 * h)), mount_neck=V(8, 0, 0), mount_head=V(2, 0, 0),
          mount_tail=V(4, 0, 0), spine=V(8, 0, 0), head=V(-4, 0, 0), cape=V(2, 0, 0), **up(b, 20, 0.7, out=0.15))
    proud = dict(m.stance(), mount_neck=V(-10, 0, 0), mount_head=V(10, 0, 0), mount_tail=V(6, 0, 0))
    k.key(54, 'out', **proud, hips=V(-2, 0, 0), spine=V(-12, 0, 0), head=V(-26, 0, b.yaw(-6)), cape=V(12, 0, 0),
          **up(b, -4, 1.0, out=0.1), **rein(b, 0.0, -0.04, 0.08))
    k.key(n, spine=V(-10, 0, 0), head=V(-22, 0, b.yaw(-6)), mount_neck=V(-8, 0, 0), cape=V(5, 0, 0))
    return Clip(n, mount_grounded(rig, m, k))


OPTIONS = {
    'a': kept({'idle': theoden_idle, 'victory': theoden_victory}),
    'b': kept({'idle': rally_idle, 'victory': forth_victory}),
}

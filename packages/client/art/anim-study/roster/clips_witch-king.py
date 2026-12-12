import math

from clips import Body, Keys, Steed, arc, fit, frames_for, haunches, hoof, mount_grounded, seated, together
from clips_eomer import darting, fury_idle, fury_victory, restless, up
from rig import Clip, V
from study_clips import bob


def kept(clips):
    return fit(clips, between=True)


def fire(b, x=0.0, y=0.0, z=0.0):
    return b.arm(b.off, b.wrist(b.off, x, y, z))


def wk_idle(rig, hand='r', seconds=2.0):
    return fury_idle(rig, hand, seconds, cock=(0.4, -0.1, 0.4), theta=-28.0,
                     off=lambda b, f, n: fire(b, 0.02, -0.04, 0.03 + 0.04 * bob(f, n, 4)))


def wk_victory(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    cocked = b.arm(hand, b.near(0.38, 0.1, 0.7), b.rig.aim(hand, *arc(-35)), (0.9, 0.2, -0.3))
    aim, face = arc(138, b.yaw(20))
    struck = b.arm(hand, b.near(0.5, -0.15, -0.28), b.rig.aim(hand, aim, face), (0.6, 0.4, -0.4))
    return fury_victory(rig, hand, seconds, out=0.35, wide=0.75, cocked=cocked, struck=struck,
                        guard=fire(b, 0.04, -0.02, 0.06), off_finale=fire(b, 0.04, -0.08, 0.1))


HEAVY = (('fore_l', 0.05, 0.22, 0.5), ('fore_r', 0.55, 0.22, 0.5))


def dread_idle(rig, hand='r', seconds=2.8):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)

    def pose(f):
        ch = restless(rig, m, f, n, HEAVY, (), sidle=0.5, tail=0.6)
        swing = 14 * math.sin(math.tau * f / n + 0.5)
        ch['mount_neck'] = ch['mount_neck'] + V(12, 0, swing)
        ch['mount_head'] = ch['mount_head'] + V(6, 0, 0.5 * swing)
        thrust = max(0.0, math.sin(math.tau * 2 * f / n)) ** 2
        look = darting(f, n, (-18, 16), 0.5)
        ch['hips'] = V(-2, 0, 0.2 * look)
        ch['spine'] = V(-4 + 10 * thrust, 0, 0.4 * look - 8 * thrust)
        ch['head'] = V(-6 - 2 * thrust, 0, 0.6 * look)
        heft = bob(f, n, 2, 0.3) ** 3
        ch.update(b.arm(hand, b.wrist(hand, 0.04, 0.02 + 0.16 * thrust, 0.04 + 0.08 * heft + 0.06 * thrust),
                        b.tip(-6 - 12 * heft - 20 * thrust)))
        held = b.wrist(b.off, -0.02, -0.06, 0.04)
        ch.update(b.arm(b.off, held.lerp(b.near(0.12, -0.78, 0.4, b.off), thrust), b.tip(10 * thrust),
                        elbow=(0.9, -0.1, -0.4)))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def whirl_victory(rig, hand='r', seconds=2.6):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    planted = together(*(m.planted(leg) for leg in m.legs))
    k.key(6, **planted, **m.body(-4, 0, 0, at=V(0, 0.02, -0.04 * h), about=hind), mount_neck=V(6, 0, 0),
          spine=V(8, 0, b.yaw(10)), head=V(2, 0, 0), **fire(b, 0.0, 0.06, -0.04))

    def pawing(i):
        return together(*(hoof(m, leg, -0.1 + 0.06 * ((i + j) % 2), 0.48 + 0.08 * ((i + j) % 2), 92)
                          for j, leg in enumerate(m.fore)), *(m.planted(leg) for leg in m.hind))

    k.key(14, 'out', **pawing(0), **m.body(-17, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-12, 0, 0),
          mount_head=V(-6, 0, 0), mount_tail=V(8, 0, 0), spine=V(12, 0, 0), head=V(-16, 0, 0),
          **fire(b, 0.1, 0.02, 0.08))
    side = b.near(0.5, -0.05, 0.42)
    for i, theta in enumerate(range(0, 721, 60)):
        aim, face = arc(theta)
        f = 10 + 3 * i
        k.key(f, 'linear' if i else 'smooth', **b.arm(hand, side, b.rig.aim(hand, aim, face), (0.4, 0.5, -0.8)))
        if 14 < f < 44 and i % 2:
            k.key(f, **pawing(i // 2), spine=V(12, 0, b.yaw(4 * (1 if i % 4 == 1 else -1))))
    k.key(44, **m.body(-15, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(10, 0, 0))
    k.key(50, 'in', **planted, **m.body(4, 0, 0, at=V(0, 0, -0.05 * h)), mount_neck=V(10, 0, 0), mount_head=V(4, 0, 0),
          mount_tail=V(4, 0, 0), spine=V(6, 0, 0), head=V(-4, 0, 0), **up(b, -10, 0.9, out=0.35))
    menace = dict(m.stance(), mount_neck=V(12, 0, 0), mount_head=V(8, 0, 0), mount_tail=V(-2, 0, 0))
    k.key(60, 'out', **menace, spine=V(10, 0, b.yaw(-10)), head=V(2, 0, b.yaw(-4)), **up(b, -12, 0.98, out=0.35),
          **b.arm(b.off, b.wrist(b.off, -0.02, -0.48, 0.16), b.tip(10), (0.9, -0.1, -0.4)))
    k.key(n, spine=V(9, 0, b.yaw(-10)), head=V(3, 0, b.yaw(-4)), mount_neck=V(13, 0, 0))
    return Clip(n, mount_grounded(rig, m, k))


OPTIONS = {
    'a': kept({'idle': wk_idle, 'victory': wk_victory}),
    'b': kept({'idle': dread_idle, 'victory': whirl_victory}),
}

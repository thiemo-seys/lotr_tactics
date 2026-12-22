import math

from clips import Body, Keys, Steed, arc, frames_for, haunches, hoof, into_book, mount_grounded, seated, together
from rig import Clip, V

from character.eomer import rein, restless
from character.theoden import PIAFFE, kept


def blade(b, theta, at, yaw=0.0, elbow=(0.9, 0.3, -0.3)):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


def fluttering(f, n, ch, k=1.0):
    for bone, phase, most in (('cloak_mid', 0.1, 5), ('cloak_end', 0.25, 9)):
        ch[bone] = V(k * most * (0.5 + 0.5 * math.sin(math.tau * (3 * f / n - phase))), 0,
                     k * 0.4 * most * math.sin(math.tau * (2 * f / n - phase)))
    return ch


def dawn_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    pawing = PIAFFE[:1] + PIAFFE[4:5]

    def pose(f):
        ch = restless(rig, m, f, n, pawing, ((0.62, 0.2),), sidle=0.35, arch=0.9)
        look = math.sin(math.tau * f / n)
        reach = 0.5 - 0.5 * math.cos(math.tau * f / n)
        ch['hips_at'] = V(0, 0, 0)
        ch['hips'] = V(0, 0, b.yaw(3 * look))
        ch['spine'] = V(-6 + 12 * reach, 0, b.yaw(8 * look))
        ch['head'] = V(-6 - 6 * reach, 0, b.yaw(16 * look))
        ch['cape'] = V(4 + 8 * reach, 0, 0)
        ch.update(blade(b, 8 + 62 * reach, (0.22, -0.2 - 0.35 * reach, 0.55 - 0.05 * reach), 6 * look))
        ch.update(rein(b, 0.0, -0.06, 0.05))
        return fluttering(f, n, ch)

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def red_day_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(8, **planted, **m.body(4, 0, 0, at=V(0, 0.02, -0.05 * h)), mount_neck=V(12, 0, 0), mount_head=V(6, 0, 0),
          spine=V(10, 0, 0), head=V(-6, 0, 0), cape=V(6, 0, 0), **blade(b, 60, (0.25, -0.35, 0.3)), **rein(b))
    raised = together(*(hoof(m, leg, -0.08 + 0.06 * i, 0.4 + 0.08 * i, 90) for i, leg in enumerate(m.fore)),
                      *(m.planted(leg) for leg in m.hind))
    k.key(20, 'out', **raised, **m.body(-15, 0, 0, at=V(0, 0.02, 0), about=hind), mount_neck=V(-12, 0, 0),
          mount_head=V(4, 0, 0), mount_tail=V(10, 0, 0), spine=V(8, 0, 0), head=V(-14, 0, 0), cape=V(16, 0, 0),
          cloak_mid=V(12, 0, 0), cloak_end=V(16, 0, 0), **blade(b, -12, (0.12, -0.05, 0.95)), **rein(b, 0, -0.04, 0.1))
    k.key(36, **raised, **m.body(-13, 0, 0, at=V(0, 0.02, 0), about=hind), spine=V(4, 0, 0),
          **blade(b, 10, (0.12, -0.1, 0.95)))
    k.key(43, 'in', **planted, **m.body(3, 0, 0, at=V(0, 0, -0.04 * h)), mount_neck=V(8, 0, 0), spine=V(12, 0, 0),
          cape=V(6, 0, 0), cloak_mid=V(0, 0, 0), cloak_end=V(0, 0, 0), **blade(b, 50, (0.2, -0.4, 0.5)))
    charge = into_book(rig, Clip(n, mount_grounded(rig, m, k)), 44, seconds=0.4, hold=0.6, ease='out')

    def pose(f):
        ch = charge.pose(f)
        if f > 56:
            for bone, phase, most in (('cloak_mid', 0.1, 4), ('cloak_end', 0.3, 7)):
                ch[bone] = V(*ch[bone]) + V(most * math.sin(math.tau * ((f - 56) / 14 - phase)) * min(1, (f - 56) / 6), 0, 0)
        return ch

    return charge.with_pose(pose)


CLIPS = kept({'idle': dawn_idle, 'victory': red_day_victory})

"""Khamûl's idle and victory, "The hunter" (../README.md, Idle and victory).

- idle: The horse casting about with its head low like a hound, pawing, as he hunches forward, the
  hood sweeping the field, snapping round and sniffing, the sword held low.
- victory: The horse rears and wheels as he throws back his hood and shrieks, shuddering, claw
  raised; down with a stamp, then he leans out and points the sword at the next prey.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, Steed, arc, fit, frames_for, haunches, hoof, mount_grounded, seated, together, wave
from rig import Clip, V
from character.eomer import darting, rein, restless, wheeled


def kept(clips):
    """His clips' wrapping (units/khamul.py)."""
    return fit(clips, between=True)


def low_blade(b, reach=0.0):
    """The sword held low out at his right, its point down and ahead past the horse's shoulder."""
    aim, face = arc(122 - 12 * reach, b.yaw(-10))
    return b.arm(b.hand, b.near(0.42, -0.25 - 0.12 * reach, -0.3 + 0.1 * reach), b.rig.aim(b.hand, aim, face),
                 (0.7, 0.4, -0.3))


def hunt_idle(rig, hand='r', seconds=3.0):
    """On the scent: the black horse casting about with its head low like a hound, pawing; Khamûl
    hunched forward, the hood thrust out and sweeping slowly across the field, snapping round to one
    side and the other and sniffing, the sword held low out at his right, the claw on the rein
    reaching ahead."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    stamps = (('fore_r', 0.1, 0.16, 0.4), ('fore_r', 0.3, 0.14, 0.3), ('fore_l', 0.62, 0.16, 0.4))

    def pose(f):
        ch = restless(rig, m, f, n, stamps, ((0.78, 0.18),), sidle=0.6)
        cast = 22 * math.sin(math.tau * f / n)
        ch['mount_neck'] = ch['mount_neck'] + V(14, 0, 0.6 * cast)
        ch['mount_head'] = ch['mount_head'] + V(10, 0, 0.5 * cast)
        look = darting(f, n, (-30, -24, 30, 22, 0, -6), 0.2)
        sniff = math.sin(math.tau * 6 * f / n) * 4 * (1 - abs(look) / 40)
        ch['hips'] = V(4, 0, 0.2 * look)
        ch['spine'] = V(20, 0, 0.35 * look)
        ch['head'] = V(4 + sniff, 0, 0.7 * look)
        ch.update(low_blade(b, 0.3 + 0.3 * wave(f, n, 2, 0.2)))
        ch.update(rein(b, 0.0, -0.14, 0.06 + 0.02 * wave(f, n, 2)))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def shriek_victory(rig, hand='r', seconds=2.6):
    """The Nazgûl's cry: the horse rears high and wheels round on its haunches as he throws back his
    hood and shrieks, shuddering, the claw raised, the sword held low; down with a stamp as it wheels
    back; then he leans out over its neck, the hood thrust forward and the sword levelled down at the
    next prey, the horse's head low, held."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m), spin=0.0)
    planted = together(*(m.planted(leg) for leg in m.legs))
    aim, face = arc(70, b.yaw(-25))  # swung out wide of the body on its way down
    k.key(3, **b.arm(hand, b.near(0.52, -0.18, 0.05), b.rig.aim(hand, aim, face), (0.7, 0.4, -0.3)))
    k.key(7, **planted, **m.body(-4, 0, 0, at=V(0, 0.02, -0.04 * h), about=hind), mount_neck=V(8, 0, 0),
          spine=V(20, 0, 0), head=V(8, 0, 0), **low_blade(b), **rein(b, 0.0, -0.06, 0.0), spin=0.0)

    def pawing(i):
        return together(*(m.foot(leg, V(0, (-0.12 + 0.06 * ((i + j) % 2)) * h, (0.52 + 0.07 * ((i + j) % 2)) * h),
                                 95 - 15 * ((i + j) % 2)) for j, leg in enumerate(m.fore)))

    claw = b.arm(b.off, b.near(0.3, -0.25, 0.75, b.off), elbow=(0.6, 0.4, -0.6))
    k.key(16, 'out', **pawing(0), **m.body(-27, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-14, 0, 0),
          mount_head=V(-10, 0, 0), mount_tail=V(6, 0, 0), spine=V(14, 0, 0), hips=V(2, 0, 0), head=V(-34, 0, 0),
          **claw, **low_blade(b, -0.2), spin=-0.5)
    for i, f in enumerate(range(19, 35, 2)):  # shuddering with the shriek
        s = 1 if i % 2 else -1
        k.key(f, **pawing(i // 2 + 1), spine=V(14, 3 * s, 2 * s), head=V(-34, -4 * s, 5 * s),
              **m.body(-27 + s, s, 0, at=V(0, 0.02, 0.0), about=hind),
              **hoof(m, m.hind[i % 2], 0.0, 0.1, 25), **m.planted(m.hind[(i + 1) % 2]))
    k.key(36, **together(*(m.planted(leg) for leg in m.hind)))
    k.key(36, **m.body(-24, 0, 0, at=V(0, 0.02, 0.0), about=hind), spin=-0.55)
    k.key(42, 'in', **planted, **m.body(3, 0, 0, at=V(0, 0, -0.04 * h)), mount_neck=V(10, 0, 0), mount_head=V(4, 0, 0),
          spine=V(8, 0, 0), head=V(-4, 0, 0), **rein(b, 0.0, -0.08, 0.04), spin=-0.05)
    # Leaning out, the hood thrust forward, the sword levelled at the next prey.
    aim, face = arc(100, b.yaw(-14))
    point = b.arm(hand, b.near(0.38, -0.42, 0.05), b.rig.aim(hand, aim, face), (0.7, 0.4, -0.3))
    stalking = dict(m.stance(), mount_neck=V(16, 0, 0), mount_head=V(10, 0, 0), mount_tail=V(-4, 0, 0))
    k.key(56, 'out', **stalking, hips=V(4, 0, 0), spine=V(24, 0, b.yaw(-4)), head=V(6, 0, b.yaw(4)), **point,
          **rein(b, 0.0, -0.16, 0.06), spin=0.0)
    k.key(n, spine=V(23, 0, b.yaw(-4)), head=V(4, 0, b.yaw(6)), mount_neck=V(15, 0, 0))

    def pose(f):
        ch = k(f)
        spin = ch.pop('spin')
        return wheeled(m, ch, 60.0 * spin)

    return Clip(n, mount_grounded(rig, m, pose))


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = kept({'idle': hunt_idle, 'victory': shriek_victory})

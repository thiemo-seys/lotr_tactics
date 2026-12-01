"""Sharku's options in the roster study (README.md here), tweened as his clips are (units/sharku.py:
tweened()): the warg under him with its jaw, his blade in his right hand and the rein in his left. A is
the Berserker on wargback (clips_eomer.py): the warg pawing, snarling and tossing its head, Sharku
crouched over its neck with the blade cocked; the warg rears as he roars with his arms flung wide,
its jaws open, then the blade pumped twice and raised. B is the warg-chief: the warg stalking low,
slinking from side to side with its jaws snapping, as Sharku sits back cackling and waves his blade;
then the warg sits back and howls as he laughs and brandishes the blade over his head.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw).
"""

import math

from clips import Body, Keys, Steed, arc, frames_for, hinged, mount_grounded, seated, together, tweened, wave
from clips_eomer import fury_idle, fury_victory, rein, restless, up
from rig import Clip, V
from study_clips import bob

PAWS = (('fore_l', 0.02, 0.2, 0.4), ('fore_r', 0.27, 0.2, 0.35), ('fore_l', 0.52, 0.2, 0.4),
        ('hind_r', 0.78, 0.14, 0.12))


def sharku_idle(rig, hand='r', seconds=2.0):
    """The Berserker on wargback: the warg pawing, snarling and tossing its head, Sharku crouched over
    its neck with the blade cocked by his head."""
    return fury_idle(rig, hand, seconds, stamps=PAWS, cock=(0.48, -0.2, 0.3), theta=-30.0, jaw=14.0)


def sharku_victory(rig, hand='r', seconds=2.4):
    """The warg rears, its jaws open, as he roars with his arms flung wide; the blade pumped twice and
    raised."""
    return fury_victory(rig, hand, seconds, rear=0.6, out=0.3, wide=0.8, jaw=16.0)


# B: the warg-chief --------------------------------------------------------------------------------


def jaw(rig, degrees):
    """The warg's jaw opened `degrees` (shut when negative), as a channel."""
    return {'mount_jaw': hinged(rig, 'mount_jaw', degrees)}


def blade_circling(b, f, n, high=0.45, cycles=2):
    """The blade waved in loose circles up by his head, `cycles` a loop."""
    c, s = math.cos(math.tau * cycles * f / n), math.sin(math.tau * cycles * f / n)
    aim, face = arc(-5 + 25 * s, b.yaw(10 * c))
    return b.arm(b.hand, b.near(0.46 + 0.08 * c, -0.12, high + 0.08 * s), b.rig.aim(b.hand, aim, face),
                 (0.9, 0.3, -0.4))


def prowl_idle(rig, hand='r', seconds=2.4):
    """The warg stalking low, its head down and swinging, slinking from side to side and kneading the
    ground, its jaws snapping twice a loop; Sharku sitting back on it, cackling, his head bobbing and his
    shoulders shaking, the blade waved in loose circles by his head, the rein hand jerking."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    kneads = (('fore_l', 0.1, 0.18, 0.22), ('fore_r', 0.6, 0.18, 0.22))

    def pose(f):
        ch = restless(rig, m, f, n, kneads, (), sidle=1.1, low=1.0)
        swing = 8 * math.sin(math.tau * f / n)
        ch['mount_neck'] = ch['mount_neck'] + V(4, 0, swing)
        ch['mount_head'] = ch['mount_head'] + V(-4, 0, 0.6 * swing)
        snap = max(max(0.0, math.sin(math.tau * (f / n - 0.3) * 2)) ** 4, 0.0)  # wide, then shut quick
        ch.update(jaw(rig, 4 + 16 * snap - 6 * (1 - snap)))
        laugh = math.sin(math.tau * 8 * f / n)
        ch['hips'] = V(-3, 0, 0)
        ch['spine'] = V(-6 + 2 * laugh, 3 * math.sin(math.tau * 4 * f / n), 6 * wave(f, n, 1))
        ch['head'] = V(-12 + 6 * laugh, 0, 10 * wave(f, n, 1, 0.2))
        ch.update(blade_circling(b, f, n))
        ch.update(rein(b, 0.0, -0.04 + 0.04 * bob(f, n, 4), 0.06))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def howl_victory(rig, hand='r', seconds=2.4):
    """The warg sits back on its haunches and howls, its head thrown up and its jaws wide, and holds it;
    Sharku, leaning back with it, cackles and shakes, waving the blade round over his head, then holds
    it up."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = sum((m.fetlock[leg] for leg in m.hind), V(0, 0, 0)) / len(m.hind) + V(0, 0, 0.15 * h)
    k = Keys(lag={'head': 1, 'mount_head': 2, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    planted = together(*(m.planted(leg) for leg in m.legs))
    k.key(8, **planted, **m.body(-8, 0, 0, at=V(0, 0.05 * h, -0.12 * h), about=hind), mount_neck=V(8, 0, 0),
          mount_head=V(6, 0, 0), mount_tail=V(-6, 0, 0), **jaw(rig, -10), spine=V(14, 0, 0), head=V(0, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.06, 0.0, -0.06), b.tip(-6)), **rein(b, 0.0, 0.02, 0.0))
    howling = dict(**m.body(-14, 0, 0, at=V(0, 0.08 * h, -0.2 * h), about=hind), mount_neck=V(-46, 0, 0),
                   mount_head=V(-34, 0, 0), mount_tail=V(-10, 0, 0), **jaw(rig, 10))
    k.key(17, 'out', **howling, spine=V(4, 0, 0), head=V(-20, 0, 0), **up(b, -10, 0.9, out=0.3),
          **rein(b, 0.0, -0.08, 0.1))
    # Cackling, shaking with it, the blade waved round over his head.
    for i, f in enumerate(range(20, 56, 3)):
        s = 1 if i % 2 else -1
        t = (f - 20) / 36
        aim, face = arc(-15 + 25 * math.sin(math.tau * t * 2), b.yaw(20 * math.cos(math.tau * t * 2)))
        k.key(f, spine=V(4 + 3 * s, 3 * s, 4 * math.sin(math.tau * t)), head=V(-22 + 7 * s, 3 * s, 0),
              **b.arm(hand, b.near(0.3 + 0.08 * math.cos(math.tau * t * 2), -0.05, 0.85 + 0.08 * math.sin(math.tau * t * 2)),
                      b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4)),
              mount_neck=V(-46 - 4 * t, 0, 0), mount_head=V(-34 - 4 * t, 0, 0))
    k.key(62, 'out', spine=V(6, 0, 0), head=V(-18, 0, b.yaw(8)), **up(b, -6, 0.98, out=0.3),
          mount_neck=V(-50, 0, 0), mount_head=V(-38, 0, 0), **jaw(rig, 12))
    k.key(n, spine=V(5, 0, 0), head=V(-17, 0, b.yaw(8)), mount_neck=V(-52, 0, 0), mount_head=V(-40, 0, 0))
    return Clip(n, mount_grounded(rig, m, k))


OPTIONS = {
    'a': tweened({'idle': sharku_idle, 'victory': sharku_victory}),
    'b': tweened({'idle': prowl_idle, 'victory': howl_victory}),
}

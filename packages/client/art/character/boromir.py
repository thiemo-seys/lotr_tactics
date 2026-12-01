"""Boromir's idle and victory, "Horn of Gondor" (../README.md, Idle and victory).

- idle: Loosening his sword arm, the blade swung in a figure of eight at his side, his weight
  rocking with it, chin up.
- victory: The horn to his lips and the sword thrust up in a long blast that shakes him, then both
  arms flung up high, the horn in his fist.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from mathutils import Quaternion, Vector
from rig import Clip, V, turn_of
from character.common import axe_up, bob, feet


FIT = {'between': True}


def eight_idle(rig, hand='r', seconds=2.4):
    """Loosening his sword arm: the sword swung in a figure of eight out at his side, twice a loop,
    his weight rocking with it from foot to foot, the shoulders rolling, the horn held up at his chest,
    chin up and the head turning to watch the foe."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        phi = math.tau * 2 * u
        shift = wave(f, n, 2, 0.1)
        ch = feet(b, V(0.03, 0, 0), V(-0.03, 0, 0))
        ch['hips_at'] = V(0.05 * leg * shift, 0, -0.08 * leg + 0.02 * leg * bob(f, n, 4))
        ch['hips'] = V(3, -4 * shift, b.yaw(-4) + 6 * wave(f, n, 2))
        ch['spine'] = V(4 + 3 * math.cos(phi), 5 * shift, b.yaw(-6) + 10 * wave(f, n, 2))
        ch['head'] = V(-8, -3 * shift, b.yaw(6) + 16 * wave(f, n, 1, 0.3) - 6 * wave(f, n, 2))
        ch['cape'] = V(2 + 4 * abs(math.sin(phi)), -5 * shift, 0)
        theta = 95 + 75 * math.sin(phi)  # the blade down in front, up behind, and down again
        aim, edge = arc(theta, b.yaw(-28 * math.sin(2 * phi)))
        at = b.near(0.42 + 0.06 * math.cos(2 * phi), -0.4 - 0.12 * math.cos(phi), -0.25 + 0.12 * math.sin(phi))
        ch.update(b.arm(hand, at, b.rig.aim(hand, aim, edge), (0.8, 0.5, -0.4)))
        ch.update(b.arm(b.off, b.wrist(b.off, 0.0, -0.1, -0.1 + 0.04 * shift)))
        return ch

    return Clip(n, pose, loop=True)


def horn_victory(rig, hand='r', seconds=2.5):
    """The Horn of Gondor: a breath drawn, crouched; then drawn up tall, the horn to his lips and the
    sword thrust up high, head back, a long blast that shakes him; then the horn lowered and both
    arms flung up high, the horn in his fist, roaring, held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    mouth, piece, wrist = rig.joint('mouth'), rig.joint('mouthpiece'), rig.joint(f'wrist_{off}')
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(7, hips_at=V(0, 0, -0.08 * leg), spine=V(10, 0, 0), head=V(6, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0.08, -0.05), b.tip(-12)))
    k.key(14, 'out', hips_at=V(0, 0, 0.012 * leg), hips=V(-2, 0, 0), spine=V(-10, 0, b.yaw(-4)),
          head=V(-16, 0, b.yaw(-6)), cape=V(8, 0, 0), **axe_up(b, 0.97, -4, out=0.15))
    for i, f in enumerate(range(17, 41, 2)):
        s = 1 if i % 2 else -1
        k.key(f, 'linear', hips_at=V(0, 0, (0.012 + 0.006 * s) * leg), spine=V(-11 + s, 1.5 * s, b.yaw(-4)),
              head=V(-17 + 1.5 * s, -1.5 * s, b.yaw(-6)), cape=V(8 + 2 * s, 0, 0), **axe_up(b, 0.97 + 0.015 * s, -4, out=0.15))
    k.key(44, hips_at=V(0, 0, -0.07 * leg), spine=V(8, 0, 0), head=V(0, 0, 0), cape=V(-2, 0, 0),
          **axe_up(b, 0.7, -10, out=0.3))
    k.key(51, 'out', hips_at=V(0, 0, 0.005 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, -12, out=0.45), **b.arm(off, b.near(0.45, -0.05, 0.95, off), elbow=(0.9, 0.2, -0.3),
                                                      world=0.0))
    k.key(n, hips_at=V(0, 0, -0.005 * leg), spine=V(-12, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0),
          **axe_up(b, 0.96, -10, out=0.45), **b.arm(off, b.near(0.42, -0.05, 0.92, off), world=0.0))
    # How far the horn is from where it rests on the chest to the lips, as the `horn` style does it.
    at_lips = Keys().key(5, u=0.0).key(13, 'out', u=1.0).key(40, u=1.0).key(46, 'smooth', u=0.0)
    lifted = turn_of((-10, 0, 0))

    def pose(f):
        ch = k(f)
        u = at_lips.value('u', f)
        if u > 0:  # between where the keys hold it on the chest and the lips, in the model's frame
            motions = rig.solve(ch)
            chest, head = motions['spine'], motions['head']
            sounding = head.turn @ lifted
            at = head(mouth) + head.turn @ V(0, -0.012, 0) - sounding @ (piece - wrist)  # just clear of the beard
            ch[f'hand_{off}_at'] = chest(Vector(ch[f'hand_{off}_at'])).lerp(at, u)
            ch[f'hand_{off}_aim'] = (chest.turn @ Quaternion(ch[f'hand_{off}_aim'])).slerp(sounding, u)
            ch[f'elbow_{off}'] = chest.turn @ Vector(ch.get(f'elbow_{off}', b.rest[f'elbow_{off}']))
            ch[f'hand_{off}_world'] = 1.0
        return ch

    return Clip(n, pose)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = fit({'idle': eight_idle, 'victory': horn_victory}, **FIT)

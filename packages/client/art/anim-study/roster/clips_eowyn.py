"""Éowyn's options in the roster study (README.md here), and the helpers for a Rohirrim on foot with a
round shield on the left arm that Háma's borrow (clips_hama.py).

A is Gimli's Berserker (../study_clips.py) as it is, the sword in place of the axe: the low, wide
crouch and the bounce, the sword cocked by her head and the shield up; the roar with the arms flung
wide, then the sword beaten twice on the shield and raised.

B is the shieldmaiden who stood before the Witch-king: a duellist's guard, the weight rocking forward
and back over her front foot, the sword's point circling at the foe's face over the shield; winning,
she brings the sword up before her face in a salute, sweeps it down and round at her side, then
stamps forward and thrusts it high with the shield before her, head thrown back.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. The sword is in the right hand.
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from study_clips import axe_up, berserker_idle, berserker_victory, shield_at


def fitted(**clips):
    """The clips fitted as Éowyn's are, kept in their room between frames too."""
    return fit(clips, between=True)


def duel_idle(rig, hand='r', seconds=2.4):
    """A duellist's guard, the left foot forward under the shield: the weight rocking forward over it
    and back twice a loop, the front foot sliding with it, the sword raised before her with its
    point circling at the foe's face, the head steady on the foe and the body turned behind the shield."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        rock = wave(f, n, 2)  # forward on the rise
        ch = {}
        ch[f'foot_{b.off}_at'] = b.rest[f'foot_{b.off}_at'] + b.out(0.03, -0.09 - 0.04 * max(rock, 0.0), 0, b.off)
        ch[f'foot_{hand}_at'] = b.rest[f'foot_{hand}_at'] + b.out(0.03, 0.08, 0)
        ch['hips_at'] = V(0, -0.045 * leg * rock, -0.12 * leg + 0.02 * leg * abs(rock))
        ch['hips'] = V(3 + 2 * rock, 0, b.yaw(14))
        ch['spine'] = V(8 + 5 * rock, 2.0 * wave(f, n, 1), b.yaw(6) + 3 * wave(f, n, 1, 0.2))
        ch['head'] = V(-8 - 4 * rock, 0, b.yaw(-18) + 6 * wave(f, n, 1, 0.4))
        ch['cape'] = V(-2 + 6 * rock, 0, 0)
        c, s = math.cos(math.tau * f / n * 2), math.sin(math.tau * f / n * 2)
        aim, face = arc(44 + 10 * s, b.yaw(-4 + 10 * c))
        ch.update(b.arm(hand, b.near(0.14 + 0.05 * c, -0.5 - 0.05 * rock, -0.02 + 0.05 * s),
                        b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4)))
        ch.update(shield_at(b, -0.1, -0.62 - 0.03 * rock, -0.4))
        return ch

    return Clip(n, pose, loop=True)


def defiant_victory(rig, hand='r', seconds=2.4):
    """The sword brought up before her face in a salute, her head bowed to it; swept down and round
    in a great circle at her side; then a stamp forward on the left foot, the sword thrust up high and
    the shield before her, her head thrown back, and held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    salute = b.arm(hand, b.near(-0.42, -0.62, -0.05), b.rig.aim(hand, *arc(-4)), (0.9, 0.1, -0.5))
    guard = shield_at(b, -0.12, -0.55, -0.45)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(10, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-4, 0, 0), head=V(12, 0, 0), cape=V(2, 0, 0),
          **salute, **guard)
    k.key(16, head=V(14, 0, 0))
    # The circle at her side: down past her hip and round behind and up, the blade's edge leading.
    side = b.near(0.4, -0.15, -0.25)
    steps = [(20, 100), (23, 160), (26, 220), (29, 290), (32, 340)]
    for i, (f, theta) in enumerate(steps):
        aim, face = arc(theta, b.yaw(-70))
        k.key(f, 'linear' if i else 'in', **b.arm(hand, side, b.rig.aim(hand, aim, face), (0.5, 0.5, -0.7)),
              spine=V(4, 0, b.yaw(10)), head=V(0, 0, b.yaw(14)), hips_at=V(0, 0, -0.06 * leg))
    stamp = {f'foot_{b.off}_at': b.rest[f'foot_{b.off}_at'] + b.out(0.02, -0.12, 0, b.off)}
    k.key(37, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(0, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.near(0.3, -0.15, 0.4), b.rig.aim(hand, *arc(-40)), (0.9, 0.2, -0.3)),
          **{f'foot_{b.off}_at': b.rest[f'foot_{b.off}_at'] + b.out(0.02, -0.06, 0.1 * leg, b.off)})
    k.key(42, 'in', hips_at=V(0, -0.02, -0.05 * leg), **stamp)
    k.key(46, 'out', hips_at=V(0, -0.02, -0.02 * leg), spine=V(-12, 0, 0), head=V(-26, 0, 0), cape=V(16, 0, 0),
          **axe_up(b, 0.98, -4, out=0.2), **shield_at(b, -0.1, -0.6, -0.3))
    k.key(54, spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(8, 0, 0), **axe_up(b, 0.94, 0, out=0.2))
    k.key(n, hips_at=V(0, -0.02, -0.03 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(4, 0, 0),
          **axe_up(b, 0.95, 0, out=0.2))
    return Clip(n, k)


OPTIONS = {
    'a': fitted(idle=berserker_idle, victory=berserker_victory),
    'b': fitted(idle=duel_idle, victory=defiant_victory),
}

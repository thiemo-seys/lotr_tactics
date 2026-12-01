"""Uglúk's options in the roster study (README.md here): the Uruk-hai's captain, upright and broad, a
cleaver held up in his right fist and a tall shield bearing the White Hand on his left arm
(units/ugluk.py).

A, Berserker: Gimli's Berserker as chosen (../study_clips.py), which fits a blade and a shield as it
fits an axe and a shield, the blow brought further across onto his shield: the low, wide crouch bouncing on his toes, the cleaver cocked by his head
and the shield up; the roar with the arms flung wide that shakes him, the cleaver beaten twice on the
shield, and raised.

B, In character: "We are the fighting Uruk-hai!" A captain who drives his Orcs on with his fist:
standing tall and glaring round him, he stamps on the spot, left and right, punching the shield out
with each stamp and rolling the cleaver at his side; then two stamps and two shield-bashes at the
fallen foe, the cleaver thrust up and pumped twice as he bellows, and brought down to point at the
next foe, the shield up.

Both are fitted as his shipped clips are (fit(between=True)).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from study_clips import axe_up, berserker_idle, feet, shield_at


def berserker_victory(rig, hand='r', seconds=2.2):
    """Gimli's Berserker victory (../study_clips.py), the blow brought across onto the shield before
    him: a crouch, then a roar, arms flung wide, the cleaver and the shield high, head thrown back and
    the body shaking with it; then the cleaver beaten twice on the shield's face, and held high as he
    roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.55, -20, out=0.7), **shield_at(b, 0.72, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))}
    guard = shield_at(b, -0.2, -0.6, -0.3)
    cocked = b.arm(hand, b.near(0.3, -0.15, 0.55), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
    aim, face = arc(80, b.yaw(-60))
    beat = b.arm(hand, b.near(-0.1, -0.8, -0.1), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(20, 0, 0), head=V(4, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.1, -0.08, -0.04), b.tip(0)), **shield_at(b, -0.1, -0.35, -0.75))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-16, 0, 0), head=V(-28, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-28, -3 * s, 6 * s))
    k.key(41, hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(-6)), head=V(-4, 0, 0), **cocked, **guard)
    k.key(45, 'in', spine=V(10, 0, b.yaw(10)), **beat)
    k.key(50, 'out', spine=V(2, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(10)), **beat)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0),
          **axe_up(b, 0.98, 0), **shield_at(b, -0.08, -0.55, -0.22))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0))
    return Clip(n, k)


def stamp_idle(rig, hand='r', seconds=2.4):
    """Standing tall, chest out, stamping on the spot, left then right, each foot lifted and brought
    down hard, the shield punched out as it lands and the body jarring on it; the cleaver rolled at
    his side, and the head swinging to glare round him."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def lift(f, start):
        """A foot's lift for a stamp beginning at a share `start` of the loop: up quick, down hard."""
        u = (f / n - start) % 1.0
        if u > 0.22:
            return 0.0
        return math.sin(math.pi * (u / 0.22) ** 0.7)

    def landed(f, start):
        """1 the moment the foot lands, dying away over the frames after."""
        u = (f / n - start - 0.22) % 1.0
        return math.exp(-u * 18.0) if u < 0.4 else 0.0

    def pose(f):
        up_l, up_r = lift(f, 0.0), lift(f, 0.5)
        hit = landed(f, 0.0) + landed(f, 0.5)
        shift = wave(f, n, 1, -0.06)  # weight onto the right (−X) foot as the left lifts, and back
        ch = feet(b, V(0.02, 0, 0.2 * leg * up_l), V(-0.02, 0, 0.2 * leg * up_r))
        ch['hips_at'] = V(-0.05 * leg * shift, 0, -0.05 * leg - 0.05 * leg * hit + 0.02 * leg * (up_l + up_r))
        ch['hips'] = V(0, 5.0 * shift, 5.0 * wave(f, n, 1, 0.2))
        ch['spine'] = V(-6 + 9.0 * hit, -4.0 * shift, -8.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-6 - 4.0 * hit, 2.0 * shift, 22.0 * wave(f, n, 1, 0.3))
        roll = math.tau * 2 * f / n
        aim, face = arc(-25 + 20 * math.sin(roll), b.yaw(-10))
        ch.update(b.arm(hand, b.near(0.35, -0.2, -0.25 + 0.05 * math.cos(roll)), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.4)))
        ch.update(shield_at(b, -0.05, -0.5 - 0.3 * hit, -0.45 + 0.08 * hit))
        return ch

    return Clip(n, pose, loop=True)


def uruk_victory(rig, hand='r', seconds=2.8):
    """The cleaver swung up by his head and the shield forward; two stamps, each with the shield bashed
    out at the fallen foe and a jar of the body; the cleaver thrust up high and pumped twice as he
    bellows, head back; then brought down to point at the next foe, the shield up, and held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lift = V(0, -0.02, 0.15 * leg)
    cocked = b.arm(hand, b.near(0.3, -0.1, 0.5), b.rig.aim(hand, *arc(-40)), (0.9, 0.2, -0.3))
    held = shield_at(b, -0.05, -0.45, -0.4)
    bash = shield_at(b, -0.05, -0.95, -0.2)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(6, hips_at=V(0, 0, -0.04 * leg), spine=V(-4, 0, b.yaw(6)), head=V(-6, 0, 0), **cocked, **held)
    for start, foot in ((6, 'l'), (18, 'r')):
        k.key(start + 4, 'out', hips_at=V((-0.04 if foot == 'l' else 0.04) * leg, 0, -0.01 * leg),
              spine=V(-6, 0, b.yaw(8)), head=V(-8, 0, 0), **held,
              **feet(b, lift if foot == 'l' else None, lift if foot == 'r' else None))
        k.key(start + 8, 'in', hips_at=V(0, -0.03 * leg, -0.1 * leg), spine=V(12, 0, b.yaw(-6)), head=V(-14, 0, 0),
              **feet(b), **bash)
        k.key(start + 12, 'out', hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(2)), head=V(-8, 0, 0), **held)
    k.key(36, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-26, 0, 0), **axe_up(b, 0.98, 0),
          **shield_at(b, 0.05, -0.5, -0.3))
    k.key(41, hips_at=V(0, 0, -0.05 * leg), spine=V(-4, 0, 0), head=V(-14, 0, 0), **axe_up(b, 0.55, 0))
    k.key(46, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-28, 0, 0), **axe_up(b, 0.98, 0))
    k.key(51, hips_at=V(0, 0, -0.05 * leg), spine=V(-4, 0, 0), head=V(-14, 0, 0), **axe_up(b, 0.55, 0))
    k.key(56, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-28, 0, 0), **axe_up(b, 0.98, 0))
    aim, face = arc(95, b.yaw(-12))
    point = b.arm(hand, b.near(0.15, -0.75, -0.05), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k.key(66, 'in', hips_at=V(0, -0.03 * leg, -0.08 * leg), spine=V(10, 0, b.yaw(-8)), head=V(-12, 0, 0),
          **point, **shield_at(b, -0.05, -0.55, -0.3))
    k.key(n, hips_at=V(0, -0.03 * leg, -0.07 * leg), spine=V(8, 0, b.yaw(-8)), head=V(-10, 0, 0))
    return Clip(n, k)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, between=True)
    return {'idle': clips['idle'], 'victory': clips['victory']}


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': fitted(stamp_idle, uruk_victory),
}

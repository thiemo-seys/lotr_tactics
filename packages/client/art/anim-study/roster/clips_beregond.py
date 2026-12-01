"""Beregond's options in the roster study (README.md here), fitted as his clips are (units/beregond.py,
fit()).

A is Gimli's Berserker (../study_clips.py), copied here to cock the sword a little wider of his helm's
cheek-guards: his tall shield takes the sword's beats as Gimli's round one takes the axe's. B is a
Guard of the Citadel: braced behind the tall shield, shoving it forward and stabbing over its rim;
then the shield lifted and grounded with a stamp, the sword to his brow in salute, and thrust up
with a cry.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw).
"""

import math

from clips import Body, Keys, arc, fit, frames_for, wave
from rig import Clip, V
from study_clips import axe_up, bob, bump, feet, shield_at

WIDE = 0.42  # how far out from the shoulder the sword is cocked, past his helm's cheek-guards: Gimli's 0.3


def berserker_idle(rig, hand='r', seconds=1.6):
    """Gimli's Berserker idle, the sword cocked WIDE of his helm's cheek-guards: a low, wide crouch,
    bouncing on his toes four times a loop, leaning in, the sword cocked by his head and circling, the
    shield up before him, the head darting from foe to foe."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.045

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.15 * leg + 0.045 * leg * hop)
        ch['hips'] = V(4, 0, 7.0 * wave(f, n, 1))
        ch['spine'] = V(12 - 3.0 * hop, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-12 + 2.0 * hop, 0, 14.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-6 + 4.0 * hop, 0, 0)
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        aim, face = arc(-35 + 8 * s)
        ch.update(b.arm(hand, b.near(WIDE + 0.05 * c, -0.32, 0.12 + 0.05 * s), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.4)))
        ch.update(shield_at(b, -0.15 + 0.03 * s, -0.62, -0.42 + 0.03 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=2.2):
    """Gimli's Berserker victory, the sword cocked WIDE of his helm: a crouch, then a roar, arms flung
    wide, the sword and the shield high, head thrown back and the body shaking with it; then the sword
    beaten twice on the shield, and held high as he roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.55, -20, out=0.7), **shield_at(b, 0.72, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))}
    guard = shield_at(b, -0.12, -0.6, -0.28)
    cocked = b.arm(hand, b.near(WIDE, -0.15, 0.55), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
    aim, face = arc(88, b.yaw(-40))
    beat = b.arm(hand, b.near(0.1, -0.7, -0.12), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(20, 0, 0), head=V(4, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.1, -0.08, -0.04), b.tip(0)), **shield_at(b, -0.1, -0.35, -0.75))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-16, 0, 0), head=V(-28, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-28, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0))
    k.key(41, hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(-6)), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **cocked, **guard)
    k.key(45, 'in', spine=V(10, 0, b.yaw(8)), **beat)
    k.key(50, 'out', spine=V(2, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(8)), **beat)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0), cape=V(12, 0, 0),
          **axe_up(b, 0.98, 0, out=0.15), **shield_at(b, -0.08, -0.55, -0.22))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


def square(b):
    """The shield hand's turn holding the shield upright, its face to the front."""
    return b.aim((0.08, 0.0, 1.0), (0.0, -1.0, 0.0), b.off)


def wall_idle(rig, hand='r', seconds=2.8):
    """Braced low behind the tall shield, the left foot forward, peering over its rim: the shield
    shoved forward twice a loop with his weight behind it, and between the shoves the sword, cocked
    over the rim, stabbed out over it and drawn back; the head bobbing to look over the rim."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    face = square(b)

    def pose(f):
        shove = bump(f, 0.06 * n, 0.26 * n) + bump(f, 0.52 * n, 0.72 * n)
        stab = bump(f, 0.30 * n, 0.46 * n)
        bounce = 0.5 - 0.5 * math.cos(math.tau * 4 * f / n)
        ch = feet(b, V(0.03, -0.05, 0), V(-0.04, 0.05, 0))
        ch['hips_at'] = V(0.015 * leg * wave(f, n, 1), -0.1 * leg * shove, -0.13 * leg + 0.025 * leg * bounce)
        ch['hips'] = V(4 + 3 * shove, 0, b.yaw(-8) + 4.0 * wave(f, n, 1))
        ch['spine'] = V(12 + 8 * shove - 2 * bounce, 2.0 * wave(f, n, 1), b.yaw(-6) + b.yaw(10) * stab)
        ch['head'] = V(-18 - 6 * shove + 2 * bounce, 0, b.yaw(6) + 10.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-4 + 10 * shove, 0, 0)
        ch.update(b.arm(b.off, b.near(-0.15, -0.58 - 0.38 * shove, -0.32 + 0.04 * shove + 0.02 * bounce, b.off), face,
                        (0.8, 0.1, -0.6)))
        cocked = b.near(0.25, -0.2, 0.3)
        thrust = b.near(0.1, -0.85, 0.22)
        at = cocked.lerp(thrust, stab)
        aim, edge = arc(58 + 26 * stab)
        ch.update(b.arm(hand, at, b.rig.aim(hand, aim, edge), (0.9, 0.3, -0.2)))
        return ch

    return Clip(n, pose, loop=True)


def salute_victory(rig, hand='r', seconds=2.6):
    """The tall shield lifted and grounded before him with a stamp of the left foot; then the sword
    brought up before his face in salute, the body drawn up straight; then thrust up high with a cry,
    head back, the shield still grounded, held."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    off = b.off
    rest_wrist = rig.joint(f'wrist_{off}')
    low = rig.lowest(b.still(), [f'hand_{off}'])  # the shield's foot as it rests
    ground = V(rest_wrist.x - 0.02, rest_wrist.y - 0.12, rest_wrist.z - low + 0.004)
    lifted = ground + V(0, 0.04, 0.6)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **{f'hand_{off}_world': 1.0, f'hand_{off}_at': rest_wrist})
    k.key(7, hips_at=V(0, 0.02 * leg, -0.07 * leg), spine=V(6, 0, 0), head=V(-4, 0, 0), cape=V(-4, 0, 0),
          **{f'hand_{off}_at': lifted}, **feet(b, V(0, 0.02, 0.1 * leg), None),
          **b.arm(hand, b.wrist(hand, 0.0, 0.05, 0.05), b.tip(-10)))
    k.key(12, 'in', hips_at=V(0, -0.03 * leg, -0.1 * leg), spine=V(12, 0, 0), head=V(-8, 0, 0), cape=V(8, 0, 0),
          **{f'hand_{off}_at': ground}, **feet(b))
    k.key(17, 'out', hips_at=V(0, -0.01 * leg, -0.05 * leg), spine=V(4, 0, 0), head=V(-4, 0, 0), cape=V(2, 0, 0))
    # The salute: the hilt before his face, the blade straight up.
    brow = b.arm(hand, b.near(-0.32, -0.62, 0.38), b.rig.aim(hand, V(0, 0.08, 1), V(b.side, 0, 0)), (0.9, 0.1, -0.4))
    k.key(26, hips_at=V(0, 0, 0.0), spine=V(-5, 0, 0), head=V(-3, 0, 0), cape=V(0, 0, 0), **brow)
    k.key(40, hips_at=V(0, 0, 0.005 * leg), spine=V(-6, 0, 0), head=V(-4, 0, 0), **brow)
    # A gather, then the sword thrust up with a cry.
    k.key(43, hips_at=V(0, 0, -0.02 * leg), spine=V(0, 0, 0), head=V(-2, 0, 0),
          **b.arm(hand, b.near(-0.05, -0.9, 0.1), b.rig.aim(hand, *arc(40)), (0.9, 0.1, -0.4)))
    k.key(46, hips_at=V(0, 0, -0.06 * leg), spine=V(6, 0, b.yaw(-4)), head=V(2, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.near(0.4, -0.5, 0.1), b.rig.aim(hand, *arc(15)), (0.9, 0.2, -0.3)))
    k.key(53, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-14, 0, b.yaw(3)), head=V(-26, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, -6, out=0.1))
    for i, f in enumerate(range(56, 66, 3)):
        s = 1 if i % 2 else -1
        k.key(f, spine=V(-14, 2 * s, b.yaw(3)), head=V(-26, -2 * s, 2 * s), cape=V(12 + 2 * s, 0, 0))
    k.key(n, hips_at=V(0, 0, 0), spine=V(-11, 0, b.yaw(3)), head=V(-18, 0, 0), cape=V(5, 0, 0),
          **axe_up(b, 0.96, 0, out=0.1))
    return Clip(n, k)


OPTIONS = {
    'a': fit({'idle': berserker_idle, 'victory': berserker_victory}),
    'b': fit({'idle': wall_idle, 'victory': salute_victory}),
}

"""The animation study's clips: five pairs of `idle` and `victory` for Gimli, each less subtle than
the library's `ready` and `raise` (README.md here). Each is a clip style as clips.py writes them, a
function of the rig, so the one chosen can join the library as it is.

1. bold: the library's own idle and victory turned up: deep breaths, a big shift of weight and a
   look round; a leap with the axe thrust up and pumped twice.
2. swagger: the axe propped on his shoulder, rocking on his heels; the axe planted head down to lean
   on, and a belly laugh.
3. berserker: a low, wide crouch, bouncing on his toes, axe cocked and shield up; a roar with his
   arms flung wide, then the axe beaten on the shield.
4. bounce: a springy bob in time, the axe swinging like a pendulum; a hop, the axe twirled at his
   side, and a hero's pose.
5. warden: the axe stood head down by his foot, a hand on its butt, a slow look across the field;
   three stamps with the axe thrust up on each, a war cry.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw)
degrees: pitch tips the top forward, tilt to its left, yaw turns the front to its left.
"""

import math

from clips import Body, Keys, arc, frames_for, wave
from rig import Clip, V


def bob(f, n, cycles=1, phase=0.0):
    """0 to 1 and back over a loop, `cycles` times: 0 on frame 0 (with no phase), 1 halfway."""
    return 0.5 - 0.5 * math.cos(math.tau * (cycles * f / n + phase))


def bump(f, start, end):
    """0 outside frames start to end, rising smoothly to 1 halfway between and back."""
    if f <= start or f >= end:
        return 0.0
    return math.sin(math.pi * (f - start) / (end - start)) ** 2


def feet(b, lift_l=None, lift_r=None):
    """Both feet's channels: where they stand, or moved by an offset each."""
    ch = {}
    for s, off in (('l', lift_l), ('r', lift_r)):
        at = b.rest[f'foot_{s}_at']
        ch[f'foot_{s}_at'] = at + off if off is not None else at
    return ch


def axe_up(b, height=0.98, theta=0.0, out=0.08, ahead=-0.05):
    """The axe hand thrust up: the fist `height` arm's reach over the shoulder, the haft `theta`
    degrees from upright towards the front, the blade outwards."""
    aim, _ = arc(theta)
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def shield_at(b, x, y, z, elbow=(0.9, 0.1, -0.4)):
    """The shield hand at a point by its shoulder (Body.near()), the shield facing as it rests."""
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


# 1. bold -----------------------------------------------------------------------------------------


def bold_idle(rig, hand='r', seconds=2.4):
    """`ready` turned up: two deep breaths that lift the shoulders, a big shift of weight from foot
    to foot, the head looking well round, the axe rocking and lifting with each breath."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        inhale = wave(f, n, 2)
        shift = wave(f, n, 1)
        ch = b.planted()
        ch['hips_at'] = V(0.09 * leg * shift, 0, -0.07 * leg + 0.025 * leg * inhale)
        ch['hips'] = V(0, -3.5 * shift, 4.0 * wave(f, n, 1, 0.12))
        ch['spine'] = V(-4.0 * inhale, 4.5 * shift, -3.0 * wave(f, n, 1, 0.12))
        ch['head'] = V(3.0 * inhale, -1.5 * shift, 16.0 * wave(f, n, 1, 0.3))
        ch['cape'] = V(4.0 * wave(f, n, 2, -0.1), -3.0 * shift, 0)
        ch.update(b.arm(hand, b.wrist(hand, 0.0, -0.03 * inhale, 0.09 * inhale)))
        ch[f'hand_{hand}_aim'] = b.tip(10.0 * wave(f, n, 2, 0.15))
        ch.update(b.arm(b.off, b.wrist(b.off, 0.02 * shift, 0, 0.06 * inhale)))
        return ch

    return Clip(n, pose, loop=True)


def bold_victory(rig, hand='r', seconds=1.6):
    """A crouch to gather, a leap with the axe thrust up, a landing, then the axe pumped twice and
    held high, chest out, the shield arm flung wide."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    up = V(0, 0.04 * leg, 0.13 * leg)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(7, hips_at=V(0, 0, -0.16 * leg), spine=V(14, 0, 0), head=V(-6, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0.05, -0.1), b.tip(-15)), **shield_at(b, 0.18, -0.12, -0.7))
    k.key(13, 'out', hips_at=V(0, 0, 0.16 * leg), spine=V(-10, 0, 0), head=V(-14, 0, 0), cape=V(16, 0, 0),
          **feet(b, up, up), **axe_up(b, 0.98, -8), **shield_at(b, 0.45, -0.05, -0.2))
    k.key(18, 'in', hips_at=V(0, 0, -0.12 * leg), spine=V(9, 0, 0), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **feet(b), **axe_up(b, 0.82, 10))
    k.key(23, 'out', hips_at=V(0, 0, -0.01 * leg), spine=V(-6, 0, b.yaw(3)), head=V(-10, 0, 0), **axe_up(b, 0.98, 0))
    k.key(27, hips_at=V(0, 0, -0.04 * leg), spine=V(-2, 0, b.yaw(3)), **axe_up(b, 0.5, 0))
    k.key(31, 'out', hips_at=V(0, 0, 0), spine=V(-8, 0, b.yaw(3)), head=V(-14, 0, 0), **axe_up(b, 0.98, 0))
    k.key(35, hips_at=V(0, 0, -0.04 * leg), spine=V(-2, 0, b.yaw(3)), **axe_up(b, 0.5, 0))
    k.key(39, 'out', hips_at=V(0, 0, 0), spine=V(-9, 0, b.yaw(3)), head=V(-15, 0, 0), cape=V(8, 0, 0),
          **axe_up(b, 0.98, 0), **shield_at(b, 0.5, -0.05, -0.15))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-8, 0, b.yaw(3)), head=V(-12, 0, 0), cape=V(2, 0, 0),
          **axe_up(b, 0.95, 0), **shield_at(b, 0.48, -0.05, -0.2))
    return Clip(n, k)


# 2. swagger --------------------------------------------------------------------------------------


def shouldered(b, lift=0.0):
    """The axe propped on his shoulder: the fist before it, the haft back over it, the blade up."""
    return b.arm(b.hand, b.near(0.06, -0.5, -0.4 + lift),
                 b.aim((0.08, 0.8, 0.58), (1.0, 0.0, 0.2)), (0.8, 0.2, -0.55))


def swagger_idle(rig, hand='r', seconds=3.0):
    """The axe propped on his shoulder, chest out, rocking from heel to toe, the head turning slowly
    to look about him, the axe hefted on the shoulder twice a loop, the shield hand on his hip."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        inhale = wave(f, n, 2)
        rock = wave(f, n, 1)
        heft = bob(f, n, 2, 0.5) ** 3  # a quick lift and drop, twice a loop
        ch = b.planted()
        ch['hips_at'] = V(0.03 * leg * wave(f, n, 1, 0.25), 0.04 * leg * rock, -0.03 * leg + 0.012 * leg * inhale)
        ch['hips'] = V(-2.0 * rock, 2.5 * wave(f, n, 1, 0.25), 0)
        ch['spine'] = V(-8.0 - 2.0 * inhale, 0, 4.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-4.0 + 4.0 * wave(f, n, 2, 0.4), 3.0 * wave(f, n, 1, 0.55), 24.0 * wave(f, n, 1, 0.3))
        ch['cape'] = V(5.0 * rock, 0, 0)
        ch.update(shouldered(b, 0.07 * heft))
        ch.update(b.arm(b.off, b.wrist(b.off, 0.1, 0.12, 0.2), elbow=(1.0, 0.3, 0)))
        return ch

    return Clip(n, pose, loop=True)


def swagger_victory(rig, hand='r', seconds=2.2):
    """The axe swung up and planted head down before him, a hand on its butt to lean on, the other on
    his hip; then a belly laugh, head thrown back and shoulders shaking, which settles into a grin."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    grip, tip, _, _ = rig.held(hand)
    reach = (tip - grip).length + 0.21  # down the haft past the bottom horn of the blade
    planted_at = V(b.side * 0.22, -0.26, reach + 0.04)
    planted = b.arm(hand, planted_at, rig.aim(hand, V(0, 0, -1), V(0, -1, 0)), (0.6, 0.6, 0.2))
    planted[f'hand_{hand}_world'] = 1.0
    hip = b.arm(b.off, b.wrist(b.off, 0.1, 0.12, 0.2), elbow=(1.0, 0.3, 0))
    lean = dict(hips_at=V(b.side * 0.03 * leg, 0, -0.04 * leg), hips=V(0, b.side * -3, 0))
    k = Keys(lag={'head': 2, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **{f'hand_{hand}_world': 0.0})
    k.key(7, spine=V(-4, 0, b.yaw(-6)), head=V(-4, 0, 0),
          **b.arm(hand, b.near(0.12, -0.35, 0.25), b.aim((0, -0.2, 1), (1, 0, 0)), (0.9, 0.2, -0.3)))
    k.key(14, 'in', spine=V(10, b.side * -4, b.yaw(-10)), head=V(4, 0, 0), **planted, **lean, **hip)
    k.key(20, 'out', spine=V(2, b.side * -6, b.yaw(-8)), head=V(-6, 0, b.yaw(8)))
    shake = list(range(23, 50, 3))
    for i, f in enumerate(shake):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.6 * i / len(shake)
        k.key(f, hips_at=lean['hips_at'] + V(0, 0, (0.018 if s > 0 else -0.004) * leg * fade),
              spine=V(-10 + 3 * s * fade, b.side * -5, b.yaw(-8)), head=V(-26 + 5 * s * fade, 2 * s * fade, b.yaw(6)),
              cape=V(4 + 3 * s * fade, 0, 0))
    k.key(n, 'smooth', hips_at=lean['hips_at'], spine=V(-5, b.side * -5, b.yaw(-8)), head=V(-10, 0, b.yaw(10)),
          cape=V(2, 0, 0))
    return Clip(n, k)


# 3. berserker ------------------------------------------------------------------------------------


def berserker_idle(rig, hand='r', seconds=1.6):
    """A low, wide crouch, bouncing on his toes four times a loop, leaning in, the axe cocked by his
    head and circling, the shield up before him, the head darting from foe to foe."""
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
        ch.update(b.arm(hand, b.near(0.3 + 0.05 * c, -0.32, 0.12 + 0.05 * s), b.rig.aim(hand, aim, face),
                        (0.9, 0.3, -0.4)))
        ch.update(shield_at(b, -0.15 + 0.03 * s, -0.62, -0.42 + 0.03 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=2.2):
    """A crouch, then a roar: arms flung wide, the axe and the shield high, head thrown back and the
    body shaking with it; then the axe beaten twice on the shield, and held high as he roars again."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.55, -20, out=0.7), **shield_at(b, 0.72, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))}
    guard = shield_at(b, -0.12, -0.6, -0.28)
    cocked = b.arm(hand, b.near(0.3, -0.15, 0.55), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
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
          **axe_up(b, 0.98, 0), **shield_at(b, -0.08, -0.55, -0.22))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


# 4. bounce ---------------------------------------------------------------------------------------


def bounce_idle(rig, hand='r', seconds=2.0):
    """A springy bob, four times a loop, the body rolling side to side on every other beat, the head
    nodding on the off-beat, and the axe and the shield swinging opposite ways like pendulums."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        down = bob(f, n, 4)
        roll = wave(f, n, 2)
        ch = b.planted()
        ch['hips_at'] = V(0.035 * leg * roll, 0, -0.11 * leg * down)
        ch['hips'] = V(0, 6.0 * roll, 4.0 * wave(f, n, 1))
        ch['spine'] = V(-3 + 7.0 * down, -8.0 * roll, -4.0 * wave(f, n, 1))
        ch['head'] = V(-8.0 * wave(f, n, 4, 0.25), 6.0 * wave(f, n, 2, 0.25), 10.0 * wave(f, n, 1, 0.2))
        ch['cape'] = V(8.0 * wave(f, n, 4, -0.1), -4.0 * roll, 0)
        swing = wave(f, n, 2, -0.08)
        ch.update(b.arm(hand, b.wrist(hand, 0.02, -0.14 * swing, 0.05 * down)))
        ch[f'hand_{hand}_aim'] = b.tip(22.0 * swing)
        ch.update(b.arm(b.off, b.wrist(b.off, 0.02, 0.12 * swing, 0.05 * down)))
        return ch

    return Clip(n, pose, loop=True)


def bounce_victory(rig, hand='r', seconds=2.2):
    """A crouch and a hop, the axe thrown up; a landing; the axe twirled twice at his side; then a
    hop into a hero's pose, feet wide, the axe held up on high, the shield forward."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hop = V(0, 0.05 * leg, 0.17 * leg)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(5, hips_at=V(0, 0, -0.15 * leg), spine=V(14, 0, 0), head=V(-4, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0, -0.1), b.tip(-10)), **shield_at(b, 0.18, -0.12, -0.7))
    k.key(11, 'out', hips_at=V(0, 0, 0.2 * leg), spine=V(-8, 0, 0), head=V(-12, 0, 0), cape=V(18, 0, 0),
          **feet(b, hop, hop), **axe_up(b, 0.95, -10), **shield_at(b, 0.5, 0.0, 0.05))
    k.key(16, 'in', hips_at=V(0, 0, -0.1 * leg), spine=V(8, 0, 0), head=V(-2, 0, 0), cape=V(2, 0, 0), **feet(b))
    # The twirl: the axe spun forward over the top at his side, twice, in steps of 60 degrees.
    side = b.near(0.42, -0.1, 0.38)
    for i, theta in enumerate(range(0, 721, 60)):
        aim, face = arc(theta)
        f = 20 + 2 * i
        k.key(f, 'linear' if i else 'smooth', **b.arm(hand, side, b.rig.aim(hand, aim, face), (0.4, 0.5, -0.8)),
              hips_at=V(0, 0, -0.03 * leg), spine=V(-2, b.side * 3, b.yaw(-10)), head=V(-4, 0, b.yaw(-14)))
    k.key(48, hips_at=V(0, 0, -0.12 * leg), spine=V(10, 0, 0), head=V(-2, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0, -0.05), b.tip(-10)), **shield_at(b, 0.18, -0.15, -0.68))
    hero = feet(b, V(0.06, -0.05, 0), V(-0.06, 0.06, 0))
    k.key(54, 'out', hips_at=V(0, 0, -0.07 * leg), spine=V(-8, 0, b.yaw(10)), head=V(-8, 0, b.yaw(-6)),
          cape=V(14, 0, 0), **hero,
          **b.arm(hand, b.near(0.3, -0.3, 0.78), b.rig.aim(hand, *arc(-15)), (0.9, 0.2, -0.3)),
          **shield_at(b, -0.05, -0.62, -0.3))
    k.key(n, hips_at=V(0, 0, -0.06 * leg), spine=V(-7, 0, b.yaw(10)), head=V(-8, 0, b.yaw(-6)), cape=V(4, 0, 0))
    return Clip(n, k)


# 5. warden ---------------------------------------------------------------------------------------


def grounded_axe(b, lift=0.0):
    """The axe stood head down by his right foot, his hand on the butt of its haft, in the model's
    own frame so it stays put while the body moves."""
    grip, tip, _, _ = b.rig.held(b.hand)
    reach = (tip - grip).length + 0.21
    at = V(b.side * 0.40, -0.2, reach + 0.05 + lift)
    ch = b.arm(b.hand, at, b.rig.aim(b.hand, V(0, 0, -1), V(b.side, -0.3, 0)), (0.7, 0.5, 0.0))
    ch[f'hand_{b.hand}_world'] = 1.0
    return ch


def warden_idle(rig, hand='r', seconds=3.2):
    """Standing over the axe stood head down by his foot, a hand on its butt: slow, deep breaths, the
    weight leaning towards the axe and back, a long look across the field from one side to the
    other, and once a loop the axe lifted and knocked down on the ground."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        inhale = wave(f, n, 2)
        shift = wave(f, n, 1, 0.25)
        tap = bump(f, 0.62 * n, 0.74 * n)
        ch = b.planted()
        ch['hips_at'] = V(b.side * 0.05 * leg * shift, 0, -0.03 * leg + 0.02 * leg * inhale)
        ch['hips'] = V(0, b.side * 3.0 * shift, 0)
        ch['spine'] = V(4 - 4.0 * inhale, b.side * 3.0 * shift, b.yaw(-8) + 6.0 * wave(f, n, 1))
        ch['head'] = V(-2 + 2.5 * inhale - 4 * tap, 0, 28.0 * wave(f, n, 1))
        ch['cape'] = V(3.0 * wave(f, n, 2, -0.1), 0, 0)
        ch.update(grounded_axe(b, 0.06 * tap))
        ch.update(b.arm(b.off, b.wrist(b.off, 0.0, 0.03, -0.04 + 0.04 * inhale)))
        return ch

    return Clip(n, pose, loop=True)


def warden_victory(rig, hand='r', seconds=2.4):
    """The axe swept up, the shield to his chest; three stamps, right, left, right, the axe thrust up
    on each as he cries out; then a last cry, head back, the axe on high and the shield fist up."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lift = V(0, -0.02, 0.15 * leg)
    chest = shield_at(b, -0.1, -0.5, -0.32)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.03 * leg), spine=V(-4, 0, 0), head=V(-8, 0, 0), **axe_up(b, 0.95, 0), **chest)
    for start, foot in ((10, 'r'), (24, 'l'), (38, 'r')):
        weight = 0.04 * leg if foot == 'r' else -0.04 * leg  # onto the other foot (+X is his left)
        k.key(start + 4, 'out', hips_at=V(weight, 0, -0.02 * leg), spine=V(2, 0, 0), head=V(-2, 0, 0),
              cape=V(2, 0, 0), **feet(b, lift if foot == 'l' else None, lift if foot == 'r' else None),
              **axe_up(b, 0.45, 0))
        k.key(start + 8, 'in', hips_at=V(0, 0, -0.08 * leg), spine=V(-8, 0, 0), head=V(-16, 0, 0), cape=V(12, 0, 0),
              **feet(b), **axe_up(b, 0.98, 0))
        k.key(start + 12, hips_at=V(0, 0, -0.04 * leg), spine=V(-5, 0, 0), head=V(-8, 0, 0))
    k.key(54, hips_at=V(0, 0, -0.08 * leg), spine=V(8, 0, 0), head=V(0, 0, 0), cape=V(-2, 0, 0), **axe_up(b, 0.55, 0))
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(16, 0, 0),
          **axe_up(b, 0.98, 0), **shield_at(b, 0.3, -0.1, 0.55, elbow=(0.7, 0.3, -0.6)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-12, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


STYLES = {
    'bold': (bold_idle, bold_victory),
    'swagger': (swagger_idle, swagger_victory),
    'berserker': (berserker_idle, berserker_victory),
    'bounce': (bounce_idle, bounce_victory),
    'warden': (warden_idle, warden_victory),
}

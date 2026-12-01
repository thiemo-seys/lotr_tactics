"""Gandalf's options in the roster study (README.md here), and the staff-wielders' clips that Saruman,
Radagast and Elrond borrow (clips_saruman.py, clips_radagast.py, clips_elrond.py).

A, Berserker: a wizard's battle stance, the staff levelled at the foe and the other hand raised to
cast, bouncing on his toes; a roar with the arms flung wide, the staff slammed twice on the ground
before him, and raised high.
B, In character (Command): Gandalf's stern watch over the field, his hand on Glamdring, the staff
lifted and struck down once a loop; the staff raised high with the light, planted, and a laugh.

Wrapped as units/gandalf.py wraps his clips: his beard hangs (hanging()), his robe hangs plumb
(robed()), and in B's idle his left hand rests on Glamdring's hilt (resting()). The staff is his to
move in both (fit()'s `free`), kept in the hex and out of the ground.

Coordinates are the rig's: z up, the model faces -Y, its left is +X.
"""

import math

from clips import (
    Body,
    Keys,
    Pole,
    fit,
    frames_for,
    hanging,
    resting,
    robed,
    staff_at,
    staff_way,
    wave,
)
from rig import Clip, V
from study_clips import bob, feet

# Shared by the staff-wielders ----------------------------------------------------------------------


def staff(b, p, x, y, z, lean, inward=0.0, out=0.0, world=1.0):
    """Channels for the staff hand: the grip moved (x outwards, y, z) shares of the arm's reach from
    where it stands, the staff tipped `lean` degrees forward, `inward` across the front and `out` to
    its own side; in the model's frame, or with `world` 0 the chest's."""
    reach = b.rig.reach(f'arm_{b.hand}')
    return staff_at(p, p.grip + reach * b.out(x, y, z), staff_way(b, p, lean, inward, out), world)


def off_hand(b, x, y, z, tip=None, elbow=None):
    """The other hand at a point by its shoulder, (x outwards, y, z) shares of its arm's reach."""
    return b.arm(b.off, b.near(x, y, z, b.off), None if tip is None else b.tip(tip), elbow)


# Where the other hand goes in the Berserker, for an open hand (Gandalf, Elrond) by default: raised to
# cast before the chest, flung wide in the roar, drawn back as the staff comes down, and out at the end.
OPEN = {
    'guard': ((0.3, -0.55, 0.12), -70, (0.8, 0.1, -0.6)),
    'wide': ((0.75, 0.05, 0.38), -20, (0.6, 0.4, -0.7)),
    'gather': ((0.0, -0.35, -0.65), -10, (0.8, 0.2, -0.4)),
    'braced': ((0.25, -0.25, -0.55), -20, (0.8, 0.2, -0.4)),
    'end': ((0.35, -0.3, -0.2), -40, (0.8, 0.2, -0.5)),
}


def berserker_staff_idle(rig, hand='r', seconds=1.8, hops=3, low=0.12, others=OPEN, lean=-6.0, out=22.0, grip=(0.08, -0.4, 0.3)):
    """A wizard's battle stance: crouched low with the feet wide, bouncing on the toes `hops` times a
    loop, leaning in, the staff gripped high and tipped `out` degrees out to its side like a weapon
    raised (`lean` forward: tipped towards the game camera, a staff all but vanishes), circling, the
    other hand raised before the chest to cast, the head darting from foe to foe."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.04
    (gx, gy, gz), gtip, gelbow = others['guard']

    def pose(f):
        hop = bob(f, n, hops)
        c, s = math.cos(math.tau * f / n), math.sin(math.tau * f / n)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.025 * leg * wave(f, n, 1), 0, -low * leg + 0.06 * leg * hop)
        ch['hips'] = V(4, 0, b.yaw(-6) + 5.0 * wave(f, n, 1))
        ch['spine'] = V(11 - 3.0 * hop, 3.0 * wave(f, n, 1), b.yaw(-8) - 5.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-12 + 2.0 * hop, 0, 16.0 * wave(f, n, 2, 0.2))
        ch.update(staff(b, p, grip[0] + 0.04 * c, grip[1], grip[2] + 0.05 * s + 0.04 * hop, lean + 5 * s, 0,
                        out + 5 * c, world=0.0))
        ch.update(off_hand(b, gx + 0.03 * s, gy, gz + 0.04 * hop, gtip, gelbow))
        return ch

    return Clip(n, pose, loop=True)


def berserker_staff_victory(rig, hand='r', seconds=2.4, others=OPEN, ahead=0.42, flung=22.0):
    """A crouch over the staff, then a roar: the arms flung wide, the staff high on one side and the
    other hand on the other, the head thrown back and the body shaking with it; then the staff
    slammed twice on the ground before him, the body dropping behind each blow, and raised high
    overhead as he roars again, held."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    strike = p.butt + V(-b.side * 0.06, -ahead * leg, 0)  # ahead of where it stands, a little in
    (wx, wy, wz), wtip, welbow = others['wide']
    (gx, gy, gz), gtip, gelbow = others['gather']
    (bx, by, bz), btip, belbow = others['braced']
    (ex, ey, ez), etip, eelbow = others['end']
    lifted = staff(b, p, -0.02, -0.5, 1.0, -10, 6)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    # Gathered over the staff, the grip drawn down and in.
    k.key(8, hips_at=V(0, 0, -0.15 * leg), spine=V(18, 0, 0), head=V(2, 0, 0),
          **staff(b, p, -0.15, -0.25, -0.12, 10, 10), **off_hand(b, gx, gy, gz, gtip, gelbow))
    # The roar: the arms flung wide and up, the staff high on its side, leaning out.
    k.key(14, 'out', hips_at=V(0, 0, 0.0), spine=V(-14, 0, 0), head=V(-26, 0, 0),
          **staff(b, p, 0.55, 0.05, 0.62, -6, 0, flung), **off_hand(b, wx, wy, wz, wtip, welbow))
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.02 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s))
    # Heaved up before him, then slammed down twice, the body dropping behind each blow.
    k.key(41, hips_at=V(0, 0, -0.03 * leg), spine=V(-4, 0, b.yaw(-6)), head=V(-8, 0, 0), **lifted,
          **off_hand(b, bx, by, bz, btip, belbow))
    k.key(45, 'in', hips_at=V(0, -0.03 * leg, -0.14 * leg), spine=V(16, 0, b.yaw(-8)), head=V(-12, 0, 0),
          **p.leaning(strike, 6, V(0, 1, 0)))
    k.key(50, 'out', hips_at=V(0, 0, -0.04 * leg), spine=V(0, 0, b.yaw(-6)), head=V(-8, 0, 0), **lifted)
    k.key(54, 'in', hips_at=V(0, -0.03 * leg, -0.15 * leg), spine=V(17, 0, b.yaw(-8)), head=V(-13, 0, 0),
          **p.leaning(strike, 6, V(0, 1, 0)))
    # Raised high overhead, the body drawn up tall, roaring again.
    k.key(62, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-22, 0, 0),
          **staff(b, p, 0.12, 0.05, 1.05, -3, 0, 6), **off_hand(b, ex, ey, ez, etip, eelbow))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-18, 0, 0),
          **staff(b, p, 0.12, 0.05, 1.0, -2, 0, 5))
    return Clip(n, k)


def wizard(idle, victory, pole='r', rest=None, beard=True):
    """Clips wrapped as the Istari's: the staff fitted but left to the clips, the robe hung plumb, the
    beard hanging, and with `rest` the other hand on Glamdring's hilt in the clips named."""
    clips = fit({'idle': idle, 'victory': victory}, pole=pole, free=('idle', 'victory'), ahead=1.0)
    if rest:
        clips = resting(clips, held=rest)
    if beard:
        clips = hanging(clips)
    return robed(clips)


# Gandalf's own, B: Command ------------------------------------------------------------------------


def command_idle(rig, hand='r', seconds=3.0):
    """A stern watch over the field: leaning on the staff, his hand on Glamdring's hilt, the head
    turning slowly from one side of the field to the other with a sharp glance back; once a loop he
    draws himself up, lifts the staff and strikes it down with a nod, as if to say: enough."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        u = f / n
        rise = bob(f, n, 1, 0.5)  # 0 at the seam, 1 halfway: drawing himself up
        lift = math.sin(math.pi * min(max((u - 0.38) / 0.24, 0.0), 1.0)) ** 2  # the staff up and down
        thump = math.exp(-((u - 0.62) / 0.05) ** 2)  # the knock and nod as it comes down
        ch = b.planted()
        ch['hips_at'] = V(b.side * 0.06 * leg * (1 - rise), -0.02 * leg * (1 - rise),
                          -0.07 * leg + 0.07 * leg * rise - 0.05 * leg * thump)
        ch['hips'] = V(3 - 3 * rise, b.side * -3.0 * (1 - rise), b.yaw(-6) * (1 - rise))
        ch['spine'] = V(12 - 18 * rise + 2 * thump, b.side * -4.0 * (1 - rise), b.yaw(-10) * (1 - rise)
                        + 6 * wave(f, n, 1, 0.1))
        ch['head'] = V(-6 - 8 * rise + 14 * thump, 0, 30.0 * wave(f, n, 1, 0.15) + 8 * wave(f, n, 3, 0.3))
        ch.update(p.lifted(0.22 * lift))
        return ch

    return Clip(n, pose, loop=True)


def command_victory(rig, hand='r', seconds=2.8):
    """The staff raised high at full stretch, its light over the field, the other hand flung out and
    the head thrown back; then planted with a crack and leant on, a hand on his hip, and a great laugh
    that shakes him, settling into a grin."""
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hip = b.arm(b.off, b.wrist(b.off, 0.12, 0.16, 0.14), None, (1.0, 0.3, 0))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(6, hips_at=V(0, 0, -0.09 * leg), spine=V(10, 0, 0), head=V(6, 0, 0), **staff(b, p, -0.05, -0.1, 0.1, 4))
    k.key(15, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-14, 0, b.yaw(4)), head=V(-26, 0, 0),
          **staff(b, p, 0.3, -0.12, 1.3, -4, 0, 4), **off_hand(b, 0.7, -0.15, 0.25, -30, (0.6, 0.4, -0.7)))
    k.key(25, hips_at=V(0, 0, 0.025 * leg), spine=V(-12, 0, b.yaw(4)), head=V(-22, 0, 0),
          **staff(b, p, 0.3, -0.12, 1.32, -3, 0, 4), **off_hand(b, 0.72, -0.12, 0.3, -30))
    # Brought down and planted with a crack, the body leaning onto it.
    k.key(32, 'in', hips_at=V(b.side * 0.05 * leg, 0, -0.08 * leg), hips=V(0, b.side * -3, 0),
          spine=V(10, b.side * -4, b.yaw(-8)), head=V(-2, 0, 0), **p.planted(), **hip)
    # The laugh: head back, shoulders shaking, fading.
    shake = list(range(37, 68, 3))
    for i, f in enumerate(shake):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.6 * i / len(shake)
        k.key(f, hips_at=V(b.side * 0.04 * leg, 0, (-0.04 + (0.02 if s > 0 else -0.005) * fade) * leg),
              spine=V(-10 + 4 * s * fade, b.side * -4, b.yaw(-6)), head=V(-24 + 6 * s * fade, 2 * s * fade, b.yaw(6)))
    k.key(n, 'smooth', hips_at=V(b.side * 0.04 * leg, 0, -0.04 * leg), spine=V(-6, b.side * -4, b.yaw(-6)),
          head=V(-12, 0, b.yaw(10)))
    return Clip(n, k)


A = wizard(berserker_staff_idle, berserker_staff_victory)
B = wizard(command_idle, command_victory, rest=('idle',))

OPTIONS = {
    'a': {'idle': A['idle'], 'victory': A['victory']},
    'b': {'idle': B['idle'], 'victory': B['victory']},
}

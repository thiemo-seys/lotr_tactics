"""Éomer's idle and victory, "Marshal" (../README.md, Idle and victory).

- idle: The horse wheeling this way and that under him, stepping round and tossing its head, as he
  shakes the spear aloft on each turn.
- victory: A full wheel on the haunches with the spear shaken high, a rear as he thrusts it up with
  a cry, then down with a stamp and the spear thrust up and on at the foe.

Its helpers are shared: gamling, khamul, sharku, theoden, witch_king import them from here.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Keys, Steed, arc, frames_for, haunches, hoof, mount_grounded, seated, together, tweened, wave
from mathutils import Vector
from rig import Clip, V, turn_of
from character.common import bob


def stamp(u):
    """A hoof's lift through a stamp, `u` 0 to 1 through it: lifted, then struck down hard."""
    if u <= 0.0 or u >= 1.0:
        return 0.0
    return math.sin(math.pi * u ** 1.6)


def window(f, n, start, length):
    """How far through a window of a loop frame `f` is, 0 to 1, or -1 outside it: `start` and `length`
    are shares of the loop's `n` frames, and a window may run on past its end into its start."""
    u = ((f / n - start) % 1.0) / length
    return u if u < 1.0 else -1.0


def darting(f, n, looks, snap=0.3):
    """A head's yaw darting from look to look (degrees), a snap and a hold each, over a loop."""
    k = len(looks)
    x = (f / n * k) % k
    i = int(x)
    t = min(1.0, (x - i) / snap)
    t = t * t * (3 - 2 * t)
    return looks[i - 1] + (looks[i] - looks[i - 1]) * t


def toss(u):
    """A toss of a mount's head through it, `u` 0 to 1: (neck, head) pitch, the head dipped, then
    flung up."""
    if u < 0.0:
        return 0.0, 0.0
    if u < 0.35:
        dip = math.sin(math.pi * u / 0.35)
        return 12 * dip, 6 * dip
    fling = math.sin(math.pi * (u - 0.35) / 0.65)
    return -18 * fling, -12 * fling


def restless(rig, m, f, n, stamps=(), tosses=(), sidle=1.0, tail=1.0, snort=1.0, arch=0.0, low=0.0):
    """A mount that can't stand still, at frame `f` of a loop of `n`: each of `stamps`, (leg, start,
    length, height), lifts a hoof `height` of its leg's reach and strikes it down; each of `tosses`,
    (start, length), dips its head and flings it up with a snort that shakes it; it sidles from side
    to side (`sidle`), its tail lashing (`tail`). `arch` draws its head in, and `low` drops its body
    and head, as a wolf stalks."""
    h = m.height
    ch = m.stance()
    front = 0.0
    for leg, start, length, high in stamps:
        k = stamp(window(f, n, start, length))
        fore = leg in m.fore
        ch.update(hoof(m, leg, -0.12 * k if fore else 0.04 * k, high * k, (90 if fore else 40) * k))
        if fore:
            front += k * high
    shift = sidle * wave(f, n, 1)
    ch.update(m.body(-5 * front + 3 * low, 2.5 * shift, 3.0 * sidle * wave(f, n, 1, 0.2),
                     at=V(0.06 * h * shift, 0, -0.012 * h * front - 0.06 * h * low)))
    neck = 3.0 * wave(f, n, 2, 0.3) + 10 * arch + 8 * low
    head = 2.0 * wave(f, n, 2, 0.4) + 10 * arch + 4 * low
    shake = 0.0
    for start, length in tosses:
        u = window(f, n, start, length)
        dn, dh = toss(u)
        neck, head = neck + dn, head + dh
        if u >= 0.0:
            shake += snort * 14 * math.sin(math.tau * 2.5 * u) * (1 - u)
    ch['mount_neck'] = V(neck, 0, 5.0 * sidle * wave(f, n, 1, 0.1))
    ch['mount_head'] = V(head, 0.4 * shake, 4.0 * wave(f, n, 1, 0.45) + shake)
    if 'mount_tail' in rig.bones:
        ch['mount_tail'] = V(4 + 4 * wave(f, n, 2), 14 * tail * wave(f, n, 2, 0.2), 0)
    return ch


def wheeled(m, ch, degrees):
    """A pose's channels with the mount, and the rider on it, turned `degrees` about the upright through
    the model's origin (its yaw), so it wheels round where it stands and stays in its hex: its body
    turned and moved round, and each foot's place and the way its leg bends turned with it."""
    if not degrees:
        return ch
    out = dict(ch)
    turn = turn_of((0, 0, degrees))
    p, t, y = ch.get('mount_body', (0, 0, 0))
    out['mount_body'] = V(p, t, y + degrees)
    at = m.centre + Vector(ch.get('mount_body_at', (0, 0, 0)))
    out['mount_body_at'] = turn @ at - m.centre
    for leg, chain in m.legs.items():
        limb = f'mount_{leg}'
        if f'{limb}_at' in ch:
            out[f'{limb}_at'] = turn @ Vector(ch[f'{limb}_at'])
            out[f'{limb}_bend'] = turn @ Vector(ch[f'{limb}_bend'])
            fp, ft, fy = ch.get(chain[2], (0, 0, 0))
            out[chain[2]] = V(fp, ft, fy + degrees)
    return out


def stepping(m, f, angle, every, lift, high=0.12, phases=None):
    """The mount's feet stepping round as it wheels by `angle(f)` degrees: each foot lifted for `lift`
    frames every `every` frames (at its share of `phases`), set down where the turn will be halfway
    through its next stand, and held there: its channels, in the mount's frame before it is wheeled
    (wheeled() turns them), as (leg channels, the yaw of the body they are placed for)."""
    phases = phases or {'fore_l': 0.0, 'hind_r': 0.25, 'fore_r': 0.5, 'hind_l': 0.75}
    out = {}
    for leg, phase in phases.items():
        if leg not in m.legs:
            continue
        start = phase * every
        s0 = start + every * math.floor((f - start) / every)
        settle = lift + (every - lift) / 2

        def aim(s):
            return angle(s + settle)

        u = (f - s0) / lift
        if u < 1.0:
            k = u * u * (3 - 2 * u)
            foot = aim(s0 - every) + (aim(s0) - aim(s0 - every)) * k
            dz = high * math.sin(math.pi * u)
        else:
            foot, dz = aim(s0), 0.0
        out[leg] = (foot, dz)
    return out


def placed(m, leg, degrees, dz=0.0, pitch=0.0):
    """`leg`'s channels with its foot turned round `degrees` about the origin from where it stands,
    lifted `dz` of its reach and pitched `pitch` degrees: for a mount wheeling, its body turned by
    wheeled() a different amount."""
    turn = turn_of((0, 0, degrees))
    ch = hoof(m, leg, 0.0, dz, pitch) if dz > 0 else m.planted(leg)
    limb = f'mount_{leg}'
    ch[f'{limb}_at'] = turn @ Vector(ch[f'{limb}_at'])
    ch[f'{limb}_bend'] = turn @ Vector(ch[f'{limb}_bend'])
    p, t, y = ch[m.legs[leg][2]]
    ch[m.legs[leg][2]] = V(p, t, y + degrees)
    return ch


def up(b, theta, height, out=0.08, ahead=-0.05):
    """The weapon hand thrust up: the fist `height` arm's reach over the shoulder, what it holds
    `theta` degrees from upright towards the front, its edge outwards."""
    aim, _ = arc(theta)
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def rein(b, x=0.0, y=-0.06, z=0.08):
    """The rein hand moved from where it rests (Body.wrist()): up and in, shortening the rein."""
    return b.arm(b.off, b.wrist(b.off, x, y, z))


def marshal_idle(rig, hand='r', seconds=3.0, swing=24.0):
    """The horse wheeling this way and that under him, its feet stepping round, its head tossing and
    pulling against the rein; Éomer upright and eager, the spear held up and shaken at the foe on each
    turn, looking the way the horse turns and then back across the field."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    every = n / 6

    def angle(f):
        return swing * math.sin(math.tau * f / n)

    def pose(f):
        ch = restless(rig, m, f, n, (), ((0.2, 0.16), (0.7, 0.16)), sidle=0.3, arch=0.4)
        for leg, (deg, dz) in stepping(m, f, angle, every, every * 0.45, high=0.2).items():
            ch.update(placed(m, leg, deg - angle(f), dz, (60 if leg in m.fore else 30) * dz / 0.2))
        shake = bob(f, n, 2, 0.15) ** 3
        ch['hips'] = V(0, 0, 0)
        ch['spine'] = V(4 - 4 * shake, 0, -0.5 * angle(f))
        ch['head'] = V(-8 - 6 * shake, 0, 1.4 * angle(f + n / 12) - 0.5 * angle(f))
        ch['cape'] = V(4 + 6 * shake, -0.3 * angle(f), 0)
        ch.update(b.arm(hand, b.near(0.18, -0.2, 0.42 + 0.25 * shake),
                        b.rig.aim(hand, *arc(18 - 10 * shake + 6 * wave(f, n, 4))), (0.9, 0.3, -0.3)))
        ch.update(rein(b, 0.0, -0.04, 0.08 + 0.03 * wave(f, n, 2, 0.2)))
        return wheeled(m, ch, angle(f))

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def marshal_victory(rig, hand='r', seconds=2.6):
    """A full wheel on the haunches, the forehand up and the hind feet stepping round, the spear held
    high and shaken; then a rear with the spear thrust up as he cries out; down with a stamp, and the
    spear thrust up and on at the foe, high over the horse's head, its raised foreleg up, held."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m), spin=0.0)
    planted = together(*(m.planted(leg) for leg in m.legs))
    half = together(*(hoof(m, leg, -0.1 + 0.05 * i, 0.3 + 0.05 * i, 85) for i, leg in enumerate(m.fore)))
    # Gathering, then the forehand up as it wheels round on its hind feet.
    k.key(5, **planted, **m.body(-3, 0, 0, at=V(0, 0.02, -0.03 * h), about=hind), spine=V(10, 0, 0),
          **up(b, 10, 0.5, out=0.15), **rein(b, 0.0, -0.02, 0.02), spin=0.0)
    k.key(10, **half, **m.body(-12, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-6, 0, 0), mount_head=V(4, 0, 0),
          mount_tail=V(10, 0, 0), spine=V(12, -6, 0), head=V(-10, 0, 0), cape=V(14, 8, 0),
          **up(b, -10, 0.95, out=0.15), **rein(b, 0.08, -0.02, 0.1))
    k.key(10, 'in', spin=0.03)
    k.key(31, 'linear', spin=0.9)
    k.key(35, 'out', spin=1.0)
    for i, f in enumerate(range(13, 35, 3)):  # the spear shaken, the hind feet stepping round in turn
        s = 1 if i % 2 else -1
        lifted, down = m.hind[i % 2], m.hind[(i + 1) % 2]
        k.key(f, **up(b, -10 + 8 * s, 0.9 + 0.08 * s, out=0.15), spine=V(12, -6, 2 * s), head=V(-12, 0, 4 * s),
              **hoof(m, lifted, 0.0, 0.12, 30), **m.planted(down))
    # Up on its hind legs, the spear thrust up, the cry.
    pawing = together(*(m.foot(leg, V(0, (-0.12 + 0.06 * i) * h, (0.5 + 0.06 * i) * h), 95) for i, leg in enumerate(m.fore)))
    k.key(36, **half, **m.body(-12, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(10, 0, 0), cape=V(10, 0, 0))
    k.key(43, 'out', **pawing, **m.body(-26, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-14, 0, 0),
          mount_head=V(-8, 0, 0), spine=V(20, 0, 0), head=V(-26, 0, 0), cape=V(16, 0, 0),
          **up(b, -6, 1.0, out=0.1), **rein(b, 0.04, -0.04, 0.14))
    k.key(49, **m.body(-22, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(18, 0, 0), head=V(-22, 0, 0))
    # Down with a stamp; the spear thrust up and on at the foe.
    k.key(56, 'in', **planted, **m.body(3, 0, 0, at=V(0, 0, -0.04 * h)), mount_neck=V(8, 0, 0), mount_head=V(2, 0, 0),
          spine=V(6, 0, 0), head=V(-4, 0, 0), cape=V(2, 0, 0), **up(b, 40, 0.6, out=0.2))
    aim, face = arc(34, b.yaw(-6))
    levelled = b.arm(hand, b.near(0.2, -0.18, 0.8), b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4))
    proud = dict(m.stance(), mount_neck=V(-6, 0, 0), mount_head=V(8, 0, 0), mount_tail=V(6, 0, 0))
    k.key(66, 'out', **proud, spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), cape=V(10, 0, 0), **levelled,
          **rein(b, 0.0, -0.04, 0.06))
    k.key(n, spine=V(9, 0, b.yaw(-4)), head=V(-11, 0, 0), cape=V(4, 0, 0))

    def pose(f):
        ch = k(f)
        spin = ch.pop('spin')
        return wheeled(m, ch, 360.0 * spin)

    return Clip(n, mount_grounded(rig, m, pose))


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = tweened({'idle': marshal_idle, 'victory': marshal_victory})

import math

from clips import (
    Body,
    Keys,
    Steed,
    arc,
    frames_for,
    haunches,
    hinged,
    hoof,
    mount_grounded,
    seated,
    together,
    tweened,
    wave,
)
from mathutils import Vector
from rig import Clip, V, turn_of
from study_clips import bob


def stamp(u):
    if u <= 0.0 or u >= 1.0:
        return 0.0
    return math.sin(math.pi * u ** 1.6)


def window(f, n, start, length):
    u = ((f / n - start) % 1.0) / length
    return u if u < 1.0 else -1.0


def darting(f, n, looks, snap=0.3):
    k = len(looks)
    x = (f / n * k) % k
    i = int(x)
    t = min(1.0, (x - i) / snap)
    t = t * t * (3 - 2 * t)
    return looks[i - 1] + (looks[i] - looks[i - 1]) * t


def toss(u):
    if u < 0.0:
        return 0.0, 0.0
    if u < 0.35:
        dip = math.sin(math.pi * u / 0.35)
        return 12 * dip, 6 * dip
    fling = math.sin(math.pi * (u - 0.35) / 0.65)
    return -18 * fling, -12 * fling


def restless(rig, m, f, n, stamps=(), tosses=(), sidle=1.0, tail=1.0, snort=1.0, arch=0.0, low=0.0):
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
    turn = turn_of((0, 0, degrees))
    ch = hoof(m, leg, 0.0, dz, pitch) if dz > 0 else m.planted(leg)
    limb = f'mount_{leg}'
    ch[f'{limb}_at'] = turn @ Vector(ch[f'{limb}_at'])
    ch[f'{limb}_bend'] = turn @ Vector(ch[f'{limb}_bend'])
    p, t, y = ch[m.legs[leg][2]]
    ch[m.legs[leg][2]] = V(p, t, y + degrees)
    return ch


def up(b, theta, height, out=0.08, ahead=-0.05):
    aim, _ = arc(theta)
    return b.arm(b.hand, b.near(out, ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3))


def flung(b, x=0.72, y=0.0, z=0.42):
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=(0.6, 0.4, -0.7))


def rein(b, x=0.0, y=-0.06, z=0.08):
    return b.arm(b.off, b.wrist(b.off, x, y, z))


FURY_STAMPS = (('fore_l', 0.02, 0.2, 0.55), ('fore_l', 0.24, 0.13, 0.3), ('fore_r', 0.52, 0.2, 0.55),
               ('hind_r', 0.8, 0.14, 0.14))
FURY_TOSSES = ((0.36, 0.2), (0.84, 0.2))


def fury_idle(rig, hand='r', seconds=2.0, stamps=FURY_STAMPS, tosses=FURY_TOSSES, cock=(0.3, -0.22, 0.3),
              theta=-35.0, swirl=1.0, held=None, off=None, crouch=1.0, looks=(14, -10, 18, -16), sidle=1.0,
              low=0.0, jaw=None):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)

    def pose(f):
        ch = restless(rig, m, f, n, stamps, tosses, sidle=sidle, low=low)
        if jaw and 'mount_jaw' in rig.bones:
            ch['mount_jaw'] = hinged(rig, 'mount_jaw', jaw * (0.5 + 0.5 * wave(f, n, 4, 0.1)))
        hop = bob(f, n, 4)
        ch['hips_at'] = V(0, 0, 0.012 * hop)
        ch['hips'] = V(3 * crouch, -2.0 * sidle * wave(f, n, 1), 5.0 * wave(f, n, 1))
        ch['spine'] = V(14 * crouch - 3.0 * hop, 3.0 * wave(f, n, 1), -6.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-12 * crouch + 2.0 * hop, 0, darting(f, n, looks))
        if 'cape' in rig.bones:
            ch['cape'] = V(-4 + 6.0 * hop, -2.0 * wave(f, n, 1), 0)
        if held is not None:
            ch.update(held(b, f, n))
        else:
            c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
            aim, face = arc(theta + 8 * s * swirl)
            ch.update(b.arm(hand, b.near(cock[0] + 0.05 * c * swirl, cock[1], cock[2] + 0.05 * s * swirl),
                            b.rig.aim(hand, aim, face), (0.9, 0.3, -0.4)))
        if off is not None:
            ch.update(off(b, f, n))
        else:
            ch.update(rein(b, 0.0, -0.06, 0.1 + 0.03 * hop))
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def fury_victory(rig, hand='r', seconds=2.4, rear=1.0, out=0.08, wide=0.7, beat='pump', guard=None, struck=None,
                 cocked=None, finale=None, off_finale=None, jaw=None):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    planted = together(*(m.planted(leg) for leg in m.legs))
    mouth = (lambda deg: {'mount_jaw': hinged(rig, 'mount_jaw', deg)}) if jaw and 'mount_jaw' in rig.bones \
        else (lambda deg: {})
    k.key(0, **mouth(0))
    k.key(7, **planted, **m.body(-4 * rear, 0, 0, at=V(0, 0.02, -0.04 * h), about=hind), mount_neck=V(8, 0, 0),
          mount_head=V(6, 0, 0), hips=V(4, 0, 0), spine=V(22, 0, 0), head=V(4, 0, 0),
          **({'cape': V(-6, 0, 0)} if 'cape' in rig.bones else {}),
          **b.arm(hand, b.wrist(hand, -0.1, -0.06, -0.06), b.tip(0)), **rein(b, 0.0, -0.04, -0.02))
    roar = dict(spine=V(22 * rear - 8, 0, 0), hips=V(2, 0, 0), head=V(-28, 0, 0),
                **up(b, -20, 0.55, out=wide), **flung(b, wide, 0.0, 0.42))
    if 'cape' in rig.bones:
        roar['cape'] = V(16, 0, 0)

    def pawing(i):
        return together(*(m.foot(leg, V(0, (-0.12 + 0.06 * ((i + j) % 2)) * h, (0.5 + 0.07 * ((i + j) % 2)) * h), 95 - 15 * ((i + j) % 2))
                          for j, leg in enumerate(m.fore)))

    k.key(15, 'out', **pawing(0), **m.body(-24 * rear, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-12, 0, 0),
          mount_head=V(-6, 0, 0), mount_tail=V(4, 0, 0), **roar, **mouth(jaw or 0))
    for i, f in enumerate(range(18, 34, 3)):
        s = 1 if i % 2 else -1
        k.key(f, **pawing(i + 1), **m.body(-24 * rear + 1.5 * s, 1.5 * s, 0, at=V(0, 0.02, 0.0), about=hind),
              mount_neck=V(-12 + 4 * s, 0, 4 * s), mount_head=V(-6 - 4 * s, 0, -5 * s),
              spine=V(22 * rear - 8, 4 * s, 2 * s), head=V(-28, -3 * s, 6 * s),
              **({'cape': V(16 + 3 * s, 0, 0)} if 'cape' in rig.bones else {}))
    k.key(39, 'in', **planted, **m.body(3, 0, 0, at=V(0, 0, -0.04 * h)), mount_neck=V(6, 0, 0), mount_head=V(2, 0, 0),
          mount_tail=V(4, 0, 0), spine=V(8, 0, 0), hips=V(3, 0, 0), head=V(-6, 0, 0), **mouth(0),
          **({'cape': V(2, 0, 0)} if 'cape' in rig.bones else {}))
    if beat == 'shield':
        guard = guard or b.arm(b.off, b.near(-0.12, -0.6, -0.28, b.off), elbow=(0.9, 0.1, -0.4))
        cocked = cocked or b.arm(hand, b.near(0.3, -0.15, 0.55), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
        aim, face = arc(88, b.yaw(-40))
        struck = struck or b.arm(hand, b.near(0.1, -0.7, -0.12), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    else:
        guard = guard or rein(b, 0.0, -0.06, 0.08)
        cocked = cocked or up(b, -5, 0.5, out=out + 0.1)
        struck = struck or up(b, 0, 0.98, out=out)
    k.key(43, spine=V(4, 0, b.yaw(-6)), head=V(-4, 0, 0), **cocked, **guard)
    for f, leg in ((47, m.fore[0]), (55, m.fore[-1])):
        k.key(f - 4, **hoof(m, leg, -0.1, 0.36, 75))
        k.key(f, 'in', **m.planted(leg), **m.body(2, 0, 0, at=V(0, 0, -0.035 * h)), spine=V(10, 0, b.yaw(8)),
              head=V(-10, 0, 0), mount_neck=V(8, 0, 0), mount_head=V(4, 0, 0), **struck)
        if f == 47:
            k.key(f + 4, 'out', **m.body(0, 0, 0, at=V(0, 0, -0.01 * h)), spine=V(2, 0, b.yaw(-6)), mount_neck=V(0, 0, 0),
                  **cocked)
    finale = finale or up(b, 0, 0.98, out=out)
    off_finale = off_finale or rein(b, 0.0, -0.04, 0.06)
    proud = dict(m.stance(), mount_neck=V(-8, 0, 0), mount_head=V(6, 0, 0), mount_tail=V(6, 0, 0),
                 **mouth(0.6 * (jaw or 0)))
    k.key(62, 'out', **proud, spine=V(-12, 0, 0), hips=V(-2, 0, 0), head=V(-24, 0, 0), **finale, **off_finale,
          **({'cape': V(12, 0, 0)} if 'cape' in rig.bones else {}))
    k.key(n, spine=V(-10, 0, 0), head=V(-20, 0, 0), mount_neck=V(-6, 0, 0),
          **({'cape': V(6, 0, 0)} if 'cape' in rig.bones else {}))
    return Clip(n, mount_grounded(rig, m, k))


def marshal_idle(rig, hand='r', seconds=3.0, swing=24.0):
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
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m), spin=0.0)
    planted = together(*(m.planted(leg) for leg in m.legs))
    half = together(*(hoof(m, leg, -0.1 + 0.05 * i, 0.3 + 0.05 * i, 85) for i, leg in enumerate(m.fore)))
    k.key(5, **planted, **m.body(-3, 0, 0, at=V(0, 0.02, -0.03 * h), about=hind), spine=V(10, 0, 0),
          **up(b, 10, 0.5, out=0.15), **rein(b, 0.0, -0.02, 0.02), spin=0.0)
    k.key(10, **half, **m.body(-12, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-6, 0, 0), mount_head=V(4, 0, 0),
          mount_tail=V(10, 0, 0), spine=V(12, -6, 0), head=V(-10, 0, 0), cape=V(14, 8, 0),
          **up(b, -10, 0.95, out=0.15), **rein(b, 0.08, -0.02, 0.1))
    k.key(10, 'in', spin=0.03)
    k.key(31, 'linear', spin=0.9)
    k.key(35, 'out', spin=1.0)
    for i, f in enumerate(range(13, 35, 3)):
        s = 1 if i % 2 else -1
        lifted, down = m.hind[i % 2], m.hind[(i + 1) % 2]
        k.key(f, **up(b, -10 + 8 * s, 0.9 + 0.08 * s, out=0.15), spine=V(12, -6, 2 * s), head=V(-12, 0, 4 * s),
              **hoof(m, lifted, 0.0, 0.12, 30), **m.planted(down))
    pawing = together(*(m.foot(leg, V(0, (-0.12 + 0.06 * i) * h, (0.5 + 0.06 * i) * h), 95) for i, leg in enumerate(m.fore)))
    k.key(36, **half, **m.body(-12, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(10, 0, 0), cape=V(10, 0, 0))
    k.key(43, 'out', **pawing, **m.body(-26, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-14, 0, 0),
          mount_head=V(-8, 0, 0), spine=V(20, 0, 0), head=V(-26, 0, 0), cape=V(16, 0, 0),
          **up(b, -6, 1.0, out=0.1), **rein(b, 0.04, -0.04, 0.14))
    k.key(49, **m.body(-22, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(18, 0, 0), head=V(-22, 0, 0))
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


OPTIONS = {
    'a': tweened({'idle': fury_idle, 'victory': fury_victory}),
    'b': tweened({'idle': marshal_idle, 'victory': marshal_victory}),
}

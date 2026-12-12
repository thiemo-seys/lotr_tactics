import math

from clips import Body, Keys, fit, frames_for, robed, wave
from rig import Clip, V
from study_clips import bob, feet


def glass(b, x, y, z, elbow=(0.9, 0.2, -0.3)):
    return b.arm(b.hand, b.near(x, y, z), None, elbow)


def palm(b, x, y, z, elbow=(0.8, 0.1, -0.5)):
    return b.arm(b.off, b.near(x, y, z, b.off), None, elbow)


def berserker_idle(rig, hand='r', seconds=1.8, hops=3):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.035

    def pose(f):
        hop = bob(f, n, hops)
        c, s = math.cos(math.tau * f / n), math.sin(math.tau * f / n)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.1 * leg + 0.04 * leg * hop)
        ch['hips'] = V(4, 0, b.yaw(6) + 5.0 * wave(f, n, 1))
        ch['spine'] = V(10 - 3.0 * hop, 3.0 * wave(f, n, 1), b.yaw(8) - 5.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-10 + 2.0 * hop, 0, 16.0 * wave(f, n, 2, 0.2))
        ch.update(glass(b, 0.35 + 0.05 * c, -0.25, 0.55 + 0.06 * s + 0.04 * hop, (0.9, 0.3, -0.4)))
        ch.update(palm(b, 0.3 + 0.03 * s, -0.7, 0.05 + 0.05 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=2.4):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    cocked = glass(b, 0.3, -0.15, 0.55)
    thrust = glass(b, -0.05, -0.92, 0.5, (0.8, 0.1, -0.6))
    braced = palm(b, 0.35, -0.3, -0.35)
    step = V(0, -0.05 * leg, 0)
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.14 * leg), spine=V(16, 0, 0), head=V(4, 0, 0), **glass(b, -0.25, -0.65, -0.1),
          **palm(b, -0.1, -0.55, -0.35))
    k.key(14, 'out', hips_at=V(0, 0, 0.0), spine=V(-14, 0, 0), head=V(-26, 0, 0),
          **glass(b, 0.75, 0.0, 0.45, (0.6, 0.4, -0.7)), **palm(b, 0.75, 0.05, 0.4, (0.6, 0.4, -0.7)))
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.02 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s))
    k.key(41, hips_at=V(0, 0, -0.04 * leg), spine=V(2, 0, b.yaw(8)), head=V(-6, 0, 0), **cocked, **braced)
    k.key(45, 'in', hips_at=V(0, -0.04 * leg, -0.1 * leg), spine=V(6, 0, b.yaw(-10)), head=V(-10, 0, 0), **thrust,
          **feet(b, None, step))
    k.key(50, 'out', hips_at=V(0, 0, -0.05 * leg), spine=V(2, 0, b.yaw(8)), **cocked, **feet(b))
    k.key(54, 'in', hips_at=V(0, -0.04 * leg, -0.1 * leg), spine=V(6, 0, b.yaw(-10)), head=V(-10, 0, 0), **thrust,
          **feet(b, None, step))
    k.key(62, 'out', hips_at=V(0, 0, 0.0), spine=V(-12, 0, 0), head=V(-22, 0, 0), **glass(b, 0.15, -0.05, 0.98),
          **palm(b, 0.35, -0.3, -0.2), **feet(b))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-18, 0, 0), **glass(b, 0.15, -0.05, 0.95))
    return Clip(n, k)


def lady_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        c, s = math.cos(math.tau * f / n), math.sin(math.tau * f / n)
        lift = wave(f, n, 2, 0.25)
        ch = b.planted()
        ch['hips_at'] = V(0.05 * leg * s, 0, -0.06 * leg + 0.055 * leg * lift)
        ch['hips'] = V(0, -4 * s, 6 * wave(f, n, 2))
        ch['spine'] = V(-4 - 3 * lift, 6 * s, -8 * wave(f, n, 2) + 6 * c)
        ch['head'] = V(-6 - 4 * lift, -10 * s, 12 * c)
        ch.update(glass(b, 0.15 + 0.3 * c, -0.65 + 0.1 * s, 0.2 + 0.3 * s, (0.8, 0.2, -0.5)))
        ch.update(palm(b, 0.1 - 0.25 * c, -0.65 - 0.1 * s, -0.3 - 0.15 * s))
        return ch

    return Clip(n, pose, loop=True)


def lady_victory(rig, hand='r', seconds=2.8):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(9, hips_at=V(0, 0, -0.1 * leg), spine=V(16, 0, 0), head=V(10, 0, 0), **glass(b, -0.25, -0.7, -0.25),
          **palm(b, -0.25, -0.55, -0.15))
    k.key(20, 'out', hips_at=V(0, 0, 0.05 * leg), spine=V(-16, 0, 0), head=V(-30, 0, 0),
          **glass(b, 0.35, -0.15, 1.0, (0.9, 0.2, -0.3)), **palm(b, 0.6, -0.1, 0.65, (0.7, 0.3, -0.6)))
    for i, f in enumerate(range(23, 44, 2)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 11
        k.key(f, hips_at=V(0.01 * s * fade * leg, 0, 0.05 * leg), spine=V(-16, 2.5 * s * fade, 0),
              head=V(-30, -2 * s * fade, 3 * s * fade))
    k.key(56, hips_at=V(0, 0, -0.04 * leg), spine=V(4, 0, 0), head=V(10, 0, 0), **glass(b, -0.25, -0.65, 0.0),
          **palm(b, 0.45, -0.35, -0.55))
    k.key(n, hips_at=V(0, 0, -0.03 * leg), spine=V(2, 0, 0), head=V(8, 0, 0), **glass(b, -0.25, -0.65, 0.02),
          **palm(b, 0.47, -0.35, -0.53))
    return Clip(n, k)


A = robed(fit({'idle': berserker_idle, 'victory': berserker_victory}))
B = robed(fit({'idle': lady_idle, 'victory': lady_victory}))

OPTIONS = {
    'a': {'idle': A['idle'], 'victory': A['victory']},
    'b': {'idle': B['idle'], 'victory': B['victory']},
}

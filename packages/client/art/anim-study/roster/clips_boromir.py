import math

from clips import Body, Keys, arc, fit, frames_for, wave
from mathutils import Quaternion, Vector
from rig import Clip, V, turn_of
from study_clips import axe_up, bob, feet

FIT = {'between': True}


def guard(b, x, y, z, elbow=(0.9, 0.1, -0.4)):
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def berserker_idle(rig, hand='r', seconds=1.6):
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
        ch.update(guard(b, 0.05 + 0.03 * s, -0.6, -0.3 + 0.03 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, hand='r', seconds=2.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = {**axe_up(b, 0.55, -20, out=0.7), **guard(b, 0.72, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))}
    across = guard(b, 0.0, -0.85, -0.25, elbow=(1.0, 0.0, -0.1))
    cocked = b.arm(hand, b.near(0.3, -0.15, 0.55), b.rig.aim(hand, *arc(-50)), (0.9, 0.2, -0.3))
    aim, face = arc(80, b.yaw(-35))
    beat = b.arm(hand, b.near(0.05, -0.72, -0.15), b.rig.aim(hand, aim, face), (0.9, 0.2, -0.3))
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(20, 0, 0), head=V(4, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.1, -0.08, -0.04), b.tip(0)), **guard(b, 0.3, -0.45, -0.6))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-16, 0, 0), head=V(-28, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-28, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0))
    k.key(41, hips_at=V(0, 0, -0.06 * leg), spine=V(4, 0, b.yaw(-6)), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **cocked, **across)
    k.key(45, 'in', spine=V(10, 0, b.yaw(8)), **beat)
    k.key(50, 'out', spine=V(2, 0, b.yaw(-6)), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(8)), **beat)
    k.key(60, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0), cape=V(12, 0, 0),
          **axe_up(b, 0.98, 0), **guard(b, 0.5, -0.15, 0.45))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0))
    return Clip(n, k)


def eight_idle(rig, hand='r', seconds=2.4):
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
        theta = 95 + 75 * math.sin(phi)
        aim, edge = arc(theta, b.yaw(-28 * math.sin(2 * phi)))
        at = b.near(0.42 + 0.06 * math.cos(2 * phi), -0.4 - 0.12 * math.cos(phi), -0.25 + 0.12 * math.sin(phi))
        ch.update(b.arm(hand, at, b.rig.aim(hand, aim, edge), (0.8, 0.5, -0.4)))
        ch.update(b.arm(b.off, b.wrist(b.off, 0.0, -0.1, -0.1 + 0.04 * shift)))
        return ch

    return Clip(n, pose, loop=True)


def horn_victory(rig, hand='r', seconds=2.5):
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
    at_lips = Keys().key(5, u=0.0).key(13, 'out', u=1.0).key(40, u=1.0).key(46, 'smooth', u=0.0)
    lifted = turn_of((-10, 0, 0))

    def pose(f):
        ch = k(f)
        u = at_lips.value('u', f)
        if u > 0:
            motions = rig.solve(ch)
            chest, head = motions['spine'], motions['head']
            sounding = head.turn @ lifted
            at = head(mouth) + head.turn @ V(0, -0.012, 0) - sounding @ (piece - wrist)
            ch[f'hand_{off}_at'] = chest(Vector(ch[f'hand_{off}_at'])).lerp(at, u)
            ch[f'hand_{off}_aim'] = (chest.turn @ Quaternion(ch[f'hand_{off}_aim'])).slerp(sounding, u)
            ch[f'elbow_{off}'] = chest.turn @ Vector(ch.get(f'elbow_{off}', b.rest[f'elbow_{off}']))
            ch[f'hand_{off}_world'] = 1.0
        return ch

    return Clip(n, pose)


OPTIONS = {
    'a': fit({'idle': berserker_idle, 'victory': berserker_victory}, **FIT),
    'b': fit({'idle': eight_idle, 'victory': horn_victory}, **FIT),
}

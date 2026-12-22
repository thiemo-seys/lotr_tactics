from clips import Body, Keys, Pole, arc, fit, frames_for, into_book
from rig import Clip, V

from character.common import bob, feet


def blade(b, theta, at, yaw=0.0, tilt=0.0, elbow=(0.9, 0.3, -0.5)):
    aim, face = arc(theta, b.yaw(yaw), tilt)
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), elbow)


def elessar_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    salute = blade(b, 2, (-0.12, -0.52, 0.12), yaw=-4, elbow=(0.9, 0.1, -0.6))
    low = blade(b, 62, (0.18, -0.55, -0.2), yaw=10)
    k = Keys(lag={'head': 2, 'cape': 3})
    for start in (0, n):
        k.key(start, **feet(b), **low, hips_at=V(0, 0, -0.03 * leg), hips=V(0, 0, 0), spine=V(-3, 0, b.yaw(6)),
              head=V(-2, 0, b.yaw(-6)), cape=V(0, 0, 0))
    k.key(24, **low, spine=V(-4, 0, b.yaw(14)), head=V(-3, 0, b.yaw(20)))
    k.key(40, 'out', **salute, spine=V(-6, 0, b.yaw(-2)), head=V(-4, 0, 0), hips_at=V(0, 0.01 * leg, -0.01 * leg),
          cape=V(5, 0, 0))
    k.key(62, **salute, spine=V(-7, 0, b.yaw(-3)), head=V(-6, 0, b.yaw(-3)))
    k.key(74, 'in', **blade(b, 70, (0.3, -0.5, -0.15), yaw=22), spine=V(1, 0, b.yaw(-10)),
          hips_at=V(0, -0.02 * leg, -0.06 * leg), cape=V(8, 0, 0))
    k.key(88, spine=V(-3, 0, b.yaw(-10)), head=V(-2, 0, b.yaw(-22)))

    def pose(f):
        ch = k(f if f < n else 0)
        breath = bob(f, n, 2)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * breath)
        ch['spine'] = ch['spine'] + V(-1.5 * breath, 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def king_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    pole = Pole(rig, 'l')
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(9, **blade(b, 20, (-0.2, -0.45, 0.35), yaw=-30), spine=V(4, 0, b.yaw(-22)), hips=V(2, 0, b.yaw(-8)),
          head=V(0, 0, b.yaw(10)), hips_at=V(0, -0.02 * leg, -0.08 * leg), cape=V(4, 0, 0))
    k.key(17, 'in', **blade(b, 80, (0.5, -0.45, 0.05), yaw=40), spine=V(2, 0, b.yaw(20)), hips=V(0, 0, b.yaw(8)),
          head=V(-4, 0, b.yaw(-8)), cape=V(10, 0, 0))
    k.key(24, 'out', **blade(b, 96, (0.52, -0.25, -0.2), yaw=48), spine=V(0, 0, b.yaw(22)), head=V(-4, 0, 0))
    k.key(32, 'out', **blade(b, 40, (0.35, -0.4, 0.2), yaw=16), spine=V(-4, 0, 0), head=V(-6, 0, 0),
          hips=V(0, 0, 0), hips_at=V(0, 0.01 * leg, 0.0))
    k.key(37, 'in', hips_at=V(0, 0, -0.08 * leg), spine=V(3, 0, 0), cape=V(8, 0, 0))

    def pose(f):
        ch = k(f)
        lift = max(0.0, 1 - abs(f - 32) / 5) if f < 37 else 0.0
        ch.update(pole.lifted(0.14 * leg * lift) if lift else pole.planted())
        return ch

    return into_book(rig, Clip(n, pose), 40, seconds=0.45, hold=0.6, ease='out')


CLIPS = {
    **fit({'idle': elessar_idle, 'death': ('knees', {'back': 0.35})}, pole='l', between=True),
    **fit({'victory': king_victory}, between=True),
}

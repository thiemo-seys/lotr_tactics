import math

from clips import Body, Keys, fit, frames_for, into_book
from rig import Clip, V

from character.common import bob, feet, shield_at
from character.gimli import blow


def wall_idle(rig, hand='r', seconds=3.2):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, 0.02, 0), V(-0.05, -0.02, 0))
    shoulder = blow(b, -52, b.near(0.12, -0.12, 0.5), (0.9, 0.2, -0.5), yaw=-8)
    heft = blow(b, -34, b.near(0.16, -0.22, 0.62), (0.9, 0.2, -0.4), yaw=-6)
    guard = shield_at(b, 0.02, -0.5, -0.42)
    k = Keys(lag={'head': 2, 'cape': 3})
    for start in (0, n):
        k.key(start, **wide, **shoulder, **guard, hips_at=V(0, 0, -0.08 * leg), hips=V(0, 0, 0), spine=V(2, 0, 0),
              head=V(-4, 0, 0), cape=V(0, 0, 0))
    k.key(18, spine=V(1, 0, b.yaw(16)), head=V(-6, 0, b.yaw(26)), hips_at=V(-0.05 * leg, 0, -0.09 * leg))
    k.key(34, spine=V(1, 0, b.yaw(16)), head=V(-6, 0, b.yaw(24)))
    k.key(48, 'out', **heft, spine=V(-4, 0, b.yaw(-6)), head=V(-10, 0, b.yaw(-10)), cape=V(6, 0, 0),
          hips_at=V(0.04 * leg, 0, -0.05 * leg))
    k.key(54, 'in', **shoulder, spine=V(5, 0, b.yaw(-10)), hips_at=V(0.05 * leg, 0, -0.12 * leg))
    k.key(62, spine=V(2, 0, b.yaw(-14)), head=V(-5, 0, b.yaw(-24)))
    k.key(78, spine=V(2, 0, b.yaw(-13)), head=V(-5, 0, b.yaw(-22)), hips_at=V(0.05 * leg, 0, -0.09 * leg))

    def pose(f):
        ch = k(f % n if f < n else 0)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * bob(f, n, 2))
        return ch

    return Clip(n, pose, loop=True)


def forty_two_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    for start, side in ((0, 1), (14, -1)):
        k.key(start + 7, **blow(b, -58, b.near(0.1 + 0.2 * side, 0.05, 0.75), (0.9, 0.2, -0.3), yaw=12 * side),
              spine=V(-8, 0, b.yaw(20 * side)), hips=V(0, 0, b.yaw(8 * side)), hips_at=V(0, 0.03 * leg, -0.04 * leg),
              head=V(-4, 0, b.yaw(-12 * side)), cape=V(-4, 0, 0), **shield_at(b, 0.1, -0.4, -0.4))
        k.key(start + 11, 'in', **blow(b, 100, b.near(-0.15 * side, -0.78, -0.25), (0.6, 0.5, -0.5), yaw=-26 * side),
              spine=V(20, 0, b.yaw(-16 * side)), hips=V(5, 0, b.yaw(-8 * side)), head=V(-8, 0, b.yaw(8 * side)),
              hips_at=V(0, -0.05 * leg, -0.18 * leg), cape=V(14, 0, 0))
    k.key(29, 'out', **feet(b, None, None), spine=V(16, 0, b.yaw(8)))
    k.key(35, 'out', **feet(b, V(0.03, -0.03, 0.16 * leg), None), spine=V(4, 0, 0), head=V(6, 0, 0),
          hips_at=V(-0.03 * leg, 0, -0.05 * leg), **blow(b, 10, b.near(0.12, -0.35, 0.35), (0.8, 0.3, -0.4)))
    k.key(39, 'in', **feet(b), spine=V(12, 0, 0), head=V(-4, 0, 0), hips_at=V(0, -0.02 * leg, -0.16 * leg),
          cape=V(8, 0, 0))
    k.key(44, 'out', spine=V(8, 0, 0), hips_at=V(0, 0, -0.1 * leg))
    shout = into_book(rig, Clip(n, k), 44, seconds=0.35, hold=0.6, ease='out')

    def pose(f):
        ch = shout.pose(f)
        if f > 56:
            shake = math.exp(-(f - 56) / 9) * math.sin(math.tau * (f - 56) / 8)
            ch['head'] = V(*ch['head']) + V(-6 * min(1, (f - 56) / 6), 3 * shake, 0)
            ch['spine'] = V(*ch['spine']) + V(-4 * min(1, (f - 56) / 6), 2 * shake, 0)
        return ch

    return shout.with_pose(pose)


CLIPS = fit({'idle': wall_idle, 'victory': forty_two_victory}, between=True)

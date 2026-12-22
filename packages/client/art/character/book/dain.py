import math

from clips import Body, Haft, Keys, fit, frames_for, hanging, into_book, made, placed
from mathutils import Quaternion
from rig import Clip, V

from character.book.balin import Cloth, hung
from character.common import bob, bump, feet
from character.dain import grip, on_haft
from character.frodo import looped

CLOAK_SWING = [Cloth('cape', low=-6, high=30, heave=0.8, clear=0.012)]

UP, RAVEN_AHEAD = V(0, 0, 1), V(-math.sin(math.radians(80)), -math.cos(math.radians(80)), 0)
SPREAD, BEAT, BEATS = 78.0, 42.0, 5
RISES = {
    'move': lambda f, n: (0.05 + 0.03 * bob(f, n, 2), 0.7),
    'attack': lambda f, n: (0.2 * bump(f, 1, 17), bump(f, 0, 18)),
    'cast': lambda f, n: (0.26 * bump(f, 5, n - 2), bump(f, 4, n - 1)),
    'stun': lambda f, n: (0.07 * bob(f, n, 2), bob(f, n, 2)),
    'death': lambda f, n: (0.22 * bump(f, 1, n), bump(f, 0, n + 2)),
}


def beating(ch, beats, open_):
    beat = BEAT * math.sin(math.tau * beats)
    for side, s in (('l', 1), ('r', -1)):
        spread = Quaternion(UP, math.radians(-s * SPREAD))
        flap = Quaternion(RAVEN_AHEAD, math.radians(s * beat))
        turn = Quaternion().slerp(flap @ spread, open_).to_euler('XYZ')
        ch[f'raven_wing_{side}'] = V(*(math.degrees(a) for a in turn))
    return ch


def perched(rig, ch, beats, off=None, facing=0.0, open_=0.0):
    chest = rig.solve(ch)['spine']
    off = off or V(0, 0, 0)
    turn = Quaternion(UP, math.radians(facing)) @ Quaternion().slerp(chest.turn, 0.3)
    placed(rig, ch, 'raven', chest(rig.joint('raven_feet')) + off, turn)
    return beating(ch, beats, open_)


def perching(clips, flights=None):
    flights = flights or {}

    def flown(rig, name, spec):
        clip = made(rig, name, spec)
        n = clip.frames
        a_beat = n / round(n / BEATS) if clip.loop else BEATS

        def pose(f):
            ch, beats = dict(clip.pose(f)), f / a_beat
            if name in flights:
                return perched(rig, ch, beats, *flights[name](f, n))
            rise, open_ = RISES[name](f, n)
            return perched(rig, ch, beats, V(-0.05 * open_, 0, rise), 0.0, open_)

        return clip.with_pose(pose)

    return {name: (lambda rig, name=name, spec=spec: flown(rig, name, spec)) for name, spec in clips.items()}


def shouldered(rig):
    motions = rig.solve(rig.book)
    hand, chest = motions['hand_r'], motions['spine']
    return {'hand_r_at': hand.at.copy(), 'hand_r_aim': hand.turn.copy(), 'hand_r_world': 1.0,
            'elbow_r': chest.turn @ rig.book['elbow_r']}


def king_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, -0.03, 0), V(-0.05, 0.02, 0))
    carried = shouldered(rig)
    guard = grip(b, h, (0.02, -0.88, 0.26), (-0.82, -0.1, 0.56))
    jab = grip(b, h, (0.1, -0.95, 0.22), (-0.8, -0.34, 0.5))
    king = dict(hips_at=V(0.05 * leg, 0, -0.05 * leg), hips=V(-1, 0, b.yaw(4)), spine=V(-3, 0, b.yaw(4)),
                head=V(-7, 0, b.yaw(-4)))
    k = Keys()
    k.key(0, **carried, **king)
    k.key(18, head=V(-8, 0, b.yaw(30)), spine=V(-3, 0, b.yaw(10)), hips_at=V(0.06 * leg, 0, -0.06 * leg))
    k.key(32, **carried, head=V(-6, 0, b.yaw(24)), spine=V(-2, 0, b.yaw(8)))
    k.key(42, 'in', **guard, hips_at=V(0, -0.03 * leg, -0.2 * leg), hips=V(4, 0, 0), spine=V(12, 0, 0), head=V(-8, 0, 0))
    k.key(46, 'out', hips_at=V(0, -0.02 * leg, -0.17 * leg), spine=V(9, 0, 0))
    k.key(54, **guard, spine=V(8, 0, b.yaw(8)), head=V(-8, 0, b.yaw(-8)))
    k.key(59, 'in', **jab, hips_at=V(0, -0.08 * leg, -0.19 * leg), spine=V(16, 0, b.yaw(-8)), head=V(-14, 0, b.yaw(6)))
    k.key(66, 'out', **guard, hips_at=V(0, -0.02 * leg, -0.16 * leg), spine=V(8, 0, b.yaw(2)), head=V(-8, 0, 0))
    k.key(78, **guard)
    k.key(92, 'out', **carried, hips_at=V(0.04 * leg, 0, -0.02 * leg), spine=V(-6, 0, b.yaw(6)), head=V(-9, 0, b.yaw(-6)))
    k.key(n, **carried, **king)

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        ch.update(wide)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * bob(f, n, 3))
        return ch

    return Clip(n, on_haft(rig, pose, lambda f: 1.0), loop=True)


def azanulbizar_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    high = grip(b, h, (-0.06, -0.76, 0.44), (-0.5, 0.56, 0.66), (0.7, 0.3, -0.4))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, hand_r_world=1.0)
    for start, deep in ((0, 0.2), (15, 0.27)):
        k.key(start + 7, 'out', **high, hips_at=V(0, 0.03 * leg, 0.0), hips=V(-4, 0, b.yaw(-6)),
              spine=V(-12, 0, b.yaw(-10)), head=V(4, 0, b.yaw(8)))
        k.key(start + 10, 'in', **grip(b, h, (0.26, -0.91, 0.2), (-0.95, -0.05, 0.32), (0.6, 0.4, -0.5)),
              hips=V(3, 0, 0), spine=V(5, 0, 0))
        k.key(start + 11, 'in', **grip(b, h, (0.23, -0.94, 0.05), (-0.9, 0.0, -0.44), (0.6, 0.4, -0.6)),
              hips_at=V(0, -0.03 * leg, -deep * leg), hips=V(7, 0, 0), spine=V(12, 0, 0), head=V(4, 0, 0))
        k.key(start + 14, 'out', hips_at=V(0, -0.03 * leg, (0.03 - deep) * leg), spine=V(10, 0, 0))
    k.key(33, **grip(b, h, (0.18, -0.89, -0.11), (-0.95, -0.05, 0.32), (0.6, 0.4, -0.5)), spine=V(8, 0, 0), head=V(0, 0, 0),
          hips_at=V(0, -0.02 * leg, -0.14 * leg))
    k.key(42, 'out', **grip(b, h, (0.0, -0.78, 0.62), (-0.86, 0.1, 0.5), (0.8, 0.2, -0.3)), hips_at=V(0, 0, 0.01 * leg),
          hips=V(-2, 0, 0), spine=V(-10, 0, 0), head=V(-20, 0, 0))
    k.key(47, **grip(b, h, (0.0, -0.78, 0.55), (-0.86, 0.1, 0.5), (0.8, 0.2, -0.3)), spine=V(-8, 0, 0), head=V(-16, 0, 0))
    k.key(52, 'out', **grip(b, h, (0.0, -0.78, 0.63), (-0.86, 0.1, 0.5), (0.8, 0.2, -0.3)), spine=V(-11, 0, 0),
          head=V(-22, 0, 0))
    return into_book(rig, Clip(n, on_haft(rig, k, lambda f: 1.0)), 54, seconds=0.45, hold=0.5, ease='out')


def idle_flight(f, n):
    hop = bump(f, 36, 58)
    return V(-0.06 * hop, 0, 0.17 * hop), 60 * bump(f, 4, 34) - 50 * bump(f, 62, 100), hop


def circling(f, n):
    away = min(1.0, max(0.0, (f - 2) / 8)) * min(1.0, max(0.0, (68 - f) / 12))
    away = away * away * (3 - 2 * away)
    a = math.tau * 1.75 * min(max((f - 2) / 66, 0.0), 1.0)
    at = V(0.36 - 0.4 * math.cos(a), 0.05 - 0.42 * math.sin(a), 0.72 + 0.05 * math.sin(math.tau * f / 13))
    return away * at, (math.degrees(a) + 90) * min(1.0, max(0.0, (f - 2) / 8)), min(1.0, 2 * away)


STOOPS, LANDED = 26, 47


def moment_flight(f, n):
    left = min(1.0, max(0.0, (LANDED - f) / (LANDED - STOOPS)))
    up = left * left * (3 - 2 * left)
    circle = 24 * math.sin(math.tau * f / 40)
    return V(-0.2 * up, 0.1 * up, 0.5 * up), up * circle, min(1.0, 3 * left)


CLIPS = perching(hung(hanging(fit({'idle': king_idle, 'victory': azanulbizar_victory, 'moment': 'pose'}, between=True)),
                      CLOAK_SWING), {'idle': idle_flight, 'victory': circling, 'moment': moment_flight})

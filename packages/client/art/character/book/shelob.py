import importlib
import math

from clips import EASES, degrees_of, frames_for, wave
from mathutils import Matrix, Quaternion, Vector
from rig import Clip, V

shelob = importlib.import_module('shelob')
FORE, SIDES = shelob.FORE, shelob.SIDES
MIDDLE = shelob.both(2)

BOUND = V(0.045, -0.475, 0.09)
RIDING = V(0.0, -0.165, 0.84)
RIDING_TURN = (Matrix.Rotation(math.radians(90), 3, 'Z')).to_quaternion()
RIDING_TURN = Matrix.Rotation(math.radians(5), 3, 'X').to_quaternion() @ RIDING_TURN
LYING_TURN = RIDING_TURN.inverted()
STOWED = 'stowed'
THREAT = (58, 71)


def reared(lift=1.0, fangs=30, sway=0.0):
    p = shelob.fangs_open({'body': (-22 * lift, sway, 0), 'body_at': (0, 0, 0.22 * lift), 'abdomen': (10 * lift, 0, 0),
                           'sting': (8 * lift, 0, 0)}, fangs, -16 * lift)
    p = shelob.legs_set(p, FORE, claw=(-0.08, -0.02, 0.7 * lift), foot=(-110 * lift, 0, 0))
    p = shelob.legs_set(p, MIDDLE, claw=(-0.05, 0.02, 0.24 * lift), foot=(-35 * lift, 0, 0))
    for side, s in SIDES:
        p[('knee', 1, side)] = (-s * 0.15, 0.1, 1)
    return p


BOOK = reared()


def riding(motion, rig):
    return motion(rig.joint('prey')), motion.turn


def bearing(rig, pose, track):
    def placed(entry, body):
        return riding(body, rig) if entry == STOWED else entry

    def carried(f):
        ch = pose(f)
        body = rig.solve(ch)['body']
        at, turn = placed(track[0][2] if f <= track[0][0] else track[-1][2], body)
        for (f0, _, a), (f1, ease, b) in zip(track, track[1:]):
            if f0 <= f <= f1:
                (p, q), (r, t) = placed(a, body), placed(b, body)
                u = EASES[ease]((f - f0) / (f1 - f0))
                at, turn = p.lerp(r, u), q.slerp(-t if q.dot(t) < 0 else t, u)
                break
        back = body.turn.inverted()
        ch['prey'] = degrees_of(back @ turn)
        ch['prey_at'] = back @ (Vector(at) - body(rig.joint('prey')))
        return ch

    return carried


LAID = (BOUND, LYING_TURN)


def aloft(ahead, height, share):
    return V(0.045 * share, -ahead, height), Quaternion().slerp(LYING_TURN, share)


def stalking(f, n):
    p = {
        'body': (1.5 * wave(f, n, 3), 1.5 * wave(f, n, 2, 0.1), 0),
        'body_at': (0, 0, -0.07 + 0.008 * wave(f, n, 3)),
        'abdomen': (2 * wave(f, n, 6), 0, 0),
        'sting': (4 * wave(f, n, 6, 0.4), 0, 0),
    }
    return shelob.fangs_open(p, 6 + 5 * wave(f, n, 6), 0)


def crouched():
    return shelob.fangs_open({'body': (0, 0, 0), 'body_at': (0, 0, -0.07)}, 6)


def fore_foot(p, side, claw, ankle):
    s = 1 if side == 'l' else -1
    p[('claw_at', 1, side)] = (s * claw[0], claw[1], claw[2])
    p[('sole', 1, side)] = (s * (claw[0] - ankle[0]), claw[1] - ankle[1], claw[2] - ankle[2])
    p[('knee', 1, side)] = (s * 0.5, 0, 1)
    return p


def groping(side, across, lift, twist):
    p = shelob.fangs_open({'body': (-7, 0, twist), 'body_at': (0, 0, 0.05), 'abdomen': (5, 0, -0.6 * twist)}, 12)
    return fore_foot(p, side, (across, -0.84, 0.36 + lift), (across + 0.22, -0.65, 0.34 + 0.6 * lift))


def groping_idle(rig):
    n = frames_for(2.8)
    pressed = shelob.fangs_open({'body': (4, 0, 0), 'body_at': (0, 0.05, -0.12), 'abdomen': (-6, 0, 0), 'sting': (-6, 0, 0)}, 2)
    threat = reared(0.62, 34)
    keys = [(0, 'smooth', crouched()), (9, 'out', groping('l', 0.26, 0.12, 6)), (13, 'smooth', groping('l', 0.1, -0.06, 10)),
            (18, 'smooth', groping('l', 0.2, 0.18, 7)), (24, 'in', crouched()), (32, 'out', groping('r', 0.26, 0.12, -6)),
            (36, 'smooth', groping('r', 0.1, -0.06, -10)), (41, 'smooth', groping('r', 0.2, 0.18, -7)), (47, 'in', pressed),
            (52, 'smooth', pressed), (THREAT[0], 'out', threat), (THREAT[1], 'smooth', threat), (80, 'smooth', crouched()),
            (n, 'smooth', crouched())]

    def throbbing(f, pose):
        breath = wave(f, n, 6)
        x, y, z = pose['abdomen']
        pose['abdomen'] = (x + 2 * breath, y, z)
        x, y, z = pose['sting']
        pose['sting'] = (x + 5 * wave(f, n, 6, 0.3), y, z)
        if THREAT[0] < f < THREAT[1]:
            quiver = 4 * math.sin(math.tau * f / 5)
            for fang, s in (('fang_l', 1), ('fang_r', -1)):
                a, b, c = pose[fang]
                pose[fang] = (a, b, c + s * quiver)

    return Clip(n, shelob.keyed(rig, keys, throbbing), loop=True)


def gloating(rig, keys, start, end):
    def alive(f, pose):
        if not start < f < end:
            return
        swell = min(1.0, (f - start) / 6, (end - f) / 6)
        x, y, z = pose['body']
        pose['body'] = (x - 2 * swell * math.sin(math.tau * f / 24), y + 2.5 * swell * math.sin(math.tau * f / 31), z)
        for fang, s in (('fang_l', 1), ('fang_r', -1)):
            a, b, c = pose[fang]
            pose[fang] = (a, b, c + s * swell * 9 * math.sin(math.tau * f / 12))
        for side, s in SIDES:
            x, y, z = pose[('claw_at', 1, side)]
            pose[('claw_at', 1, side)] = (x, y, z + 0.045 * swell * math.sin(math.tau * (f / 18 + 0.25 * s)))

    return shelob.keyed(rig, keys, alive)


def bent_over(depth):
    return shelob.fangs_open({'body': (13 * depth, 0, 0), 'body_at': (0, 0.06, -0.02 * depth), 'abdomen': (-3, 0, 0)},
                             4 if depth > 0.8 else 22, -8)


def wrapping(side):
    p = shelob.fangs_open({'body': (-2, 0, 5 if side == 'l' else -5), 'body_at': (0, 0.05, 0.11), 'abdomen': (3, 0, 0)}, 16, -8)
    for foot, _ in SIDES:
        if foot == side:
            fore_foot(p, foot, (0.26, -0.76, 0.5), (0.45, -0.6, 0.42))
        else:
            fore_foot(p, foot, (0.08, -0.62, 0.19), (0.32, -0.62, 0.38))
    return p


def larder_victory(rig):
    n = frames_for(2.4)
    heave = reared(0.6, 10)
    keys = [(0, 'smooth', {}), (5, 'out', heave), (12, 'in', bent_over(0.4)), (17, 'out', bent_over(-0.6)),
            (21, 'in', bent_over(1.0)), (25, 'out', bent_over(-0.4)), (29, 'in', bent_over(1.0)),
            (31, 'smooth', bent_over(1.0))]
    keys += [(f, 'smooth', wrapping(side)) for f, side in ((36, 'r'), (40, 'l'), (44, 'r'), (48, 'l'))]
    keys += [(51, 'smooth', bent_over(0.3)), (59, 'out', BOOK), (n, 'smooth', BOOK)]
    pose = gloating(rig, keys, 59, n + 6)
    track = [(0, 'smooth', STOWED), (3, 'smooth', STOWED), (8, 'smooth', aloft(0.5, 1.02, 0.3)),
             (11, 'smooth', aloft(0.68, 0.62, 0.8)), (14, 'in', LAID), (n, 'smooth', LAID)]
    return Clip(n, bearing(rig, pose, track))


def looming_moment(rig):
    n = frames_for(2.4)
    over = bent_over(1.0)
    drawn_up = shelob.fangs_open({'body': (6, 0, 0), 'body_at': (0, 0.03, 0.0)}, 14)
    tossed = reared(0.5, 12)
    keys = [(0, 'smooth', over), (9, 'out', BOOK), (55, 'smooth', BOOK), (60, 'smooth', drawn_up), (66, 'out', tossed),
            (n, 'smooth', crouched())]
    track = [(0, 'smooth', LAID), (59, 'smooth', LAID), (63, 'smooth', aloft(0.7, 0.62, 0.75)),
             (67, 'smooth', aloft(0.48, 1.05, 0.25)), (n, 'smooth', STOWED)]
    return Clip(n, bearing(rig, gloating(rig, keys, 9, 55), track))


CLIPS = {'idle': groping_idle, 'victory': larder_victory, 'moment': looming_moment}

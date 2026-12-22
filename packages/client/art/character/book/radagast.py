import math

from clips import Body, Keys, Pole, degrees_of, frames_for, into_book, made, placed, posed, robed, wave
from mathutils import Quaternion, Vector
from rig import ACTIONS, Clip, V, measured, turn_of

from character.book.gandalf import book_wizard
from character.common import bob, bump
from character.gandalf import off_hand, staff

HAND = 'l'
HEADING = -30
BEATS = {'move': (14, 2), 'stun': (22, 3), 'idle': (6, 2), 'victory': (5, 3), 'moment': (6, 2), 'death': (34, 3)}
RISEN = 0.03
WING_ROOM = 0.92
SHOWN = (25, 56)
LEAVES, ALIGHTS, STOOP = 1, 12, 30
GROUND = V(-0.56, -0.1, 0.06)


def beating(clips):
    ahead = V(math.cos(math.radians(HEADING)), math.sin(math.radians(HEADING)), 0)

    def winged(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose, n = made_clip.pose, made_clip.frames
        most, beats = BEATS.get(clip, (0, 1))

        def with_wings(f):
            ch = pose(f)
            share = ch.pop('wings', bump(f, *SHOWN) if clip == 'moment' else 0.0)
            away = min(1.0, max(share, Vector(ch.get('bird_at', (0, 0, 0))).length / RISEN))
            still = most * (0.5 + 0.5 * wave(f, n, beats, -0.25))
            spread = still * (1 - away) + away * (22 + 42 * math.sin(math.tau * f / 7))
            for side, way in (('l', -1), ('r', 1)):
                name = f'wing_{side}'
                was = Vector(ch.get(name, (0, 0, 0)))
                for drawn in range(0, 90, 6):
                    ch[name] = was + degrees_of(Quaternion(ahead, math.radians(way * (spread - drawn))))
                    if measured(posed(rig, rig.solve(ch), name), clip in ACTIONS).max() <= WING_ROOM:
                        break
            return ch

        return made_clip.with_pose(with_wings)

    return {clip: (lambda rig, clip=clip, spec=spec: winged(rig, clip, spec)) for clip, spec in clips.items()}


def perched(clips, held=('stun', 'death', 'move', 'attack')):
    def sat(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        if clip not in held:
            return made_clip
        pose = made_clip.pose

        def level(f):
            ch = pose(f)
            above = rig.solve(ch)['hand_r'].turn
            ch['bird'] = degrees_of(Quaternion().slerp(above.inverted(), 0.85))
            return ch

        return made_clip.with_pose(level)

    return {clip: (lambda rig, clip=clip, spec=spec: sat(rig, clip, spec)) for clip, spec in clips.items()}


def alighting(clips):
    way = turn_of((0, 0, HEADING + 90))
    stooped = Quaternion(way @ V(1, 0, 0), math.radians(STOOP))

    def left(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        if clip != 'death':
            return made_clip
        pose = made_clip.pose
        perch = rig.solve(pose(LEAVES))['bird']
        start = perch(rig.joint('bird_seat'))

        def down(f):
            ch = pose(f)
            u = min(1.0, max(0.0, (f - LEAVES) / (ALIGHTS - LEAVES)))
            if not u:
                return ch
            eased = u * u * (3 - 2 * u)
            out = 1 - (1 - u) ** 2
            at = V(start.x + out * (GROUND.x - start.x), start.y + out * (GROUND.y - start.y),
                   start.z + eased * (GROUND.z - start.z))
            return placed(rig, ch, 'bird', at, perch.turn.slerp(stooped, eased))

        return made_clip.with_pose(down)

    return {clip: (lambda rig, clip=clip, spec=spec: left(rig, clip, spec)) for clip, spec in clips.items()}


def eagle_scout_idle(rig, hand=HAND, seconds=3.4):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2})
    borne = off_hand(b, 0.36, -0.55, 0.3, None, (0.9, 0.2, -0.5))
    for start in (0, n):
        k.key(start, **b.planted(), **p.planted(), **borne, hips_at=V(b.side * 0.03 * leg, 0, -0.06 * leg),
              hips=V(0, 0, 0), spine=V(5, 0, b.yaw(4)), head=V(-4, 6, b.yaw(-20)), wings=0.0)
    k.key(18, **off_hand(b, 0.4, -0.5, 0.36, None), head=V(-10, 10, b.yaw(-30)), spine=V(2, 0, b.yaw(-4)), wings=0.0)
    k.key(27, 'in', **off_hand(b, 0.34, -0.5, 0.12, None), hips_at=V(0, 0, -0.13 * leg), spine=V(12, 0, b.yaw(-6)),
          head=V(4, 0, b.yaw(-10)), wings=0.4)
    k.key(33, 'out', **off_hand(b, 0.5, -0.42, 0.8, None), hips_at=V(b.side * 0.05 * leg, 0, -0.02 * leg),
          spine=V(-7, 0, b.yaw(6)), head=V(-14, 0, b.yaw(-34)), wings=1.0)
    k.key(58, **off_hand(b, 0.5, -0.44, 0.86, None), spine=V(-8, 0, b.yaw(8)), head=V(-16, 0, b.yaw(-30)), wings=1.0)
    k.key(66, **off_hand(b, 0.42, -0.5, 0.5, None), wings=0.0, spine=V(-1, 0, b.yaw(8)), head=V(-10, 0, b.yaw(-10)))
    k.key(80, **borne, **staff(b, p, 0.08, -0.1, 0.14, -3, 0, 4), hips_at=V(b.side * 0.04 * leg, 0, -0.03 * leg),
          head=V(-8, -6, b.yaw(26)), spine=V(0, 0, b.yaw(12)))
    k.key(88, 'in', **p.planted(), head=V(-2, -6, b.yaw(24)), hips_at=V(b.side * 0.04 * leg, 0, -0.08 * leg),
          spine=V(5, 0, b.yaw(10)))

    def pose(f):
        ch = k(f if f < n else 0)
        breath = bob(f, n, 3)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * breath)
        ch['spine'] = ch['spine'] + V(-1.5 * breath, 0, 0)
        ch['bird_at'] = V(0, 0, 0.012 * bump(f, 33, 62))
        return ch

    return Clip(n, pose, loop=True)


LAUNCHED, LANDED = 14, 50
RING, RING_HEIGHT, PERCH_ANGLE = 0.36, 2.02, 200


def eagle_flight_victory(rig, hand=HAND, seconds=3.0):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(8, hips_at=V(0, 0, -0.14 * leg), spine=V(14, 0, b.yaw(-8)), head=V(4, 0, b.yaw(-14)),
          **off_hand(b, 0.34, -0.55, -0.2, None, (0.8, 0.2, -0.5)))
    k.key(LAUNCHED, 'out', hips_at=V(0, 0, 0.02 * leg), spine=V(-10, 0, 0), head=V(-24, 0, b.yaw(-20)),
          **off_hand(b, 0.42, -0.45, 0.92, None, (0.9, 0.2, -0.3)))
    for f, yaw in ((23, 30), (32, 6), (41, -34)):
        k.key(f, spine=V(-12, 0, b.yaw(0.4 * yaw)), hips=V(0, 0, b.yaw(0.25 * yaw)), head=V(-26, 0, b.yaw(yaw)),
              hips_at=V(0, 0, 0.01 * leg))
    k.key(24, **off_hand(b, 0.6, -0.4, 0.66, None), **p.planted())
    k.key(32, **staff(b, p, 0.12, -0.12, 0.3, -4, 0, 8))
    k.key(43, **off_hand(b, 0.42, -0.45, 0.8, None), **p.planted())
    k.key(LANDED + 3, 'in', **off_hand(b, 0.36, -0.5, 0.3, None), hips_at=V(b.side * 0.03 * leg, 0, -0.1 * leg),
          hips=V(0, 0, 0), spine=V(7, 0, b.yaw(-6)), head=V(-6, 0, b.yaw(-24)))
    landing = into_book(rig, Clip(n, k), LANDED + 4, seconds=0.45, hold=0.7, ease='out')
    seat = rig.joint('bird_seat')

    def circling(f):
        u = (f - LAUNCHED) / (LANDED - LAUNCHED)
        phi = math.radians(PERCH_ANGLE + 360 * u)
        at = V(RING * math.cos(phi), RING * math.sin(phi), RING_HEIGHT)
        spin = PERCH_ANGLE + 360 * u + 90 - HEADING - 360
        bank = Quaternion(V(math.cos(phi), math.sin(phi), 0).cross(V(0, 0, 1)), math.radians(14))
        return at, bank @ turn_of((0, 0, spin))

    def pose(f):
        ch = landing.pose(f)
        if not LAUNCHED < f < LANDED:
            return ch
        hand_ = rig.solve(ch)['hand_r']
        at, turn = circling(f)
        leave = min(1.0, (f - LAUNCHED) / 8, (LANDED - f) / 9)
        leave = leave * leave * (3 - 2 * leave)
        return placed(rig, ch, 'bird', hand_(seat).lerp(at, leave), hand_.turn.slerp(turn, leave))

    return landing.with_pose(pose)


CLIPS = beating({
    **book_wizard({'idle': eagle_scout_idle, 'victory': eagle_flight_victory}, pole=HAND, beard=False),
    'moment': robed({'moment': ('pose', {})})['moment'],
})

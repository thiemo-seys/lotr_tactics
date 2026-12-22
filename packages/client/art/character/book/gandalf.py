
from clips import (
    Body,
    Keys,
    Pole,
    arc,
    degrees_of,
    draped,
    fit,
    frames_for,
    hanging,
    into_book,
    made,
    robed,
    swaying,
    wave,
)
from mathutils import Quaternion, Vector
from rig import Clip, V, turn_of

from character.common import bob, bump
from character.gandalf import staff

GUST = 1.1
BLOWN = {'idle': 1.0, 'move': 1.3, 'death': 0.0, 'stun': 0.5}


def rippling(clips, waves, blown=BLOWN):
    def rippled(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose, n = made_clip.pose, made_clip.frames
        gusts = max(1, round(n / frames_for(GUST)))
        share = blown.get(clip, 0.8)

        def with_ripple(f):
            ch = pose(f)
            for bone, (most, phase) in waves.items():
                blow = share * most
                ch[bone] = Vector(ch.get(bone, (0, 0, 0))) + V(blow * (0.5 + 0.5 * wave(f, n, gusts, -phase)),
                                                               0.4 * blow * wave(f, n, gusts, 0.3 - phase), 0)
            return ch

        return made_clip.with_pose(with_ripple)

    return {clip: (lambda rig, clip=clip, spec=spec: rippled(rig, clip, spec)) for clip, spec in clips.items()}


def off_ground(clips, bone):
    def lifted(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose

        def clear(f):
            ch = pose(f)
            low = rig.lowest(ch, [bone])
            if low < 0:
                above = rig.solve(ch)[rig.bones[bone][0]].turn
                ch[f'{bone}_at'] = Vector(ch.get(f'{bone}_at', (0, 0, 0))) + above.inverted() @ V(0, 0, -low)
            return ch

        return made_clip.with_pose(clear)

    return {clip: (lambda rig, clip=clip, spec=spec: lifted(rig, clip, spec)) for clip, spec in clips.items()}


def billowing(clips, gusts=None, waves=None, share=0.7, hang=0.4, lag=3, drag=0.55):
    fallen = draped(clips, share=share, hang=hang)
    trailing = swaying(fallen, 'cape_low', share=0.25, lag=lag, drag=drag)
    blown = rippling(trailing, waves or {'cape': (4, 0.0), 'cape_low': (9, 0.2)})
    return off_ground(gusting(blown, gusts or {}), 'cape_low')


def upright(clips, bone, share=1.0, flicker=0.0):
    def stood(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose, n = made_clip.pose, made_clip.frames
        quick = max(2, round(n / 9))

        def with_bone(f):
            ch = pose(f)
            above = rig.solve(ch)[rig.bones[bone][0]].turn
            licks = turn_of((flicker * wave(f, n, quick), 1.4 * flicker * wave(f, n, quick, 0.3), 0))
            ch[bone] = degrees_of(Quaternion().slerp(above.inverted(), share) @ licks)
            return ch

        return made_clip.with_pose(with_bone)

    return {clip: (lambda rig, clip=clip, spec=spec: stood(rig, clip, spec)) for clip, spec in clips.items()}


def gusting(clips, gusts):
    def gusted(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose

        def with_gust(f):
            ch = pose(f)
            for start, end, blows in gusts.get(clip, ()):
                for bone, turn in blows.items():
                    ch[bone] = Vector(ch.get(bone, (0, 0, 0))) + bump(f, start, end) * V(*turn)
            return ch

        return made_clip.with_pose(with_gust)

    return {clip: (lambda rig, clip=clip, spec=spec: gusted(rig, clip, spec)) for clip, spec in clips.items()}


def book_wizard(clips, pole='r', beard=True):
    fitted = fit(clips, pole=pole, free=tuple(clips), ahead=1.0, between=True)
    return robed(hanging(fitted) if beard else fitted)


def sword(b, theta, at, yaw=0.0, tilt=0.0, elbow=(0.9, 0.3, -0.5)):
    aim, face = arc(theta, b.sign(b.off) * yaw, tilt)
    return b.arm(b.off, b.near(*at, b.off), b.rig.aim(b.off, aim, face), elbow)


def turned_tide_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    low = sword(b, 58, (0.42, -0.5, -0.3), yaw=22)
    ward = sword(b, 72, (0.05, -0.82, 0.1), yaw=-22)
    high = sword(b, 12, (0.3, -0.42, 0.28), yaw=6)
    k = Keys(lag={'head': 2, 'cape': 3})
    for start in (0, n):
        k.key(start, **b.planted(), **p.planted(), **low, hips_at=V(0, 0, -0.05 * leg), hips=V(0, 0, b.yaw(8)),
              spine=V(4, 0, b.yaw(8)), head=V(-6, 0, b.yaw(-14)), cape=V(0, 0, 0))
    k.key(20, spine=V(5, 0, b.yaw(12)), head=V(-5, 0, b.yaw(20)), **sword(b, 62, (0.46, -0.44, -0.34), yaw=30))
    k.key(34, 'in', **ward, **staff(b, p, 0.16, -0.12, 0.3, -6, 0, 10), hips_at=V(b.side * 0.03 * leg, 0, -0.02 * leg),
          hips=V(0, 0, b.yaw(-6)), spine=V(2, 0, b.yaw(-14)), head=V(-8, 0, b.yaw(6)), cape=V(6, 0, b.yaw(6)))
    k.key(52, **sword(b, 70, (0.1, -0.84, 0.14), yaw=-4), **staff(b, p, 0.18, -0.12, 0.32, -7, 0, 12),
          spine=V(0, 0, b.yaw(-10)), head=V(-9, 0, b.yaw(-10)))
    k.key(68, 'out', **high, **staff(b, p, 0.1, -0.06, 0.2, -4, 0, 6), hips_at=V(0, 0.01 * leg, 0.0),
          hips=V(0, 0, 0), spine=V(-7, 0, b.yaw(2)), head=V(-12, 0, b.yaw(-4)), cape=V(3, 0, 0))
    k.key(80, **high, **staff(b, p, 0.1, -0.06, 0.24, -4, 0, 6), spine=V(-8, 0, b.yaw(2)))
    k.key(87, 'in', **p.planted(), hips_at=V(0, 0, -0.08 * leg), spine=V(6, 0, b.yaw(4)))

    def pose(f):
        ch = k(f if f < n else 0)
        breath = bob(f, n, 2)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * breath)
        ch['spine'] = ch['spine'] + V(-1.5 * breath, 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def white_rider_victory(rig, hand='r', seconds=2.9):
    b = Body(rig, hand)
    p = Pole(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(8, hips_at=V(0, 0, -0.12 * leg), spine=V(14, 0, b.yaw(-6)), head=V(6, 0, 0),
          **staff(b, p, -0.05, -0.1, 0.12, 5), **sword(b, 96, (0.4, -0.5, -0.4), yaw=30))
    k.key(17, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-14, 0, b.yaw(6)), head=V(-24, 0, 0), cape=V(10, 0, 0),
          **staff(b, p, 0.3, -0.12, 1.25, -4, 0, 4), **sword(b, 112, (0.7, -0.2, -0.25), yaw=60))
    k.key(25, spine=V(-13, 0, b.yaw(6)), **staff(b, p, 0.3, -0.12, 1.28, -3, 0, 4),
          **sword(b, 108, (0.72, -0.16, -0.2), yaw=64))
    k.key(32, 'in', hips_at=V(0, -0.03 * leg, -0.14 * leg), spine=V(16, 0, b.yaw(-8)), head=V(-8, 0, 0),
          **p.planted(), **sword(b, 84, (0.15, -0.8, -0.1), yaw=-14), cape=V(16, 0, 0))
    k.key(38, 'out', spine=V(12, 0, b.yaw(-14)), hips_at=V(0, -0.02 * leg, -0.1 * leg),
          **sword(b, 88, (-0.1, -0.78, -0.12), yaw=-34))
    k.key(46, spine=V(4, 0, b.yaw(-4)), hips_at=V(0, 0, -0.05 * leg), head=V(-8, 0, 0), cape=V(6, 0, 0),
          **sword(b, 50, (0.2, -0.6, 0.1), yaw=0))
    return into_book(rig, Clip(n, k), 46, seconds=0.5, hold=0.75, ease='out')


WIND = {'moment': ((23, 56, {'cape': (12, 0, 0), 'cape_low': (14, 0, 0)}),),
        'victory': ((26, 48, {'cape': (12, 0, 0), 'cape_low': (14, 0, 0)}),
                    (56, 84, {'cape': (7, 0, 0), 'cape_low': (12, 0, 0)}))}


CLIPS = billowing({
    **book_wizard({'idle': turned_tide_idle, 'victory': white_rider_victory}),
    'moment': robed(hanging({'moment': ('pose', {})}))['moment'],
}, WIND)

from clips import Body, Keys, draped, fit, frames_for, into_book, made, robed, swaying, wave
from rig import Clip, V

from character.common import feet


def blade(b, x, y, z, way, edge=(0, -1, 0), elbow=(0.9, 0.2, -0.4)):
    return b.arm(b.hand, b.near(x, y, z), b.aim(way, edge), elbow)


def free_hand(b, x, y, z, elbow=(0.7, 0.4, -0.6)):
    return b.arm(b.off, b.near(x, y, z, b.off), None, elbow)


def white_lady_idle(rig, hand='r', seconds=3.5):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2, 'cape': 3})
    low = {**feet(b, V(0.02, -0.05, 0), V(-0.03, 0.05, 0)), **blade(b, 0.4, -0.35, -0.65, (0.35, -0.75, -0.45)),
           **b.held(b.off), 'hips_at': V(0, 0, -0.03 * leg), 'hips': V(0, 0, b.yaw(10)), 'spine': V(-3, 0, b.yaw(10)),
           'head': V(-5, 0, b.yaw(-16)), 'cape': V(4, 0, 0)}
    for start in (0, n):
        k.key(start, **low)
    k.key(20, spine=V(-5, 0, b.yaw(12)), head=V(-7, 0, b.yaw(-10)), cape=V(12, 0, 0))
    k.key(34, 'out', **blade(b, 0.0, -0.8, 0.1, (-0.05, -0.65, 0.75)), hips=V(2, 0, b.yaw(-4)),
          spine=V(5, 0, b.yaw(-14)), head=V(-8, 0, b.yaw(12)), hips_at=V(0, -0.05 * leg, -0.07 * leg),
          cape=V(4, 0, 0))
    k.key(52, **blade(b, 0.0, -0.82, 0.12, (-0.05, -0.6, 0.8)), spine=V(6, 0, b.yaw(-15)), cape=V(10, 0, 0))
    k.key(66, 'out', **blade(b, -0.28, -0.62, 0.05, (0.0, -0.05, 1.0), (1, 0, 0), (0.9, 0.1, -0.5)),
          hips=V(0, 0, 0), spine=V(-4, 0, 0), head=V(2, 0, 0), hips_at=V(0, 0, 0.02 * leg), cape=V(5, 0, 0))
    k.key(80, spine=V(-5, 0, 0), head=V(-8, 0, 0), cape=V(9, 0, 0))
    k.key(87, 'in', **blade(b, 0.35, -0.65, 0.0, (0.5, -0.6, 0.5)), spine=V(0, 0, b.yaw(2)), cape=V(7, 0, 0))

    def pose(f):
        ch = k(f if f < n else 0)
        gust = wave(f, n, 3)
        ch['spine'] = ch['spine'] + V(-1.2 * gust, 0, 0)
        ch['cape'] = ch['cape'] + V(3.0 * wave(f, n, 3, -0.1), 2.0 * wave(f, n, 2), 0)
        return ch

    return Clip(n, pose, loop=True)


def no_living_man_victory(rig, hand='r', seconds=2.95):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, **blade(b, 0.35, 0.2, 0.75, (0.25, 0.75, 0.6)), **free_hand(b, 0.2, -0.8, 0.0), spine=V(-8, 0, b.yaw(-24)),
          hips=V(0, 0, b.yaw(-8)), head=V(0, 0, b.yaw(18)), hips_at=V(0, 0.03 * leg, -0.05 * leg), cape=V(-2, 0, 0))
    step = feet(b, V(0.03, -0.15, 0), V(-0.03, 0.06, 0))
    k.key(11, **blade(b, 0.4, -0.35, 0.55, (0.5, -0.25, 0.85)))
    k.key(13, 'in', **blade(b, -0.2, -0.62, -0.26, (-0.52, -0.64, -0.14)), **free_hand(b, 0.75, 0.15, -0.1),
          spine=V(18, 0, b.yaw(22)), hips=V(5, 0, b.yaw(10)), head=V(-10, 0, b.yaw(-14)),
          hips_at=V(0, -0.08 * leg, -0.16 * leg), cape=V(8, 0, 0), **step)
    k.key(18, 'out', **blade(b, -0.4, -0.55, -0.3, (-0.8, -0.2, 0.2)), spine=V(17, 0, b.yaw(26)), cape=V(18, 0, 0))
    k.key(21, **blade(b, 0.05, -0.62, -0.15, (-0.3, -0.75, 0.35)))
    k.key(25, **blade(b, 0.25, 0.1, 0.05, (0.1, -0.7, 0.55)), **free_hand(b, 0.1, -0.7, 0.1),
          spine=V(4, 0, b.yaw(-22)), hips=V(2, 0, b.yaw(-8)), head=V(-6, 0, b.yaw(16)), cape=V(4, 0, 0),
          hips_at=V(0, 0.0, -0.1 * leg))
    k.key(30, 'in', **blade(b, 0.0, -0.85, 0.45, (0.0, -0.6, 0.75)), **free_hand(b, 0.7, 0.3, -0.35),
          spine=V(13, 0, b.yaw(18)), hips=V(4, 0, b.yaw(8)), head=V(-18, 0, b.yaw(-12)),
          hips_at=V(0, -0.14 * leg, -0.08 * leg), cape=V(10, 0, 0), **step)
    k.key(42, 'out', spine=V(12, 0, b.yaw(17)), head=V(-19, 0, b.yaw(-11)), cape=V(5, 0, 0), **step)
    k.key(56, spine=V(-6, 0, 0), hips=V(0, 0, 0), hips_at=V(0, 0, 0.0), cape=V(14, 0, 0), **feet(b))
    stand = into_book(rig, Clip(n, k), 44, seconds=0.6, hold=0.8, ease='smooth')

    def pose(f):
        ch = stand.pose(f)
        u = max(0.0, min(1.0, (f - 54) / 8))
        ch['spine'] = V(*ch['spine']) + V(-5 * u, 0, 0)
        ch['head'] = V(*ch['head']) + V(-6 * u, 0, 0)
        ch['cape'] = V(*ch['cape']) + V(u * (9 + 4 * wave(f - 54, 24)), 0, 0)
        return ch

    return stand.with_pose(pose)


def off_the_ground(clips, bone='cape_low', parent='cape'):
    def lifted(rig, clip, spec):
        made_clip = made(rig, clip, spec)

        def pose(f):
            ch = dict(made_clip.pose(f))
            sunk = max(0.0, -rig.lowest(ch, [bone]))
            ch[f'{bone}_at'] = rig.solve(ch)[parent].turn.inverted() @ V(0, 0, sunk)
            return ch

        return made_clip.with_pose(pose)

    return {clip: (lambda rig, clip=clip, spec=spec: lifted(rig, clip, spec)) for clip, spec in clips.items()}


def mantled(clips):
    return robed(off_the_ground(swaying(draped(clips, share=1.0), 'cape_low', share=0.35, lag=3, drag=0.6)))


CLIPS = mantled(fit({
    'idle': white_lady_idle,
    'move': ('run', {'heavy': 0.3, 'lead': 'r', 'lean': 10.0, 'off': 'pump'}),
    'attack': ('overhand', {'wide': 0.44, 'reach': 1.14, 'slant': 29, 'drop': 24}),
    'cast': ('riposte', {}),
    'stun': ('dazed', {'low': 1.0}),
    'death': ('knees', {'slump': 0.8}),
    'victory': no_living_man_victory,
}, between=True))

from clips import (
    Body,
    Keys,
    Steed,
    arc,
    degrees_of,
    frames_for,
    hoof,
    into_book,
    made,
    mount_grounded,
    seated,
    together,
    wave,
)
from mathutils import Quaternion
from rig import Clip, V, turn_of

from character.arwen import kept
from character.book.eomer import struck
from character.common import bob
from character.eomer import restless, up

SWUNG = 14


def dangling(clips, bone='gem'):
    def hung(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        n = made_clip.frames
        poses = [made_clip.pose(f) for f in range(n + 1)]
        hands = [rig.solve(ch)['hand_l'] for ch in poses]

        def before(f):
            if made_clip.loop:
                return hands[(f - 2) % n]
            return hands[max(0, f - 2)]

        def with_gem(f):
            f = min(n, max(0, round(f)))
            ch = dict(poses[f])
            drag = hands[f].at - before(f).at
            swing = turn_of((max(-SWUNG, min(SWUNG, -160 * drag.y)), max(-SWUNG, min(SWUNG, 160 * drag.x)), 0))
            ch[bone] = degrees_of(hands[f].turn.inverted() @ Quaternion(swing))
            return ch

        return made_clip.with_pose(with_gem)

    return {clip: (lambda rig, clip=clip, spec=spec: hung(rig, clip, spec)) for clip, spec in clips.items()}


def beheld(b):
    return b.arm(b.off, b.near(-0.3, -0.62, 0.3, b.off), b.tip(-10), (0.9, 0.0, -0.5))


def guard(b, theta, at, yaw=0.0):
    aim, face = arc(theta, b.yaw(yaw))
    return b.arm(b.hand, b.near(*at), b.rig.aim(b.hand, aim, face), (0.9, 0.3, -0.3))


def clasped(b):
    return b.arm(b.off, b.near(-0.4, -0.42, -0.2, b.off), b.tip(0), (0.8, 0.0, -0.6))


def evenstar_idle(rig, hand='r', seconds=3.4):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    k = Keys(lag={'head': 2, 'hair': 3, 'cape': 3})
    gazing = dict(beheld(b), **guard(b, 96, (0.42, -0.2, -0.25), 28))
    for f in (0, n):
        k.key(f, **gazing, spine=V(2, 0, b.yaw(-6)), head=V(14, 0, b.yaw(-10)), hair=V(0, 0, 0))
    k.key(20, **gazing, spine=V(3, 0, b.yaw(-6)), head=V(15, 4, b.yaw(-12)))
    k.key(31, 'out', **clasped(b), **guard(b, 22, (0.35, -0.55, 0.45), -6), spine=V(-4, 0, b.yaw(12)),
          head=V(-8, 0, b.yaw(28)), hair=V(6, 0, 0))
    k.key(44, **guard(b, 26, (0.35, -0.56, 0.44), -8), spine=V(-4, 0, b.yaw(12)), head=V(-8, 0, b.yaw(26)))
    k.key(54, 'smooth', **guard(b, 30, (0.55, -0.45, 0.42), 34), spine=V(-4, 0, b.yaw(-14)), head=V(-8, 0, b.yaw(-28)))
    k.key(66, **guard(b, 34, (0.55, -0.45, 0.4), 36), spine=V(-4, 0, b.yaw(-14)), head=V(-8, 0, b.yaw(-28)))
    k.key(73, 'smooth', **guard(b, -35, (0.4, 0.0, 0.75), 20), spine=V(-6, 0, b.yaw(-4)), head=V(-8, 0, b.yaw(-10)))
    k.key(80, 'in', **guard(b, 60, (0.45, -0.35, 0.3), 24), spine=V(2, 0, b.yaw(-10)), head=V(0, 0, 0), hair=V(6, 0, 0))
    k.key(86, 'out', **clasped(b), **guard(b, 104, (0.42, -0.2, -0.22), 28), spine=V(3, 0, b.yaw(-8)))

    def pose(f):
        ch = restless(rig, m, f, n, (('fore_r', 0.4, 0.12, 0.3), ('hind_l', 0.66, 0.1, 0.08)), ((0.38, 0.16),),
                      sidle=0.5, arch=0.6)
        ch.update(k(f if f < n else 0))
        ch['hips'] = V(0, 0, 0)
        ch['cape'] = V(5 * bob(f, n, 3) - 0.35 * max(0.0, ch['head'].x), 2 * wave(f, n, 2), 0)
        ch['spine'] = ch['spine'] + V(1.2 * wave(f, n, 2), 0, 0)
        return ch

    return Clip(n, mount_grounded(rig, m, pose), loop=True)


def choice_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    planted = together(*(m.planted(leg) for leg in m.legs))
    k = Keys(lag={'head': 1, 'cape': 2, 'hair': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m))
    k.key(8, **planted, **b.arm(hand, b.wrist(hand, -0.1, -0.2, 0.3), b.tip(4), (0.9, 0.3, -0.4)), spine=V(4, 0, 0),
          head=V(6, 0, 0))
    k.key(18, 'out', **up(b, -8, 0.96, out=0.16), spine=V(-8, 0, b.yaw(-6)), head=V(-18, 0, b.yaw(-6)), cape=V(12, 0, 0),
          hair=V(8, 0, 0), **hoof(m, 'fore_l', -0.14, 0.42, 88), mount_neck=V(-8, 0, 4), mount_head=V(6, 0, 0),
          mount_tail=V(8, 0, 0))
    k.key(26, 'in', **m.planted('fore_l'), **m.body(3, 0, 0, at=V(0, 0, -0.03 * h)), mount_neck=V(6, 0, 0),
          mount_head=V(4, 0, 0))
    lowered = b.arm(hand, b.wrist(hand, 0.22, 0.02, 0.0), b.aim((0.75, -0.55, -0.2), (0, 0, 1)), (0.9, 0.3, -0.3))
    kissed = b.arm(b.off, b.near(-0.62, -0.5, 0.4, b.off), b.tip(-20), (0.8, 0.0, -0.5))
    k.key(36, 'out', **lowered, spine=V(0, 0, 0), head=V(4, 0, 0), cape=V(-4, 0, 0))
    k.key(44, 'smooth', **kissed, spine=V(4, 0, 0), head=V(16, 0, b.yaw(-8)), hair=V(-4, 0, 0), cape=V(-9, 0, 0), mount_neck=V(8, 0, -4),
          mount_head=V(10, 0, 0))
    k.key(56, **kissed, **lowered, spine=V(5, 0, 0), head=V(18, 0, b.yaw(-8)))
    return into_book(rig, Clip(n, mount_grounded(rig, m, k)), 58, seconds=0.6, hold=0.4, ease='out')


def gift_moment(rig, hand='r'):
    b = Body(rig, hand)
    m = Steed(rig)
    bowed = dict(seated(b, m), **clasped(b), **guard(b, 100, (0.42, -0.2, -0.25), 28))
    bowed.update(spine=V(6, 0, 0), head=V(16, 0, 0), cape=V(-6, 0, 0), mount_neck=V(8, 0, 0))
    lifted = dict(rig.book)
    lifted.update(**b.arm(b.off, b.near(0.05, -0.55, 0.78, b.off), b.tip(-20), (0.9, 0.2, -0.4)),
                  **guard(b, 110, (0.45, -0.1, -0.3), 40))
    lifted.update(spine=V(-7, 0, b.yaw(-8)), head=V(-22, 0, b.yaw(-14)), hair=V(8, 0, 0), cape=V(12, 0, 0),
                  mount_neck=V(-6, 0, 0), mount_head=V(8, 0, 0))
    return struck(rig, bowed, lifted, height=1.0)


CLIPS = dangling(kept({'idle': evenstar_idle, 'victory': choice_victory, 'moment': gift_moment}))

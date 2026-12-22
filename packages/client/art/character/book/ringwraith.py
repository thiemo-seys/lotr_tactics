from clips import Body, Keys, blended, fit, frames_for, into_book, level, robed, wave
from rig import Clip, V

from character.book.elrond import Sword
from character.book.eomer import BEAT, struck
from character.book.hama import paced
from character.common import bump, feet


def knife(b, x, y, z, way, face=(1, 0, 0), elbow=(0.9, 0.2, -0.4)):
    return b.arm(b.hand, b.near(x, y, z), b.aim(way, face), elbow)


def unveiled_idle(rig, hand='r', seconds=3.6):
    b = Body(rig, hand)
    s = Sword(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 3})
    tall = {**feet(b), **s.at(0.35, -0.5, -0.55, (0.35, -0.75, -0.35)), **knife(b, 0.25, -0.4, -0.6, (0.1, -0.9, -0.2)),
            'hips_at': V(0, 0.01, 0.02 * leg), 'hips': V(0, 0, 4), 'spine': V(2, 0, 6), 'head': V(-4, 6, -6)}
    for start in (0, n):
        k.key(start, **tall)
    k.key(12, head=V(-4, 9, -10))
    k.key(34, **s.at(0.0, -0.75, 0.15, (-0.05, -0.6, 0.8)), spine=V(9, 0, -12), hips=V(2, 0, -4),
          hips_at=V(0, -0.03 * leg, 0.0), head=V(-10, -8, 10))
    k.key(50, spine=V(11, 0, -13), head=V(-12, -9, 11))
    k.key(54, 'out', head=V(-10, 13, 4))
    k.key(68, **s.at(-0.2, -0.75, 0.2, (-0.55, -0.25, 0.8)), **knife(b, -0.25, -0.8, 0.0, (-0.65, -0.25, 0.75)),
          spine=V(13, 0, 0), hips=V(3, 0, 0), hips_at=V(0, -0.04 * leg, -0.08 * leg), head=V(-14, 0, 0))
    k.key(84, **s.at(-0.1, -0.78, 0.15, (-0.7, -0.25, 0.7)), **knife(b, -0.15, -0.82, -0.05, (-0.8, -0.25, 0.6)),
          spine=V(15, 0, 0), head=V(-17, 0, 0))
    k.key(91, 'in', **s.at(0.6, -0.5, -0.3, (0.75, -0.5, 0.1)), **knife(b, 0.6, -0.5, -0.35, (0.8, -0.6, 0.1)),
          spine=V(4, 0, 2), hips_at=V(0, 0, 0.03 * leg), head=V(-8, 3, -2))

    def pose(f):
        ch = k(f if f < n else 0)
        drift = wave(f, n, 1)
        ch['hips_at'] = ch['hips_at'] + V(0.05 * leg * drift, 0, 0)
        ch['hips'] = ch['hips'] + V(0, -2.5 * drift, 0)
        ch['spine'] = ch['spine'] + V(1.2 * wave(f, n, 2), 1.5 * drift, 0)
        return ch

    return Clip(n, pose, loop=True)


def weathertop_victory(rig, hand='r', seconds=2.95):
    b = Body(rig, hand)
    s = Sword(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(9, **s.at(-0.35, -0.6, 0.45, (-0.75, 0.3, 0.6)), **knife(b, -0.35, -0.7, 0.3, (-0.75, 0.2, 0.6)),
          hips_at=V(0, 0.02 * leg, -0.12 * leg), spine=V(16, 0, 0), head=V(-8, 0, 0))
    k.key(14, 'in', **s.at(0.6, -0.4, -0.2, (0.65, -0.6, 0.2)), **knife(b, 0.7, -0.45, -0.3, (0.85, -0.5, -0.2)),
          hips_at=V(0, -0.06 * leg, -0.1 * leg), spine=V(10, 0, 0), head=V(-14, 0, 0))
    k.key(19, 'out', **s.at(0.75, -0.2, -0.3, (0.85, 0.0, -0.25)), **knife(b, 0.75, -0.2, -0.35, (0.9, 0.0, -0.3)),
          spine=V(12, 0, 0))
    k.key(29, **s.at(0.5, -0.6, -0.3, (0.55, -0.35, 0.6)), **knife(b, 0.25, -0.3, -0.65, (0.2, -0.9, -0.2)),
          hips_at=V(0, 0, -0.24 * leg), hips=V(8, 0, 0), spine=V(26, 0, 6), head=V(-4, 0, 0))
    k.key(38, 'out', **s.at(0.3, -0.05, 0.98, (0.05, 0.0, 1.0)), **knife(b, 0.6, 0.1, -0.6, (0.6, -0.3, -0.6)),
          hips_at=V(0, 0, 0.05 * leg), hips=V(-2, 0, 0), spine=V(-12, 0, -8), head=V(-26, 0, 4))
    for i, f in enumerate(range(41, 54, 2)):
        shake = (1 if i % 2 else -1) * (1 - i / 9)
        k.key(f, spine=V(-12, 2.5 * shake, -8), head=V(-26, -4 * shake, 4 + 5 * shake))
    k.key(56, spine=V(-4, 0, 0), head=V(-10, 0, 0), hips=V(0, 0, 0), hips_at=V(0, -0.02 * leg, -0.03 * leg))
    return into_book(rig, Clip(n, k), 53, seconds=0.45, hold=0.65, ease='in')


def risen_moment(rig, hand='r'):
    b = Body(rig, hand)
    s = Sword(rig, 'l')
    leg = b.leg
    crouched = dict(rig.book, **s.at(0.45, -0.55, -0.5, (0.45, -0.8, 0.12)), **knife(b, 0.25, -0.4, -0.6, (0.1, -0.9, -0.2)),
                    hips_at=V(0, 0.0, -0.3 * leg), hips=V(8, 0, 0), spine=V(26, 0, 8), head=V(2, 0, 0))
    aloft = dict(rig.book, **s.at(0.3, -0.05, 0.98, (0.05, 0.0, 1.0)), hips_at=V(0, 0, 0.05 * leg), hips=V(-2, 0, 0),
                 spine=V(-11, 0, -8), head=V(-20, 0, 4))
    lowest, arrived = sum(BEAT) / 2, BEAT[1] - 1
    clip = paced(struck(rig, crouched, crouched, height=1.0), (0, lowest - 5), (28, lowest), (31, lowest), (41, arrived),
                 (arrived, arrived))

    def pose(f):
        return blended(rig, clip.pose(f), aloft, bump(f, 31, 51))

    return clip.with_pose(level(rig, pose))


CLIPS = robed(fit({'idle': unveiled_idle, 'victory': weathertop_victory, 'moment': risen_moment}, between=True))

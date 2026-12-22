from clips import Body, Keys, Pole, fit, frames_for, into_book, made, mix, robed, wave
from rig import Clip, V, aligning

from character.common import feet
from character.gandalf import staff

STAFF = 'l'


class Sword:
    def __init__(self, rig, hand='r'):
        self.b = Body(rig, hand)
        grip, tip, edge = (rig.joint(f'sword_{end}') for end in ('grip', 'tip', 'edge'))
        self.axis, self.edge = (tip - grip).normalized(), (edge - grip).normalized()

    def at(self, x, y, z, way, edge=(0, -1, 0), elbow=(0.9, 0.2, -0.4)):
        b = self.b
        along, across = b.out(*way).normalized(), b.out(*edge)
        across = (across - across.dot(along) * along).normalized()
        return b.arm(b.hand, b.near(x, y, z), aligning(self.axis, self.edge, along, across), elbow)


def herald_idle(rig, seconds=3.4):
    s = Sword(rig)
    b = s.b
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2, 'cape': 3})
    guard = {**s.at(-0.05, -0.62, -0.1, (-0.45, -0.4, 0.8)), **feet(b, V(0.02, -0.04, 0), V(-0.03, 0.05, 0)),
             'hips_at': V(0, -0.01, -0.08 * leg), 'hips': V(2, 0, 4), 'spine': V(6, 0, 12), 'head': V(-4, 0, -10),
             'cape': V(2, 0, 0)}
    for start in (0, n):
        k.key(start, **guard)
    k.key(18, spine=V(4, 0, 14), head=V(-4, 0, 14))
    k.key(24, spine=V(8, 0, 10), hips_at=V(0, -0.01, -0.11 * leg))
    k.key(34, 'out', **s.at(0.3, -0.12, 0.95, (0.12, -0.05, 1.0)), spine=V(-9, 0, -12), hips=V(0, 0, -4),
          head=V(-10, 0, 6), hips_at=V(0, 0.01, 0.02 * leg), cape=V(12, 0, 0))
    k.key(56, **s.at(0.3, -0.1, 0.97, (0.08, 0.0, 1.0)), spine=V(-10, 0, -14), head=V(-10, 0, 26), cape=V(5, 0, 0))
    k.key(61, **s.at(0.34, 0.05, 0.9, (0.1, 0.35, 1.0)), spine=V(-11, 0, -16), head=V(-8, 0, 12))
    k.key(67, 'in', **s.at(-0.05, -0.85, 0.15, (-0.05, -0.75, 0.65)), spine=V(11, 0, 14), hips=V(4, 0, 6),
          head=V(-8, 0, -12), hips_at=V(0, -0.04 * leg, -0.12 * leg), cape=V(-4, 0, 0))
    k.key(84, **s.at(-0.05, -0.8, 0.1, (-0.08, -0.7, 0.7)), spine=V(9, 0, 13), head=V(-7, 0, -11), cape=V(4, 0, 0))

    def pose(f):
        ch = k(f if f < n else 0)
        breath = wave(f, n, 3)
        ch['spine'] = ch['spine'] + V(-1.2 * breath, 0, 0)
        ch['cape'] = ch['cape'] + V(1.5 * wave(f, n, 3, -0.15), 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def bruinen_victory(rig, seconds=2.95):
    s = Sword(rig)
    b = s.b
    sb, p = Body(rig, STAFF), Pole(rig, STAFF)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(0, **p.planted())
    k.key(8, **s.at(0.5, 0.1, -0.05, (0.8, 0.45, 0.35), (0, 0, -1)), hips_at=V(0, 0.02 * leg, -0.12 * leg),
          hips=V(4, 0, -10), spine=V(10, 0, -26), head=V(-4, 0, 16), cape=V(-4, 0, 0), **p.planted())
    k.key(11, 'in', **s.at(0.55, -0.45, -0.1, (0.7, -0.35, 0.65), (0, 0, -1)))
    k.key(14, 'linear', **s.at(0.2, -0.85, 0.0, (0.2, -0.6, 0.75), (-1, 0, 0)), spine=V(12, 0, 4), cape=V(6, 0, 0))
    k.key(18, 'linear', **s.at(-0.3, -0.62, 0.2, (-0.75, -0.3, 0.6), (-0.6, 0.6, 0)), hips=V(2, 0, 10),
          spine=V(8, 0, 28), head=V(-6, 0, -14), hips_at=V(0, -0.02 * leg, -0.08 * leg), cape=V(10, 0, 0))
    k.key(24, 'out', **s.at(-0.25, -0.55, 0.3, (-0.6, -0.15, 0.8), (-0.6, 0.6, 0)), spine=V(6, 0, 30), **p.planted())
    k.key(35, 'out', **s.at(0.25, -0.15, 1.0, (0.0, 0.0, 1.0)), hips=V(0, 0, 0), spine=V(-12, 0, 0),
          head=V(-20, 0, 0), hips_at=V(0, 0, 0.03 * leg), cape=V(14, 0, 0), **staff(sb, p, 0.03, -0.08, 0.6, -4))
    k.key(48, **s.at(0.22, -0.15, 1.02, (-0.05, 0.0, 1.0)), spine=V(-13, 0, 0), head=V(-22, 0, 0), cape=V(6, 0, 0),
          **staff(sb, p, 0.03, -0.08, 0.66, -4))
    k.key(54, 'in', spine=V(2, 0, 0), head=V(-6, 0, 0), hips_at=V(0, 0, -0.1 * leg), cape=V(-3, 0, 0),
          **p.planted())
    k.key(62, hips_at=V(0, 0, 0), spine=V(-3, 0, 0), cape=V(6, 0, 0), **p.planted())
    return into_book(rig, Clip(n, k), 52, seconds=0.4, hold=0.7, ease='out')


def levelled_bolt(rig):
    s = Sword(rig)
    clip = made(rig, 'attack', 'bolt')
    strike, n = clip.marks['strike'], clip.frames
    levelled = Keys().key(0, u=0.0).key(strike, u=1.0).key(strike + 5, u=1.0).key(n, u=0.0)
    ahead = s.at(0, 0, 0, (0.05, -0.85, 0.5))[f'hand_{s.b.hand}_aim']

    def pose(f):
        ch = clip.pose(f)
        key = f'hand_{s.b.hand}_aim'
        ch[key] = mix(key, ch[key], ahead, levelled.value('u', f))
        return ch

    aimed = clip.with_pose(pose)
    aimed.muzzle = (f'hand_{s.b.hand}', rig.joint('sword_grip').lerp(rig.joint('sword_tip'), 0.8))
    return aimed


CLIPS = robed(fit({'idle': herald_idle, 'victory': bruinen_victory, 'attack': levelled_bolt}, pole=STAFF, free=('victory',), between=True))

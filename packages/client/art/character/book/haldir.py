from clips import Keys, frames_for, wave
from rig import Clip, V

from character.book.legolas import Archer, valued
from character.common import feet
from character.faramir import upright


def marchwarden_idle(rig, seconds=3.8):
    a = Archer(rig)
    b, w = a.body, a.bow
    n = frames_for(seconds)
    leg = b.leg
    planted = upright(b, w, b.near(0.42, -0.3, -0.52), 3.0, (0.7, 0.4, -0.4))
    k = Keys(lag={'head': 2, 'cape': 3})
    watch = {**feet(b), **planted, 'hips_at': V(0.02 * leg, 0, -0.03 * leg), 'hips': V(0, 0, 6), 'spine': V(0, 0, 10),
             'head': V(0, 0, 4), 'cape': V(2, 0, 0)}
    for start in (0, n):
        k.key(start, **watch)
    k.key(20, hips_at=V(-0.03 * leg, 0, -0.02 * leg), spine=V(-2, 0, 2), head=V(-2, 0, -22))
    k.key(32, 'out', hips_at=V(-0.03 * leg, 0, 0.0), spine=V(-7, 0, 4), head=V(-10, 0, -18), cape=V(9, 0, 0))
    k.key(50, spine=V(-7, 0, 8), head=V(-10, 0, 14), cape=V(8, 0, 0))
    k.key(58, 'in', spine=V(12, 0, 16), head=V(-10, 0, 0), hips_at=V(0, -0.04 * leg, -0.1 * leg), cape=V(-3, 0, 0),
          **planted)
    k.key(66, spine=V(10, 0, 14), head=V(-9, 0, 0))
    drawn = w.swung(-16, 0.02)
    k.key(80, 'out', spine=V(4, 0, -4), hips=V(0, 0, 0), head=V(-6, 0, 0), hips_at=V(0, 0.02 * leg, -0.09 * leg),
          cape=V(8, 0, 0), **drawn)
    k.key(96, spine=V(2, 0, -6), head=V(-6, 0, 0), cape=V(3, 0, 0), **w.swung(-8, 0.02))
    slack = Keys().key(0, u=1.0).key(72, u=1.0).key(84, 'out', u=0.3).key(94, u=0.0).key(98, u=0.05)
    slack.key(107, 'in', u=1.0)
    free = Keys().key(0, u=1.0).key(66, u=1.0).key(74, u=0.0).key(100, u=0.0).key(n, u=1.0)
    rest = V(0.2, -0.45, -0.72)
    signal = Keys().key(0, at=rest).key(20, at=rest).key(31, 'out', at=V(0.28, -0.12, 0.98))
    signal.key(50, at=V(0.26, -0.12, 0.95)).key(57, 'in', at=V(0.1, -0.95, -0.1)).key(65, at=V(0.12, -0.9, -0.14))
    signal.key(98, at=V(0.12, -0.9, -0.14)).key(100, at=rest).key(n, at=rest)

    def pose(f):
        g = f if f < n else 0
        ch = k(g)
        ch['spine'] = ch['spine'] + V(-1.4 * wave(f, n, 3), 0, 0)
        return ch

    clip = Clip(n, pose, loop=True)
    return a.handled(clip, lambda f: slack.value('u', f % n), lambda f: free.value('u', f % n),
                     lambda f, motions: a.beside(motions, *signal.value('at', f % n)))


ELANOR = V(-0.36, -0.04, 0.12)


def cerin_amroth_victory(rig, seconds=2.95):
    a = Archer(rig)
    b, w = a.body, a.bow
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2, 'cape': 2})
    k.key(0, **b.still())
    planted = upright(b, w, b.near(0.5, -0.45, -0.2), 4.0, (0.7, 0.4, -0.4))
    knee = {'foot_l_at': b.rest['foot_l_at'] + V(0.02, -0.1, 0), 'foot_r_at': b.rest['foot_r_at'] + V(0.04, 0.16, 0.05),
            'foot_r': V(55, 0, 0)}
    down = {'hips_at': V(-0.02, 0, -0.5 * leg), 'hips': V(6, -4, -6), 'spine': V(24, -8, -12), 'head': V(20, 0, -14)}
    k.key(12, **knee, **planted, **down, cape=V(-6, 0, 0))
    k.key(25, spine=V(26, -9, -14), head=V(24, 0, -16), cape=V(-4, 0, 0))
    k.key(30, **knee, hips_at=V(-0.02, 0, -0.46 * leg), spine=V(18, -4, -8), head=V(8, 0, -8))
    k.key(35, foot_r_at=b.rest['foot_r_at'] + V(0.01, 0.06, 0.04))
    k.key(38, 'out', **feet(b), foot_r=V(0, 0, 0), hips_at=V(0, 0, 0.02 * leg), hips=V(0, 0, 0), spine=V(-10, 0, -4),
          head=V(-16, 0, -4), cape=V(14, 0, 0), **upright(b, w, b.near(0.5, -0.4, 0.1), 6.0))
    k.key(46, hips_at=V(0, 0, -0.03 * leg), spine=V(-6, 0, 0), cape=V(4, 0, 0))
    slack = Keys().key(0, u=0.0).key(6, 'out', u=1.0)
    free = Keys().key(1, u=0.0).key(8, u=1.0).key(39, u=1.0).key(48, u=0.0)
    lifted = Keys().key(0, u=0.0).key(26, u=0.0).key(37, 'out', u=1.0)

    def touching(f, motions):
        high, aim, elbow = a.beside(motions, 0.3, -0.4, 0.95)
        u = lifted.value('u', f)
        return ELANOR.lerp(high, u), aim, elbow

    clip = a.handled(Clip(n, k), valued(slack), valued(free), touching, swing=0.12)
    return a.drawn_to_book(clip, 48, seconds=0.6, hold=0.7)


CLIPS = {'idle': marchwarden_idle, 'victory': cerin_amroth_victory}

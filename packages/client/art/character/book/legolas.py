import math

from clips import EASES, ROOM, Body, Bow, Keys, fit, frames_for, into_book, kept, kept_between, sole_lift
from mathutils import Quaternion
from rig import Clip, V, aligning

from character.common import bob, feet
from character.faramir import upright

HEAD_YAW = 25


class Archer:
    def __init__(self, rig):
        self.rig = rig
        self.bow = Bow(rig, 'l')
        self.body = Body(rig, 'l')
        self.draw = self.bow.draw
        self.forearm = (self.bow.wrist - rig.joint(f'elbow_{self.draw}')).normalized()
        self.grip = self.bow.chord

    def turned_to(self, forearm, along):
        return aligning(self.forearm, self.grip, V(*forearm).normalized(), V(*along).normalized())

    def at_brow(self, motions, yaw):
        head = motions['head']
        face = V(math.sin(math.radians(yaw)), -math.cos(math.radians(yaw)), 0)
        side = face.cross(V(0, 0, 1))
        brow = self.rig.joint('neck') + V(0, 0, 0.3) + 0.135 * face + 0.1 * side
        aim = self.turned_to(-side + 0.2 * face + V(0, 0, 0.35), face)
        return head(brow), head.turn @ aim, head.turn @ (side + V(0, 0, -0.1))

    def beside(self, motions, x, y, z, elbow=(0.7, 0.4, -0.5)):
        b, chest = self.body, motions['spine']
        return chest(b.near(x, y, z, self.draw)), chest.turn.copy(), chest.turn @ b.out(*elbow, self.draw)

    def handled(self, clip, slack, free, where, swing=0.07):
        rig, w, h = self.rig, self.bow, self.draw

        def nocked(f):
            ch = clip.pose(f)
            w.strung(ch, slack(f), nocked=True)
            return ch

        pose = kept(rig, nocked, ROOM, False)
        pose = kept_between(rig, clip.with_pose(pose), ROOM)

        def posed(f):
            ch = pose(f)
            motions = rig.solve(ch)
            on = w.on_string(ch, slack(f), motions)
            u = free(f)
            if u > 0:
                at, aim, elbow = where(f, motions)
                key = f'hand_{h}_at'
                out = motions['spine'].turn @ (swing * math.sin(math.pi * u) * w.aim)
                on[key] = on[key].lerp(at, u) + out
                on[f'hand_{h}_aim'] = on[f'hand_{h}_aim'].slerp(near(on[f'hand_{h}_aim'], aim), u)
                on[f'elbow_{h}'] = on[f'elbow_{h}'].normalized().lerp(elbow.normalized(), u).normalized()
            ch.update(on)
            return ch

        return clip.with_pose(posed)

    def drawn_to_book(self, clip, start, seconds, hold):
        rig, w, h = self.rig, self.bow, self.draw
        booked = into_book(rig, clip, start, seconds=seconds, hold=hold)
        turn = frames_for(seconds)

        def posed(f):
            ch = booked.pose(f)
            if f <= start:
                return ch
            u = EASES['smooth'](min(1.0, (f - start) / turn))
            motions = rig.solve(ch)
            bow, hand = motions[f'hand_{self.body.hand}'], motions[f'hand_{h}']
            at = bow(w.wrist) + bow.turn @ V(*ch['string_at'])
            reach = max(0.0, 1 - max(0.0, u - 0.6) / 0.4)
            ch[f'hand_{h}_at'] = hand.at.lerp(at, reach)
            ch[f'hand_{h}_aim'] = hand.turn.slerp(near(hand.turn, bow.turn), reach)
            ch[f'elbow_{h}'] = motions['spine'].turn @ V(*rig.book[f'elbow_{h}']).normalized().lerp(
                w.elbow.normalized(), 1 - u)
            ch[f'hand_{h}_world'] = 1.0
            return ch

        return booked.with_pose(posed)


def near(a, b):
    b = Quaternion(b)
    return -b if a.dot(b) < 0 else b


def valued(keys):
    return lambda f: keys.value('u', f)


def sharp_eyed_idle(rig, seconds=3.6):
    a = Archer(rig)
    b, w = a.body, a.bow
    n = frames_for(seconds)
    leg = b.leg
    ready = {**feet(b), 'hips_at': V(0, 0, -0.11 * leg), 'hips': V(2, 0, 0), 'spine': V(7, 0, 0),
             'head': V(-5, 0, 0), **w.swung(-4, 0.02)}
    k = Keys(lag={'head': 1})
    for start in (0, n):
        k.key(start, **ready)
    k.key(8, **ready)
    k.key(22, 'out', hips_at=V(0.05 * leg, 0, 0.05 * leg), hips=V(0, 0, -4), spine=V(2, 3, -10), head=V(-10, 0, 14),
          **w.swung(-42, -0.02, 0.02))
    k.key(38, hips=V(0, 0, -4), spine=V(3, 3, -8), head=V(-11, 0, 20))
    k.key(62, hips_at=V(-0.03 * leg, 0, 0.05 * leg), hips=V(0, 0, -10), spine=V(5, -2, -20), head=V(-9, 0, -30),
          **w.swung(-38, -0.02, 0.02))
    k.key(74, spine=V(6, -2, -22), head=V(-9, 0, -34))
    k.key(83, 'out', hips_at=V(0, 0, -0.13 * leg), hips=V(3, 0, -4), spine=V(9, 0, -8), head=V(-7, 0, -8),
          **w.swung(4, 0.02))
    k.key(94, **ready)
    toes = Keys().key(9, u=0.0).key(22, 'out', u=1.0).key(70, u=1.0).key(80, 'in', u=0.0)
    slack = Keys().key(8, u=0.0).key(16, 'out', u=1.0).key(77, u=1.0).key(88, 'out', u=-0.6).key(n, u=0.0)
    free = Keys().key(11, u=0.0).key(23, u=1.0).key(68, u=1.0).key(77, u=0.0)

    def pose(f):
        g = f if f < n else 0
        ch = k(g)
        pitch = 24.0 * toes.value('u', g)
        for s in ('l', 'r'):
            ch[f'foot_{s}'] = V(pitch, 0, 0)
            ch[f'foot_{s}_at'] = b.rest[f'foot_{s}_at'] + V(0, 0, sole_lift(rig, s, pitch))
        ch['spine'] = ch['spine'] + V(-1.5 * bob(f, n, 3), 0, 0)
        return ch

    clip = Clip(n, pose, loop=True)
    return a.handled(clip, lambda f: slack.value('u', f % n), lambda f: free.value('u', f % n),
                     lambda f, motions: a.at_brow(motions, HEAD_YAW))


def sky_shot_victory(rig, seconds=2.9):
    a = Archer(rig)
    b, w = a.body, a.bow
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(6, hips_at=V(0, 0, -0.2 * leg), spine=V(18, 0, 0), head=V(-10, 0, 0), **w.swung(-40, 0.0, 0.03))
    k.key(12, 'out', hips_at=V(0, -0.02, 0.24 * leg), spine=V(-10, 0, 8), head=V(-8, 0, 0),
          **upright(b, w, b.near(0.45, -0.1, 0.8), 14.0))
    k.key(15, hips_at=V(0, -0.02, 0.25 * leg), spine=V(-8, 0, 8))
    lunge = {'foot_l_at': b.rest['foot_l_at'] + V(0.05, -0.12, 0), 'foot_r_at': b.rest['foot_r_at'] + V(-0.05, 0.1, 0)}
    k.key(21, 'in', hips_at=V(0.02, -0.02, -0.3 * leg), hips=V(6, 0, 6), spine=V(20, 0, 14), head=V(-22, 0, 6),
          **w.swung(-46, 0.0, 0.02), **lunge)
    k.key(25, 'out', hips_at=V(0.02, -0.02, -0.33 * leg), spine=V(23, 0, 16), head=V(-26, 0, 8))
    k.key(35, hips_at=V(0.02, -0.02, -0.3 * leg), spine=V(16, 0, 8), head=V(-28, 0, 4), **w.swung(-22, 0.0, 0.02))
    k.key(46, **lunge)
    k.key(52, **feet(b))
    leap = Keys().key(6, u=0.0).key(12, 'out', u=1.0).key(15, u=1.0).key(20, 'in', u=0.0)
    slack = Keys().key(0, u=0.0).key(5, 'out', u=1.0)
    free = Keys().key(2, u=0.0).key(8, u=1.0).key(29, u=1.0).key(36, u=0.0)

    def pose(f):
        ch = k(f)
        up = leap.value('u', f)
        ch['foot_l_at'] = ch['foot_l_at'] + V(0, 0.05 * up, 0.42 * leg * up)
        ch['foot_r_at'] = ch['foot_r_at'] + V(0, 0.1 * up, 0.28 * leg * up)
        ch['foot_l'], ch['foot_r'] = V(18 * up, 0, 0), V(34 * up, 0, 0)
        return ch

    fling = Keys().key(0, at=V(0.6, -0.45, -0.15)).key(12, at=V(0.75, 0.25, -0.1)).key(24, at=V(0.65, 0.4, -0.35))
    fling.key(31, at=V(0.6, -0.55, -0.1))

    def flung(f, motions):
        return a.beside(motions, *fling.value('at', f), (0.3, 0.8, -0.3))

    clip = a.handled(Clip(n, pose), valued(slack), valued(free), flung)
    return a.drawn_to_book(clip, 36, seconds=0.75, hold=0.8)


CLIPS = {
    'idle': sharp_eyed_idle,
    'victory': sky_shot_victory,
    **fit({
        'attack': ('shot', {'drawn': True, 'deeper': 2.7, 'anchor': 'chin'}),
        'cast': ('flurry', {'snap': (0.14, -0.02, 0.02), 'deeper': 1.3, 'surf': 0.16}),
    }, bow='l'),
}

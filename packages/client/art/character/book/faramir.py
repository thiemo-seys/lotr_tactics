import math

from clips import EASES, Body, Bow, Keys, frames_for, into_book, placed
from mathutils import Quaternion
from rig import Clip, V

from character.book.balin import Cloth
from character.common import bob, feet
from character.faramir import at_draw

TORSO_YAW = math.radians(-22)
CLOAK_SWING = [Cloth('cape', V(math.cos(TORSO_YAW), math.sin(TORSO_YAW), 0), low=-5, high=48, heave=0.8, clear=0.012)]


class Rod:
    def __init__(self, rig):
        self.rig = rig
        motions = rig.solve(rig.book)
        hand, rod = motions['hand_r'], motions['rod']
        back = hand.turn.inverted()
        self.turn, self.at = back @ rod.turn, back @ (rod.at - hand.at)
        self.foot = rig.joint(rig.bones['rod'][1])

    def drawn(self, ch, u):
        motions = self.rig.solve(ch)
        hand, chest = motions['hand_r'], motions['spine']
        turn, at = hand.turn @ self.turn, hand.at + hand.turn @ self.at
        worn = chest(self.foot)
        return placed(self.rig, ch, 'rod', worn.lerp(at, u), chest.turn.slerp(turn, u))


def watch_idle(rig, seconds=3.8):
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    k = Keys()
    low = dict(theta=-30.0, draw=0.62)
    calm = dict(hips_at=V(0, 0.01, -0.05 * leg), hips=V(0, 0, 0), spine=V(3, 0, 0), head=V(-4, 0, 0))
    k.key(0, **low, **calm)
    k.key(12, head=V(-5, 0, 34), spine=V(2, 0, 5))
    k.key(24, **low, head=V(-5, 0, 30), spine=V(2, 0, 4))
    k.key(38, 'out', theta=5.0, draw=0.0, hips_at=V(0, 0.03 * leg, -0.1 * leg), hips=V(0, 0, 3), spine=V(-4, 0, 8), head=V(1, 0, -4))
    k.key(58, theta=8.0, hips=V(0, 0, 2), spine=V(-5, 0, 2), head=V(1, 0, -2))
    k.key(78, theta=5.0, draw=-0.04, hips=V(0, 0, -3), spine=V(-4, 0, -14), head=V(1, 0, -3))
    k.key(96, theta=-26.0, draw=0.6, **calm)
    k.key(n, **low, **calm)

    def pose(f):
        ch = k(f if f < n else 0)
        theta = ch.pop('theta')
        ch.pop('draw')
        breath = bob(f, n, 3)
        ch.update(feet(b, V(0.02, -0.03, 0), V(-0.02, 0.03, 0)))
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.012 * leg * breath)
        ch['spine'] = ch['spine'] + V(-2 * breath, 0, 0)
        ch.update(w.swung(theta + 1.5 * breath, 0.015))
        return ch

    return Clip(n, pose, loop=True), lambda f: k.value('draw', f if f < n else 0)


def stowing(rig, w, ch, u):
    held = dict(ch)
    w.in_hand(held)
    motions = rig.solve(ch)
    w.arrow_to(ch, motions, *w.stowed(motions))
    ch['arrow'], ch['arrow_at'] = held['arrow'].lerp(ch['arrow'], u), held['arrow_at'].lerp(ch['arrow_at'], u)
    return ch


STOWING, STOWED, SEIZED, IN_HAND = 5, 9, 14, 23


def steward_victory(rig, seconds=2.95):
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    lowered = {k: rig.book[k] for k in ('hand_l_at', 'hand_l_aim', 'elbow_l')}
    offered = {k: rig.book[k] for k in ('hand_r_at', 'hand_r_aim', 'elbow_r')}
    forward = Quaternion(V(1, 0, 0), math.radians(14)) @ Quaternion(offered['hand_r_aim'])
    over = b.near(-0.6, -0.5, 0.26, 'r')
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(8, 'out', **w.swung(-34, 0.0, 0.04), **b.arm('r', b.near(0.42, 0.12, 0.55, 'r'), None, (0.9, 0.2, 0.2)),
          spine=V(-2, 0, 6), head=V(-4, 0, 12), hips_at=V(0, 0, -0.04 * leg))
    k.key(11, **b.arm('r', b.near(0.15, -0.55, 0.36, 'r'), None, (0.9, -0.1, -0.3)))
    k.key(SEIZED, **b.arm('r', over, None, (0.5, -0.4, -0.7)), spine=V(2, 0, -8), head=V(-2, 0, 20))
    k.key(IN_HAND, 'out', **b.arm('r', b.near(0.1, -0.7, 0.42, 'r'), offered['hand_r_aim'], (0.8, 0.1, -0.6)), **lowered,
          hips_at=V(0, 0, 0.0), spine=V(-5, 0, 10), head=V(-8, 0, 8), hips=V(0, 0, 6))
    k.key(29, foot_l_at=b.rest['foot_l_at'], foot_r_at=b.rest['foot_r_at'], foot_r=V(0, 0, 0), knee_r=b.rest['knee_r'])
    kneel = dict(hips_at=V(-0.02, 0.05, -0.39 * leg), hips=V(4, 0, 12), spine=V(14, 0, 10), head=V(12, 0, 2),
                 foot_l_at=b.rest['foot_l_at'] + V(-0.02, -0.08, 0), foot_r_at=b.rest['foot_r_at'] + V(0.03, 0.12, 0.05),
                 foot_r=V(48, 0, 0), knee_r=V(-0.25, -0.75, -0.6))
    give = b.arm('r', b.near(-0.05, -0.7, 0.26, 'r'), forward, (0.8, 0.2, -0.6))
    k.key(39, 'smooth', **kneel, **give)
    k.key(53, **kneel, **give)
    k.key(53, spine=V(17, 0, 10), head=V(18, 0, 2))
    rising = into_book(rig, Clip(n, k), 54, seconds=0.55, hold=0.5, ease='smooth')
    rod = Rod(rig)

    def pose(f):
        ch = rising.pose(f)
        w.strung(ch, min(1.0, f / 6))
        stowing(rig, w, ch, EASES['smooth'](min(1.0, max(0.0, (f - STOWING) / (STOWED - STOWING)))))
        return rod.drawn(ch, EASES['smooth'](min(1.0, max(0.0, (f - SEIZED + 2) / (IN_HAND - SEIZED)))))

    return Clip(n, pose)


def steward(rig):
    w = Bow(rig, 'l')
    ch = dict(rig.book)
    w.strung(ch, 1.0)
    motions = rig.solve(ch)
    w.arrow_to(ch, motions, *w.stowed(motions))
    return {name: ch[name] for name in ('string_at', 'arrow', 'arrow_at')}


CLIPS = {'idle': at_draw(watch_idle), 'victory': steward_victory, 'moment': 'pose'}

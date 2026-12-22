import math

from clips import EASES, Body, Keys, frames_for, grounded, into_book, pinned, placed, wave
from mathutils import Quaternion
from rig import Clip, V, aligning, turn_of

from character.common import bob, bump, feet
from character.gollum import floored

SLAPPED = 0.012


def fish_in(rig, ch, at, turn):
    chest = rig.solve(ch)['spine']
    return placed(rig, ch, 'fish', chest(at), chest.turn @ turn)


def nibbling(b, rig, ch, away, lift, twist):
    snout, tail = rig.joint('fish_snout'), rig.joint('fish_tail')
    middle = (snout + tail) / 2 + V(0, -0.075 * away, -0.05 * away + lift)
    turn = turn_of((0, twist, 0.4 * twist))
    fish_in(rig, ch, middle + turn @ (snout - (snout + tail) / 2), turn)
    for hand in (b.hand, b.off):
        side = turn @ b.out(1, 0, 0, hand)
        grip = middle + 0.115 * side
        way = (-0.6 * side + V(0, -0.55, 0.45)).normalized()
        aim = rig.aim(hand, way, V(0, 0, 1))
        ch.update(b.arm(hand, grip - 0.075 * way, aim, (0.9, 0.1, -0.5), world=0.0))
    return ch


def gnawing_idle(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    bites = ((0.0, 0.3), (0.62, 0.92))

    def pose(f):
        u = f / n
        gnaw = sum(bump(f, a * n, e * n) ** 0.3 for a, e in bites)
        gnaw = min(1.0, gnaw)
        tear = math.sin(math.tau * 9 * u) * gnaw
        glare = bump(f, 0.28 * n, 0.64 * n) ** 0.4
        side = math.tanh(5 * math.sin(math.tau * (u - 0.46) / 0.36)) * glare
        ch = b.planted()
        ch['hips_at'] = V(0.03 * leg * wave(f, n, 1), 0.02 * leg - 0.02 * leg * tear,
                          0.02 * leg + 0.02 * leg * bob(f, n, 3) - 0.05 * leg * glare)
        ch['hips'] = V(-6 + 2 * tear, 0, 4 * side)
        ch['spine'] = V(-10 + 4 * tear + 8 * glare, 3 * tear, 12 * side)
        ch['head'] = V(4 * gnaw - 5 * tear - 8 * glare, 9 * tear, 5 * tear + 24 * side)
        away = 1 - gnaw + 0.12 * tear
        nibbling(b, rig, ch, away, -0.05 * glare, 5 * tear - 10 * glare)
        return floored(rig, ch)

    return Clip(n, grounded(rig, pose), loop=True)


class Catch:
    def __init__(self, rig, hand):
        self.rig, self.hand = rig, f'hand_{hand}'
        book = rig.solve(rig.book)
        fist, fish = book[self.hand], book['catch']
        self.turn = fist.turn.inverted() @ fish.turn
        self.at = fist.turn.inverted() @ (fish.at - fist.at)
        wrist, knuckles = rig.joint(f'wrist_{hand}'), rig.joint(f'fist_{hand}')
        body = rig.joint('catch_tail') - rig.joint('catch_snout')
        self.swung = aligning(body, V(0, 0, 1), knuckles - wrist, V(1, 0, 0))
        self.gripped = 0.6 * (knuckles - wrist)

    def seized(self, ch, share, shown):
        ch['catch'], ch['catch_at'] = V(0, 0, 0), V(0, 0, 0)
        if share <= 0:
            return ch
        motions = self.rig.solve(ch)
        fist, tucked = motions[self.hand], motions['catch']
        held = fist.turn @ self.swung.slerp(self.turn, shown)
        at = tucked.at.lerp(fist.at + fist.turn @ self.gripped.lerp(self.at, shown), share)
        turn = Quaternion(tucked.turn).slerp(held, share)
        return placed(self.rig, ch, 'catch', at, turn)

    def cleared(self, ch, share, shown):
        ch = self.seized(ch, share, shown)
        low = self.rig.lowest(ch, ['catch'])
        if share < 1 or low >= SLAPPED:
            return ch
        chest = self.rig.solve(ch)['spine'].turn
        world = float(ch.get(f'{self.hand}_world', 0.0))
        lift = V(0, 0, SLAPPED - low)
        ch[f'{self.hand}_at'] = ch[f'{self.hand}_at'] + (1 - world) * (chest.inverted() @ lift) + world * lift
        return self.seized(ch, share, shown)


def fishes_victory(rig, hand='r', paw='l', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    catch = Catch(rig, hand)
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    k.key(0, **pinned(rig, {}, paw), **{f'hand_{hand}_world': 0.0})
    behind = b.arm(hand, b.near(0.45, 0.6, -0.55), b.aim((0.1, 0.7, -0.7), (0, 0.6, 0.6)), (0.9, 0.5, 0.0), world=0.0)
    k.key(9, **behind, hips_at=V(0, -0.02 * leg, 0.0), spine=V(4, 0, b.yaw(-14)), head=V(4, 0, b.yaw(-30)))
    high = b.arm(hand, b.near(0.35, -0.3, 0.75), b.aim((0.1, -0.3, 0.9), (0, -1, -0.2)), (0.8, 0.3, -0.4), world=0.0)
    slap = b.arm(hand, b.near(0.1, -0.85, -0.4), b.aim((0.0, -0.8, -0.5), (0, -0.5, 0.8)), (0.8, 0.3, -0.4), world=0.0)
    for start, yaw in ((9, -10), (21, 8)):
        k.key(start + 7, 'out', **high, hips_at=V(0, 0.03 * leg, 0.08 * leg), spine=V(-18, 0, b.yaw(yaw)), head=V(-10, 0, 0))
        k.key(start + 11, 'in', **slap, hips_at=V(0, -0.05 * leg, -0.08 * leg), spine=V(16, 0, b.yaw(-yaw)), head=V(6, 0, 0))
    k.key(37, **slap, spine=V(17, 0, 0), head=V(14, 14, 0), hips_at=V(0, -0.04 * leg, -0.06 * leg))
    k.key(43, **feet(b), **pinned(rig, {}, paw), spine=V(17, 0, 0), head=V(14, -14, 0))
    for start in (43, 53):
        up = V(0, 0, 0.2 * leg)
        k.key(start + 5, 'out', **high, **feet(b, up, up), hips_at=V(0, 0, 0.24 * leg), spine=V(-16, 0, 0), head=V(-18, 0, 0),
              **b.arm(paw, b.near(0.55, -0.35, 0.3, paw), rig.rest[f'hand_{paw}_aim'], (0.6, 0.4, -0.6), world=0.0))
        k.key(start + 10, 'in', **feet(b), hips_at=V(0, 0, -0.08 * leg), spine=V(6, 0, 0), head=V(0, 0, 0))

    def pose(f):
        return floored(rig, k(f))

    shown = into_book(rig, Clip(n, pose), 62, seconds=0.35, hold=0.5, ease='out')
    smooth = EASES['smooth']

    def held(f):
        share, bare = (smooth(min(1.0, max(0.0, u))) for u in ((f - 7) / 4, (f - 60) / 10))
        return catch.cleared(shown.pose(f), share, bare)

    return shown.with_pose(grounded(rig, held))


CLIPS = {'idle': gnawing_idle, 'victory': fishes_victory}

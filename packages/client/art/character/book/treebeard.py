import math

import numpy as np
from clips import EASES, ROOM, TOUCH, Body, Keys, fit, frames_for, into_book, made, placed, swaying, wave
from mathutils import Vector
from rig import Clip, V, aligning, measured, turn_of

from character.common import bump, feet
from character.treebeard import boulder, by_rest, open_hand

STRETCH = 0.985
TORN, SECONDS = 58, 0.5
OUTWARD = V(1, -0.3, 0.3)
AHEAD = V(0, -0.34, 0)
HIDDEN, HIDDEN_TILT = V(0, -0.1, 1.36), (6, 0, 0)
FLUNG_UP, FLUNG_ROOM = 0.2, 0.92
FOLLOW_THROUGH, TUCKED = V(0.08, -0.45, -0.15), V(-0.15, 0.5, -0.85)


def breaking_isengard(rig):
    chest = rig.joint('waist')
    over = aligning(rig.joint('fist_l') - rig.joint('wrist_l'), OUTWARD, V(-0.15, 0, 1), V(1, 0, 0))
    drop = 0.0
    while True:
        ch = {'boulder': V(0, 0, 0), 'boulder_at': V(0, 0, 0),
              'hand_r_at': rig.book['hand_r_at'] - V(0, 0, drop)}
        motions = rig.solve({**rig.book, **ch})
        spine = motions['spine']
        back = spine.turn.inverted()
        ch['hand_l_at'] = chest + back @ (motions['boulder'](rig.joint('block_left')) - spine.at)
        ch['hand_l_aim'] = back @ over
        if all((ch[f'hand_{s}_at'] - rig.joint(f'shoulder_{s}')).length <= STRETCH * rig.reach(f'arm_{s}')
               for s in ('l', 'r')):
            return ch
        drop += 0.01


def hefting_idle(rig, hand='r', seconds=3.8):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = feet(b, V(0.05, 0, 0), V(-0.05, 0, 0))
    k = Keys(lag={'head': 2})
    for start in (0, n):
        k.key(start, **wide, **by_rest(b, hand, 0.02, 0.0, 0.02), **by_rest(b, b.off, 0.05, -0.05, 0.02),
              hips_at=V(b.side * 0.04 * leg, 0, -0.08 * leg), hips=V(2, 0, 0), spine=V(9, 0, b.yaw(4)), head=V(-10, 0, b.yaw(8)))
    k.key(20, 'in', **by_rest(b, hand, 0.0, -0.02, -0.08), hips_at=V(b.side * 0.04 * leg, 0, -0.17 * leg),
          spine=V(14, 0, b.yaw(6)), head=V(-8, 0, b.yaw(4)))
    k.key(32, 'out', **by_rest(b, hand, 0.12, -0.05, 0.36), **by_rest(b, b.off, 0.12, -0.12, 0.12),
          hips_at=V(b.side * 0.05 * leg, 0.01 * leg, -0.01 * leg), spine=V(-4, 0, b.yaw(-4)), head=V(-16, 0, b.yaw(-6)))
    k.key(42, 'in', **by_rest(b, hand, 0.05, -0.02, -0.02), hips_at=V(b.side * 0.05 * leg, 0, -0.15 * leg),
          spine=V(10, 0, b.yaw(2)), head=V(-6, 0, 0))
    k.key(62, 'out', **open_hand(b, 0.12, -0.92, 0.12), **by_rest(b, hand, 0.06, 0.02, 0.06),
          hips_at=V(-b.side * 0.05 * leg, -0.02 * leg, -0.08 * leg), hips=V(2, 0, b.yaw(8)), spine=V(8, 0, b.yaw(16)),
          head=V(-14, 0, b.yaw(-30)))
    k.key(82, **open_hand(b, 0.3, -0.82, 0.2), hips=V(2, 0, b.yaw(-6)), spine=V(3, 0, b.yaw(-14)),
          head=V(-18, 0, b.yaw(-6)))
    k.key(96, **by_rest(b, b.off, 0.14, -0.2, 0.2), hips=V(2, 0, 0), spine=V(2, 0, b.yaw(-4)), head=V(-20, 0, b.yaw(20)))

    def pose(f):
        ch = k(f if f < n else 0)
        ch['hips_at'] = ch['hips_at'] + V(0, 0, 0.015 * leg * wave(f, n, 2))
        ch['spine'] = ch['spine'] + V(-1.5 * wave(f, n, 2), 0, 0)
        return ch

    return Clip(n, pose, loop=True)


def walls_down_victory(rig, hand='r', seconds=3.0):
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    up = V(0, -0.05, 0.3 * leg)
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(10, 'out', **feet(b, None, up), hips_at=V(0.05 * leg, 0, 0), hips=V(0, 6, 0), spine=V(-8, -4, b.yaw(8)),
          head=V(-14, 0, 0), **boulder(b, 0.2, -0.2, 0.5), **by_rest(b, b.off, 0.12, -0.1, 0.1))
    k.key(16, 'in', **feet(b), hips_at=V(0, 0, -0.14 * leg), hips=V(3, 0, 0), spine=V(14, 0, b.yaw(-4)), head=V(-6, 0, 0),
          **by_rest(b, hand, 0.0, -0.05, -0.05), **by_rest(b, b.off, 0.0, -0.1, 0.02))
    k.key(24, 'out', **open_hand(b, 0.18, 0.0, 0.75, (0.7, 0.3, -0.6)), hips_at=V(0, 0, -0.03 * leg), spine=V(-6, 0, b.yaw(14)),
          head=V(-12, 0, b.yaw(-10)))
    k.key(31, 'in', **open_hand(b, 0.02, -0.98, -0.1), hips_at=V(0, -0.05 * leg, -0.15 * leg), hips=V(4, 0, 0),
          spine=V(18, 0, b.yaw(-16)), head=V(-14, 0, b.yaw(8)))
    k.key(38, **open_hand(b, 0.04, -0.94, -0.14), spine=V(17, 0, b.yaw(-15)))
    k.key(48, **by_rest(b, hand, 0.0, -0.25, 0.0), **by_rest(b, b.off, -0.1, -0.35, 0.1), hips_at=V(0, 0, -0.17 * leg),
          hips=V(5, 0, 0), spine=V(20, 0, 0), head=V(0, 0, 0))
    k.key(56, hips_at=V(0, 0, -0.18 * leg), spine=V(21, 0, 0))
    raised = into_book(rig, Clip(n, k), TORN, seconds=SECONDS, hold=0.5, ease='out')
    settled = TORN + frames_for(SECONDS)

    def pose(f):
        ch = raised.pose(f)
        if f > settled:
            roar = min(1.0, (f - settled) / 5)
            ch['head'] = V(*ch['head']) + V(-6 * roar, 0, 4 * roar * math.sin(math.tau * (f - settled) / 9))
        return ch

    return raised.with_pose(pose)


def ent(clips, room=ROOM):
    return swaying(swaying(fit(clips, room=room, between=True), 'beard', share=0.6, lag=2, drag=0.5), 'leaves', lag=2, drag=0.5)


def bowed_crown(clips):
    def swept(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose

        def with_leaves(f):
            ch = pose(f)
            share = EASES['out'](min(max((f - TORN) / frames_for(SECONDS), 0.0), 1.0))
            ch['leaves'] = Vector(ch['leaves']) + share * Vector(rig.book['leaves'])
            return ch

        return made_clip.with_pose(with_leaves)

    return {clip: (lambda rig, clip=clip, spec=spec: swept(rig, clip, spec)) for clip, spec in clips.items()}


def past_his_face(spec, swings):
    def swung(rig, clip):
        made_clip = made(rig, clip, spec)
        pose = made_clip.pose

        def ahead(f):
            ch = pose(f)
            for start, end in swings:
                for s in ('l', 'r'):
                    ch[f'hand_{s}_at'] = Vector(ch[f'hand_{s}_at']) + bump(f, start, end) * AHEAD
            return ch

        return made_clip.with_pose(ahead)

    return lambda rig: swung(rig, 'moment')


def tearing_another(rig, room=0.84):
    whole = made(rig, 'cast', ('heave', {'begin': 1.0, 'room': room}))
    hurled = [f for f in range(whole.frames + 1) if Vector(whole.pose(f)['boulder_at']).length > TOUCH]

    def in_hand(f):
        return {**whole.pose(f), 'boulder': V(0, 0, 0), 'boulder_at': V(0, 0, 0)}

    gripped = made(rig, 'cast', ent({'cast': lambda _: whole.with_pose(in_hand)}, room)['cast'])
    middle = rig.joint('boulder_middle')
    before, thrown = (rig.solve(gripped.pose(hurled[0] - k))['hand_r'] for k in (2, 1))
    corners = (rig.points('boulder') - np.array(middle)) @ np.array(thrown.turn.to_matrix()).T
    step, flung = thrown(middle) - before(middle), thrown(middle) + V(0, 0, FLUNG_UP)
    flying = next(at for at in (flung + 0.05 * k * V(step.x, step.y, 0) for k in range(20, -40, -1))
                  if measured(corners + np.array(at), True).max() <= FLUNG_ROOM)

    let_go, takes_up = gripped.pose(hurled[0] - 1), gripped.pose(hurled[-1] + 1)

    def reaching_on(f):
        u = (f - hurled[0] + 1) / (hurled[-1] - hurled[0] + 2)
        eased = u * u * (3 - 2 * u)
        return {'hand_r_at': Vector(let_go['hand_r_at']).lerp(takes_up['hand_r_at'], eased) + 4 * u * (1 - u) * FOLLOW_THROUGH,
                'hand_r_aim': let_go['hand_r_aim'].slerp(takes_up['hand_r_aim'], eased),
                'elbow_r': Vector(let_go['elbow_r']).lerp(takes_up['elbow_r'], eased).lerp(TUCKED, min(1.0, 5 * u * (1 - u)))}

    def pose(f):
        ch = gripped.pose(f)
        if hurled[0] <= f <= hurled[-1]:
            ch.update(reaching_on(f))
        if f == hurled[0]:
            return placed(rig, ch, 'boulder', flying, thrown.turn)
        if hurled[0] < f <= hurled[-1]:
            chest = rig.solve(ch)['spine']
            return placed(rig, ch, 'boulder', chest(HIDDEN), chest.turn @ turn_of(HIDDEN_TILT))
        return ch

    return gripped.with_pose(pose)


LIFTED = TORN + frames_for(SECONDS)
CLIPS = {
    **ent({'idle': hefting_idle}, 0.9),
    'cast': tearing_another,
    **bowed_crown(ent({'victory': past_his_face(walls_down_victory, ((TORN - 2, LIFTED + 2),))}, 0.86)),
    **fit({'moment': past_his_face(('pose', {}), ((-4, 7), (55, 73)))}, room=0.9),
}

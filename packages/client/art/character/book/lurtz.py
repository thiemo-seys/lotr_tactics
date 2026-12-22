import math

import bpy
from clips import ACTIONS, Body, Bow, Keys, aligning, degrees_of, frames_for, grounded, kept, made, posed, turned
from rig import Clip, V, measured

from character.common import feet

BOW, DRAW = 'l', 'r'
GRAVITY, AIR, JERK = 28.0, 6.5, 14.0
STEP = 1 / 30
SETTLED = 4
WIND = {'move': 20.0}
ROOM = 0.915


def rebound(part, bone, follows):
    obj = bpy.data.objects[part]
    chosen = [v.index for v in obj.data.vertices if follows(obj.matrix_world @ v.co)]
    for group in obj.vertex_groups:
        group.remove(chosen)
    group = obj.vertex_groups.get(bone) or obj.vertex_groups.new(name=bone)
    group.add(chosen, 1.0, 'REPLACE')


def swing(motions, bone, rig, out, loop, wind, low, high):
    n = len(motions) - (1 if loop else 0)
    parent, head, _ = rig.bones[bone]
    hinge = [m[parent](rig.joint(head)) for m in motions]
    pitch = [degrees_of(m[parent].turn).x for m in motions]

    def speed(i):
        if loop:
            return hinge[i % n] - hinge[(i - 1) % n]
        return hinge[min(i, n - 1)] - hinge[max(min(i, n - 1) - 1, 0)]

    angle, rate, found = 0.0, 0.0, []
    for i in range(n * SETTLED if loop else n):
        jerk = max(-JERK, min(JERK, (speed(i + 1) - speed(i)).y / STEP ** 2))
        still = out * wind + 0.5 * pitch[i % n]
        rate += STEP * (GRAVITY * (still - angle) - AIR * rate - 1.6 * jerk * 57.3 / 3)
        angle += STEP * rate
        local = out * (angle - pitch[i % n])
        if not low <= local <= high:
            local = max(low, min(high, local))
            angle, rate = out * local + pitch[i % n], 0.3 * rate
        found.append(out * local)
    return found[-n:] + found[-n:-n + 1] if loop else found


def trailing(clips, cloths):
    def trailed(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        n, loop = made_clip.frames, made_clip.loop
        poses = [dict(made_clip.pose(f)) for f in range(n + 1)]
        motions = [rig.solve(ch) for ch in poses]
        for bone, (out, low, high) in cloths.items():
            for f, degrees in enumerate(swing(motions, bone, rig, out, loop, WIND.get(clip, 0.0), low, high)):
                flap = 2.5 * math.sin(math.tau * 2 * f / n) if clip == 'move' else 0.0
                poses[f][bone] = V(degrees + out * flap, 0, 0)
                poses[f] = lifted(rig, poses[f], bone, out)

        def pose(f):
            return dict(poses[f]) if f == int(f) else made_clip.pose(f)

        return made_clip.with_pose(pose)

    return {clip: (lambda rig, clip=clip, spec=spec: trailed(rig, clip, spec)) for clip, spec in clips.items()}


def lifted(rig, ch, bone, out):
    start = ch[bone].x
    for more in range(0, 90, 4):
        ch[bone] = V(start + out * more, 0, 0)
        if rig.lowest(ch, [bone]) > 0.0:
            return ch
    ch[bone] = V(start, 0, 0)
    return ch


def archer(clips, worn='spine'):
    def drawn(rig, clip, spec):
        made_clip = made(rig, clip, spec)
        w = Bow(rig, BOW)
        w.worn = worn
        pose = kept(rig, grounded(rig, made_clip.pose), ROOM, clip in ACTIONS)

        def strung(f):
            given = pose(f)
            for _ in range(8):
                ch = nocked(dict(given))
                motions = rig.solve(ch)
                points = posed(rig, motions, 'arrow')
                radii = measured(points, clip in ACTIONS)
                far, low = int(radii.argmax()), float(points[:, 2].min())
                if radii[far] <= ROOM and low >= 0.0:
                    break
                over = max(0.0, radii[far] - ROOM + 0.002) / radii[far]
                inward = motions['spine'].turn.inverted() @ V(-over * points[far][0], -over * points[far][1],
                                                              max(0.0, 0.004 - low))
                for hand in (f'hand_{BOW}_at', f'hand_{DRAW}_at'):
                    given[hand] = given.get(hand, rig.rest[hand]) + inward
            return ch

        def nocked(ch):
            slack, off, gone = (float(ch.pop(name, 0.0)) for name in ('slack', 'off', 'gone'))
            w.strung(ch, slack, nocked=True)
            on = w.on_string(ch, slack)
            chest = rig.solve(ch)['spine']
            free = {f'hand_{DRAW}_at': chest(ch.get(f'hand_{DRAW}_at', w.wrist)),
                    f'hand_{DRAW}_aim': chest.turn @ ch.get(f'hand_{DRAW}_aim', rig.rest[f'hand_{DRAW}_aim']),
                    f'elbow_{DRAW}': chest.turn @ ch.get(f'elbow_{DRAW}', w.elbow)}
            ch[f'hand_{DRAW}_world'] = 1.0
            ch[f'hand_{DRAW}_at'] = on[f'hand_{DRAW}_at'].lerp(free[f'hand_{DRAW}_at'], off)
            ch[f'hand_{DRAW}_aim'] = on[f'hand_{DRAW}_aim'].slerp(free[f'hand_{DRAW}_aim'], off)
            ch[f'elbow_{DRAW}'] = on[f'elbow_{DRAW}'].lerp(free[f'elbow_{DRAW}'], off)
            if gone >= 1.0:
                motions = rig.solve(ch)
                w.arrow_to(ch, motions, *w.stowed(motions))
            elif off > 0.0:
                w.in_hand(ch)
            return ch

        return made_clip.with_pose(strung)

    return {clip: (lambda rig, clip=clip, spec=spec: drawn(rig, clip, spec)) for clip, spec in clips.items()}


def aloft(b, w, out, height, lean):
    up = turned(V(0, 0, 1), (0, b.yaw(-lean), 0))
    face = b.out(1, 0, 0)
    face = (face - face.dot(up) * up).normalized()
    return b.arm(BOW, b.near(out, -0.05, height), aligning(w.chord, w.aim, up, face), (0.9, 0.3, -0.3))


def on_string(b, slack=0.0):
    return {**b.held(DRAW), 'slack': slack, 'off': 0.0, 'gone': 0.0}


def volley(k, b, w, looses, reach, full, first=0):
    back = b.arm(DRAW, w.wrist - 0.2 * w.aim + V(0, 0, 0.06), b.rest[f'hand_{DRAW}_aim'])
    for i, f in enumerate(looses):
        k.key(f - 1, 'smooth', slack=full, off=0.0, gone=0.0)
        k.key(f, 'linear', slack=1.0, off=1.0, gone=1.0, **back)
        if i == len(looses) - 1:
            continue
        gap = looses[i + 1] - f
        k.key(f + round(0.36 * gap), 'smooth', slack=1.0, off=1.0, gone=1.0, **reach)
        k.key(f + round(0.36 * gap) + 1, 'linear', gone=0.0)
        k.key(f + round(0.68 * gap), 'smooth', slack=1.0, off=0.0, gone=0.0, **b.held(DRAW))


def hardest_draw(b, w, twist=0.0):
    leg = b.leg
    ahead = V(w.aim.x, w.aim.y, 0).normalized()
    return {**on_string(b, -0.34), **w.swung(13, 0.03, -0.02), 'hips_at': -0.1 * leg * ahead + V(0, 0, -0.27 * leg),
            'hips': V(0, -7, 0), 'spine': V(-5, -9, twist), 'head': V(8, 8, -2),
            **feet(b, 0.15 * ahead, -0.12 * ahead)}


def trembling(pose, start, end, most=1.0):
    def shaken(f):
        ch = pose(f)
        if start < f < end:
            shake = most * math.sin(math.tau * f / 5) * math.sin(math.pi * (f - start) / (end - start))
            ch['spine'] = V(*ch['spine']) + V(0.7 * shake, 0.9 * shake, 0)
            ch['slack'] = ch.get('slack', 0.0) + 0.02 * shake
        return ch

    return shaken


def scenting_idle(rig, seconds=3.6):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    aimed = {**on_string(b, 0.0), **w.swung(0), **feet(b, V(0.03, -0.01, 0), V(-0.03, 0.02, 0)),
             'hips_at': V(0, 0, -0.1 * leg), 'hips': V(0, 0, 0), 'spine': V(5, 0, 0), 'head': V(0, 0, 0)}
    low = {**on_string(b, 0.85), **w.swung(-42, 0.02, 0.05)}
    k = Keys()
    k.key(0, **aimed)
    k.key(16, **{**aimed, 'slack': -0.25}, )
    k.key(16, spine=V(0, -4, 5), head=V(4, 2, 0), hips_at=V(-0.05 * leg, 0, -0.14 * leg))
    k.key(32, 'out', **low, spine=V(14, 0, -20), hips=V(3, 0, -6), head=V(-18, 0, -34),
          hips_at=V(-0.08 * leg, 0, -0.17 * leg))
    k.key(38, head=V(-27, 0, -36))
    k.key(43, head=V(-17, 0, -34))
    k.key(48, head=V(-27, 0, -30))
    k.key(60, **low, spine=V(16, 0, 12), hips=V(3, 0, 5), head=V(-16, 0, 6), hips_at=V(0.09 * leg, -0.03 * leg, -0.2 * leg))
    k.key(72, **low, spine=V(18, 0, 14), head=V(-14, 0, 10), hips_at=V(0.09 * leg, -0.03 * leg, -0.2 * leg))
    k.key(79, 'out', **{**on_string(b, -0.3), **w.swung(5, 0.02)}, spine=V(-2, -5, 4), hips=V(0, 0, 0),
          head=V(6, 3, 0), hips_at=V(-0.03 * leg, 0, -0.13 * leg))
    k.key(n, **aimed)
    return Clip(n, trembling(k, 80, 104, 0.8), loop=True)


def three_arrows_victory(rig, seconds=3.0):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    ahead = V(w.aim.x, w.aim.y, 0).normalized()
    looses = (7, 18, 30)
    quiver = b.arm(DRAW, b.near(0.12, 0.28, 0.5, DRAW), w.aim.rotation_difference(V(-0.3, 0.5, -0.8).normalized()),
                   (0.6, 0.3, 0.6))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    volley(k, b, w, looses, quiver, -0.3)
    stride = 0.0
    for i, f in enumerate(looses):
        heavy = 1 + 0.5 * i
        k.key(f - 4, **feet(b, stride * ahead + V(0, 0, 0.1 * leg), 0.5 * stride * ahead))
        stride += 0.045
        k.key(f - 1, 'in', **w.swung(5, 0.01), **feet(b, stride * ahead, 0.4 * stride * ahead), spine=V(4, -4, 3),
              head=V(3, 2, 0), hips_at=0.4 * stride * ahead + V(0, 0, -0.13 * leg))
        k.key(f, 'in', **w.swung(8 + 3 * heavy, 0.05, 0.0, 16 * heavy), spine=V(-3 * heavy, 3, -4 * heavy),
              head=V(-6 * heavy, 0, 4))
        k.key(f + 4, 'out', **w.swung(0, 0.0, 0.03, 12), spine=V(6, 0, 4), head=V(2, 0, 0),
              hips_at=0.4 * stride * ahead + V(0, 0, -0.09 * leg))
    roar = {**w.swung(-46, 0.0, 0.0, -12), 'slack': 1.0, 'off': 1.0, 'gone': 1.0,
            **b.arm(DRAW, b.near(0.62, -0.12, -0.22, DRAW), b.rest[f'hand_{DRAW}_aim'], (0.5, 0.6, -0.4))}
    k.key(35, hips_at=V(0, 0, -0.17 * leg), spine=V(20, 0, 8), head=V(10, 0, 0))
    k.key(41, 'out', **roar, hips_at=0.03 * ahead + V(0, 0, 0.0), spine=V(-15, 0, -14), head=V(-26, 0, -26))
    for i, f in enumerate(range(44, 56, 3)):
        s = 1 if i % 2 else -1
        k.key(f, **roar, spine=V(-15 + 2.5 * s, 1.5 * s, -14), head=V(-26 + 4 * s, 0, -26 + 4 * s),
              hips_at=0.03 * ahead + V(0, 0, (-0.02 + 0.01 * s) * leg))
    k.key(60, 'smooth', slack=1.0, off=1.0, gone=1.0, **quiver, **w.swung(-20), spine=V(6, 0, 0), head=V(0, 0, -6),
          hips_at=V(0, 0, -0.1 * leg))
    k.key(61, 'linear', gone=0.0)
    k.key(66, 'smooth', slack=1.0, off=0.0, gone=0.0, **b.held(DRAW), **w.swung(-6))
    k.key(73, 'out', **hardest_draw(b, w, 5))
    k.key(n, **hardest_draw(b, w, 5))
    return Clip(n, trembling(k, 72, n, 0.7))


def before_the_face(b, w):
    return b.arm(DRAW, b.near(0.3, -0.62, -0.05, DRAW), w.aim.rotation_difference(V(0.5, -0.8, 0.3).normalized()))


def struck(rig, gather, book, seconds=2.4, passing=None):
    b = Body(rig, BOW)
    n = frames_for(seconds)
    k = Keys(lag={'head': 1})
    k.key(0, **b.planted(), **gather)
    k.key(8, 'out', **book)
    k.key(n - 15, **book)
    if passing:
        k.key(n - 8, off=1.0, slack=0.8, **passing)
    k.key(n, **{name: value for name, value in rig.clips['idle'].pose(0).items() if name not in rig.bones or name in b.rest})
    k.key(n, **on_string(b))
    return Clip(n, k)


def full_draw_moment(rig):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    leg = b.leg
    gather = {**on_string(b, 0.7), **w.swung(-34, 0.0, 0.03), 'spine': V(16, 0, -8), 'head': V(6, 0, -6),
              'hips': V(2, 0, 0), 'hips_at': V(0, 0, -0.12 * leg)}
    clip = struck(rig, gather, hardest_draw(b, w, 5))
    return clip.with_pose(trembling(clip.pose, 8, clip.frames - 13, 1.2))


CLOTHS = {'cape': (1, -1.0, 9.0), 'flap_front': (-1, -2.0, 26.0), 'flap_back': (1, -2.0, 30.0)}
CLIPS = trailing(archer({'idle': scenting_idle, 'victory': three_arrows_victory, 'moment': full_draw_moment}), CLOTHS)

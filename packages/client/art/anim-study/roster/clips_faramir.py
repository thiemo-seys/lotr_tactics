import math

from clips import ROOM, Body, Bow, Keys, fit, frames_for, kept, kept_between, turned, wave
from rig import Clip, V, aligning
from study_clips import bob, feet


def at_draw(make, bow='l'):
    def spec(rig):
        clip, draw = make(rig)
        w = Bow(rig, bow)

        def nocked(f):
            ch = clip.pose(f)
            w.strung(ch, draw(f), nocked=True)
            return ch

        pose = kept(rig, nocked, ROOM, False)
        pose = kept_between(rig, clip.with_pose(pose), ROOM)

        def strung(f):
            ch = pose(f)
            ch.update(w.on_string(ch, draw(f)))
            return ch

        return clip.with_pose(strung)

    return spec


def won(fn, **options):
    return fit({'victory': lambda rig: fn(rig, **options)}, bow='l', between=True)['victory']


def upright(b, w, at, lean=0.0, elbow=(0.9, 0.3, -0.3), face_out=1.0):
    up = turned(V(0, 0, 1), (0, b.yaw(-lean), 0))
    face = b.out(face_out, -(1 - face_out), 0).normalized()
    face = (face - face.dot(up) * up).normalized()
    return b.arm(b.hand, at, aligning(w.chord, w.aim, up, face), elbow)


def level(b, w, at, ahead=0.0, elbow=(0.6, 0.4, -0.6)):
    across = b.out(1, 0, 0)
    face = V(0, -math.sin(math.radians(ahead)), math.cos(math.radians(ahead)))
    return b.arm(b.hand, at, aligning(w.chord, w.aim, across, face), elbow)


def arrow_way(w, b, direction, at, elbow=None):
    d = b.out(*direction, w.draw).normalized()
    ch = {f'hand_{w.draw}_at': at, f'hand_{w.draw}_aim': w.aim.rotation_difference(d)}
    if elbow is not None:
        ch[f'elbow_{w.draw}'] = b.out(*elbow, w.draw)
    return ch


def berserker_bow_idle(rig, seconds=1.6, draw=0.45, pulse=0.25, raise_=-2.0, wide=0.045, spine=10.0, head=-4.0,
                       push=0.03, shy=0.05):
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(-shy * leg + 0.015 * leg * wave(f, n, 1), 0.02 * leg, -0.19 * leg + 0.06 * leg * hop)
        ch['hips'] = V(5, 0, 9.0 * wave(f, n, 1))
        ch['spine'] = V(spine - 3.0 * hop, 4.0 * wave(f, n, 1), -9.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(head + 2.0 * hop, 0, 14.0 + 8.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-8 + 6.0 * hop, 0, 0)
        c, s = math.cos(math.tau * 2 * f / n), math.sin(math.tau * 2 * f / n)
        ch.update(w.swung(raise_ + 5 * s - 3 * hop, push + 0.015 * c, 0.0, -3 + 3 * c))
        return ch

    return Clip(n, pose, loop=True), lambda f: draw + pulse * (bob(f, n, 4, 0.1) - 0.5)


def berserker_bow_victory(rig, seconds=2.2, wide_out=0.7, wide_up=0.4, high=0.95, clench=(0.4, -0.15, 0.0),
                          flung=(0.55, 0.05, 0.42), lean=10.0):
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    wide = {**upright(b, w, b.near(wide_out, 0.0, wide_up), -8.0),
            **arrow_way(w, b, (-0.1, 0.05, 1.0), b.near(*flung, draw), (0.6, 0.4, -0.6))}
    low = {**w.swung(-28, 0.0, 0.06), **arrow_way(w, b, (0.2, -0.6, -0.7), b.wrist(draw, 0.12, -0.1, -0.25))}
    clenched = arrow_way(w, b, (0.25, 0.0, 1.0), b.near(*clench, draw), (0.8, 0.3, -0.5))
    lift = V(0, -0.02, 0.1 * leg)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.16 * leg), spine=V(20, 0, 0), head=V(4, 0, 0), cape=V(-6, 0, 0), **low)
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-16, 0, 0), head=V(-28, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-16, 4 * s, 2 * s), head=V(-28, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0))
    k.key(41, hips_at=V(0, 0, -0.08 * leg), spine=V(8, 0, b.yaw(-6)), head=V(-2, 0, 0), cape=V(2, 0, 0),
          **upright(b, w, b.near(0.4, -0.1, 0.25), lean), **clenched)
    k.key(45, 'out', hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, b.yaw(4)), head=V(-18, 0, 0), cape=V(10, 0, 0),
          **feet(b, None, lift), **upright(b, w, b.near(0.45, -0.05, high), lean))
    k.key(49, 'in', hips_at=V(0, 0, -0.07 * leg), spine=V(6, 0, b.yaw(-4)), head=V(-4, 0, 0), cape=V(2, 0, 0),
          **feet(b), **upright(b, w, b.near(0.42, -0.1, 0.35), lean))
    k.key(53, 'out', hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, b.yaw(4)), head=V(-18, 0, 0), cape=V(10, 0, 0),
          **feet(b, lift, None), **upright(b, w, b.near(0.45, -0.05, high), lean))
    k.key(57, 'in', hips_at=V(0, 0, -0.06 * leg), **feet(b))
    k.key(61, 'out', hips_at=V(0, 0, 0), spine=V(-12, 0, 0), head=V(-24, 0, 0), cape=V(12, 0, 0),
          **upright(b, w, b.near(0.45, -0.05, high + 0.02), lean))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-20, 0, 0), cape=V(6, 0, 0),
          **upright(b, w, b.near(0.45, -0.05, high), lean))
    return Clip(n, k)


def ambush_idle(rig, seconds=3.2):
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    yaws = Keys()
    marks = [(0.0, 0), (-22.0, 16), (12.0, 36), (26.0, 56), (0.0, 76), (0.0, n)]
    for yaw, f in marks:
        yaws.key(f, 'out3', yaw=yaw)

    def yaw_at(f, lead=0):
        return yaws.value('yaw', (f + lead) % n)

    def pose(f):
        shift = wave(f, n, 2)
        breath = wave(f, n, 4)
        yaw = yaw_at(f)
        ch = feet(b, V(0.06, -0.05, 0), V(-0.05, 0.06, 0))
        ch['hips_at'] = V(0.035 * leg * shift, 0.01, -0.17 * leg + 0.01 * leg * breath)
        ch['hips'] = V(6, -3.0 * shift, 0.4 * yaw)
        ch['spine'] = V(10 - 1.5 * breath, 2.5 * shift, 0.6 * yaw)
        ch['head'] = V(-8, 0, 0.5 * (yaw_at(f, 4) - yaw))
        ch['cape'] = V(-4 + 2 * breath, 0, 0)
        ch.update(w.swung(2 + 1.5 * breath, 0.02))
        return ch

    return Clip(n, pose, loop=True), lambda f: 0.0


def signal_victory(rig, seconds=2.4):
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    k = Keys(lag={'head': 2, 'cape': 2})
    k.key(0, **b.still())
    k.key(6, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(2, 0, 0),
          **w.swung(-20, 0.0, 0.04), **arrow_way(w, b, (0.1, -0.5, -0.8), b.wrist(draw, 0.12, -0.18, -0.3)))
    signal = arrow_way(w, b, (0.1, 0.1, 1.0), b.near(0.25, 0.05, 0.95, draw), (0.8, 0.2, -0.4))
    side = w.swung(-32, 0.0, 0.05)
    k.key(14, 'out', hips_at=V(0, 0, 0.0), hips=V(0, 0, b.yaw(-16)), spine=V(-6, b.side * 4, b.yaw(-22)),
          head=V(-10, 0, b.yaw(-40)), cape=V(10, 0, 0), **signal, **side, **feet(b, None, V(0, 0.02, 0)))
    k.key(20, spine=V(-8, b.side * 4, b.yaw(-24)), head=V(-14, 0, b.yaw(-44)),
          **arrow_way(w, b, (0.1, 0.0, 1.0), b.near(0.25, 0.05, 0.85, draw), (0.8, 0.2, -0.4)))
    k.key(26, 'out', spine=V(-8, b.side * 4, b.yaw(-24)), head=V(-14, 0, b.yaw(-44)), **signal)
    k.key(32, spine=V(-8, b.side * 4, b.yaw(-24)), head=V(-14, 0, b.yaw(-44)),
          **arrow_way(w, b, (0.1, 0.0, 1.0), b.near(0.25, 0.05, 0.85, draw), (0.8, 0.2, -0.4)))
    k.key(40, hips_at=V(0, 0, -0.08 * leg), hips=V(0, 0, 0), spine=V(8, 0, 0), head=V(0, 0, 0), cape=V(0, 0, 0),
          **feet(b), **w.swung(-10, 0.0, 0.02), **arrow_way(w, b, (0.1, -0.4, -0.9), b.wrist(draw, 0.12, -0.12, -0.3)))
    k.key(48, 'out', hips_at=V(0, 0, 0.012 * leg), spine=V(-12, 0, 0), head=V(-18, 0, 0), cape=V(12, 0, 0),
          **upright(b, w, b.near(0.55, -0.02, 0.85), 6.0),
          **arrow_way(w, b, (0.35, 0.0, 1.0), b.near(0.45, 0.0, 0.85, draw), (0.8, 0.3, -0.4)))
    k.key(56, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-14, 0, 0), cape=V(4, 0, 0),
          **upright(b, w, b.near(0.53, -0.02, 0.8), 6.0),
          **arrow_way(w, b, (0.35, 0.0, 1.0), b.near(0.42, 0.0, 0.8, draw), (0.8, 0.3, -0.4)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-10, 0, 0), head=V(-14, 0, 0), cape=V(2, 0, 0))
    return Clip(n, k)


OPTIONS = {
    'a': {'idle': at_draw(lambda rig: berserker_bow_idle(rig, draw=0.2, pulse=0.2, raise_=-6.0)),
          'victory': won(berserker_bow_victory)},
    'b': {'idle': at_draw(ambush_idle), 'victory': won(signal_victory)},
}

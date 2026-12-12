import math

from clips import ROOM, Body, Bow, Keys, fit, frames_for, kept, turned, wave
from rig import Clip, V, aligning
from study_clips import bob, feet

BOW = 'l'


def held_up(b, w, out, height, lean, ahead=0.0):
    up = turned(V(0, 0, 1), (0, b.yaw(-lean), 0))
    face = b.out(1, 0, 0)
    face = (face - face.dot(up) * up).normalized()
    return b.arm(BOW, b.near(out, -ahead, height), aligning(w.chord, w.aim, up, face), (0.9, 0.3, -0.3))


def pointing(w, b, x, y, z):
    return w.aim.rotation_difference(b.out(x, y, z, w.draw).normalized())


def berserker_idle(rig, seconds=1.6):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.045

    def pose(f):
        hop = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.14 * leg + 0.045 * leg * hop)
        ch['hips'] = V(4, 0, 6.0 * wave(f, n, 1))
        ch['spine'] = V(10 - 3.0 * hop, 2.0 * wave(f, n, 1), -9.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-10 + 2.0 * hop, 0, 10.0 * wave(f, n, 2, 0.2))
        ch['cape'] = V(-6 + 4.0 * hop, 0, 0)
        ch.update(w.swung(4.0 * wave(f, n, 2, 0.25) - 3.0 * hop, 0.03 * hop))
        return ch

    return Clip(n, pose, loop=True)


def berserker_victory(rig, seconds=2.2):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    d = w.draw
    flung = b.arm(d, b.near(0.55, 0.0, 0.5, d), pointing(w, b, 0.15, 0.1, 1.0), (0.5, 0.4, -0.7))
    wide = {**held_up(b, w, 0.6, 0.45, -6), **flung}
    fist = b.arm(d, b.wrist(d, 0.25, -0.1, -0.3), pointing(w, b, 0.2, -0.25, 1.0), (0.7, 0.4, -0.6))
    cocked = held_up(b, w, 0.6, 0.8, -4, ahead=-0.05)
    thrust = held_up(b, w, 0.3, 0.5, 18, ahead=0.45)
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.14 * leg), spine=V(12, 0, 0), head=V(2, 0, 0), cape=V(-6, 0, 0),
          **w.swung(-25, 0.0, 0.03),
          **b.arm(d, b.wrist(d, 0.15, -0.05, -0.25), w.aim.rotation_difference(V(0.75, -0.43, -0.5).normalized()),
                  (0.7, 0.4, -0.6)))
    k.key(11, **b.arm(d, b.near(0.35, -0.3, 0.0, d), pointing(w, b, 0.2, -0.6, 0.75), (0.5, 0.4, -0.7)))
    k.key(14, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-14, 0, 0), head=V(-26, 0, 0), cape=V(18, 0, 0), **wide)
    for i, f in enumerate(range(17, 36, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-26, -3 * s, 6 * s),
              cape=V(16 + 3 * s, 0, 0), **flung)
    k.key(41, hips_at=V(0, 0, -0.07 * leg), spine=V(2, 0, b.yaw(6)), head=V(-4, 0, 0), cape=V(4, 0, 0),
          **cocked, **fist)
    k.key(45, 'in', hips_at=V(0, 0, -0.04 * leg), spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), **thrust)
    k.key(50, 'out', spine=V(2, 0, b.yaw(6)), head=V(-4, 0, 0), **cocked)
    k.key(54, 'in', spine=V(10, 0, b.yaw(-4)), head=V(-12, 0, 0), **thrust)
    k.key(60, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-10, 0, 0), head=V(-22, 0, 0), cape=V(12, 0, 0),
          **held_up(b, w, 0.7, 0.72, 12))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-8, 0, 0), head=V(-18, 0, 0), cape=V(6, 0, 0),
          **held_up(b, w, 0.7, 0.7, 10))
    return Clip(n, k)


def stalk_idle(rig, seconds=3.2):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg

    def pose(f):
        roll = wave(f, n, 1)
        heave = bob(f, n, 2, 0.1) ** 2
        track = math.sin(math.tau * f / n + 0.6 * math.sin(math.tau * f / n))
        ch = feet(b, V(0.03, 0, 0.04 * max(0.0, -roll) ** 3), V(-0.03, 0, 0.04 * max(0.0, roll) ** 3))
        ch['hips_at'] = V(0.07 * leg * roll, 0, -0.1 * leg + 0.025 * leg * roll * roll)
        ch['hips'] = V(3, -6.0 * roll, 5.0 * wave(f, n, 1, 0.15))
        ch['spine'] = V(9 - 7.0 * heave, 6.0 * roll, 12.0 * track)
        ch['head'] = V(-6 + 5.0 * heave, -5.0 * roll, -4.0 * track)
        ch['cape'] = V(-3 + 6.0 * heave, -4.0 * roll, 0)
        ch.update(w.swung(-4.0 + 5.0 * heave, 0.02 * heave))
        return ch

    return Clip(n, pose, loop=True)


def finish_victory(rig, seconds=2.6):
    b = Body(rig, BOW)
    w = Bow(rig, BOW)
    n = frames_for(seconds)
    leg = b.leg
    planted = V(-0.02, -0.12, 0)
    k = Keys(lag={'cape': 2})
    k.key(0, **b.still())
    step = V(-0.02, -0.04, 0.14 * leg)
    k.key(6, 'out', hips_at=V(0, 0.02 * leg, 0.01 * leg), spine=V(-12, 0, b.yaw(6)), head=V(-22, 0, 0),
          cape=V(12, 0, 0), **w.swung(28, 0.0, 0.0), **feet(b, None, step))
    k.key(10, 'in', hips_at=V(0, -0.06 * leg, -0.13 * leg), spine=V(16, 0, b.yaw(-4)), head=V(-4, 0, 0),
          cape=V(-6, 0, 0), **w.swung(-14, 0.03, 0.02), **feet(b, None, planted))
    k.key(13, 'out', hips_at=V(0, -0.05 * leg, -0.11 * leg), spine=V(20, 0, b.yaw(-6)), head=V(-14, 0, 0),
          cape=V(10, 0, 0), **w.swung(-18, 0.03, 0.02))
    for i, f in enumerate(range(16, 35, 3)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 7
        k.key(f, spine=V(19 + 3 * s * fade, 2 * s * fade, b.yaw(-6)), head=V(-14 + 2 * s * fade, 0, 2 * s * fade),
              cape=V(10 + 3 * s * fade, 0, 0), **w.swung(-18 + 3 * s * fade, 0.03, 0.02))
    k.key(42, 'smooth', hips_at=V(0, -0.04 * leg, -0.07 * leg), spine=V(14, 0, b.yaw(-6)), head=V(-2, 0, 0),
          cape=V(2, 0, 0), **w.swung(-8, 0.0, 0.0))
    k.key(58, 'out', hips_at=V(0, -0.045 * leg, -0.09 * leg), spine=V(18, 0, b.yaw(-8)), head=V(0, 0, 0),
          cape=V(-2, 0, 0), **w.swung(-8, 0.0, 0.0))
    k.key(n, hips_at=V(0, -0.045 * leg, -0.09 * leg), spine=V(18, 0, b.yaw(-8)), head=V(0, 0, 0), cape=V(0, 0, 0),
          **w.swung(-8, 0.005, 0.0))
    pose = kept(rig, k, ROOM)
    s_keys = Keys().key(0, s=0.0).key(44, s=0.0).key(58, 'smooth', s=-0.12).key(n, s=-0.14)

    def eased(f):
        ch = pose(f)
        s = s_keys.value('s', f)
        w.strung(ch, s, nocked=True)
        ch.update(w.on_string(ch, s))
        return ch

    return Clip(n, eased)


def fitted(idle, victory):
    clips = fit({'idle': idle, 'victory': victory}, bow=BOW)
    return {'idle': clips['idle'], 'victory': clips['victory']}


OPTIONS = {
    'a': fitted(berserker_idle, berserker_victory),
    'b': {'idle': fitted(stalk_idle, None)['idle'], 'victory': finish_victory},
}

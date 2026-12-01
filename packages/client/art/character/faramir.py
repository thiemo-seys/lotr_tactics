"""Faramir's idle and victory, "Ranger" (../README.md, Idle and victory).

- idle: Crouched in ambush at full draw, the aim snapping from foe to foe and held on each, the head
  turning a beat ahead of the bow.
- victory: Rises and looks back over his shoulder, thrusting the arrow up to signal his men, then
  turns to the field with the bow and the arrow raised high and wide.

Its helpers are shared: haldir, legolas import them from here.

Chosen as option B of the roster study (../anim-study/roster/).
"""

import math

from clips import Body, Bow, Keys, ROOM, fit, frames_for, kept, kept_between, turned, wave
from rig import Clip, V, aligning
from character.common import feet


def at_draw(make, bow='l'):
    """An idle spec for an archer, `make(rig) -> (Clip, draw)`, where draw(f) is how far the string is
    let down on frame f (0 the draw the model stands at, 1 let down, below 0 drawn further): kept in
    its room on and between frames, as fit(between=True) keeps it, then the string set at that draw,
    the arrow nocked on it and the drawing hand on the string."""

    def spec(rig):
        clip, draw = make(rig)
        w = Bow(rig, bow)

        def nocked(f):  # the string and arrow first, so the bow hand is kept in with them where they are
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
    """A victory spec for an archer: `fn(rig, **options)` fitted as the units fit theirs, the string
    let down over the first frames and the arrow kept in the drawing hand (clips.strung())."""
    return fit({'victory': lambda rig: fn(rig, **options)}, bow='l', between=True)['victory']


def upright(b, w, at, lean=0.0, elbow=(0.9, 0.3, -0.3), face_out=1.0):
    """The bow hand at `at`, the bow standing upright on its string's line, its face out to its side
    (towards the front with face_out 0), its top tipped `lean` degrees in over the head (aloft's)."""
    up = turned(V(0, 0, 1), (0, b.yaw(-lean), 0))
    face = b.out(face_out, -(1 - face_out), 0).normalized()
    face = (face - face.dot(up) * up).normalized()
    return b.arm(b.hand, at, aligning(w.chord, w.aim, up, face), elbow)


def level(b, w, at, ahead=0.0, elbow=(0.6, 0.4, -0.6)):
    """The bow hand at `at`, the bow held level across the body, its string's line along the
    shoulders, its face (where it shoots) turned `ahead` of up towards the front: held overhead or out
    before him like a staff."""
    across = b.out(1, 0, 0)
    face = V(0, -math.sin(math.radians(ahead)), math.cos(math.radians(ahead)))
    return b.arm(b.hand, at, aligning(w.chord, w.aim, across, face), elbow)


def arrow_way(w, b, direction, at, elbow=None):
    """The drawing hand at `at`, turned so the arrow in its fingers points along `direction` (x out on
    the drawing hand's side), on the chest."""
    d = b.out(*direction, w.draw).normalized()
    ch = {f'hand_{w.draw}_at': at, f'hand_{w.draw}_aim': w.aim.rotation_difference(d)}
    if elbow is not None:
        ch[f'elbow_{w.draw}'] = b.out(*elbow, w.draw)
    return ch


def ambush_idle(rig, seconds=3.2):
    """Crouched in ambush at full draw, the weight shifting low from foot to foot, the aim snapping from
    one foe to the next, three across and back, held still on each with a breath; the head turns a
    beat before the bow."""
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    # The foes he turns to (degrees of yaw towards his left, the bow's side), and the frame each is
    # reached on; he holds on each till the next.
    # The loop ends where it starts, so the yaw at n is that at 0.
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
    """The string let down as he rises; he turns back over his shoulder and thrusts the arrow up high,
    a signal to his men, the bow swung down by his side; then turns to the field and raises the bow
    and the arrow both, arms up and wide, chest out, and holds."""
    w = Bow(rig, 'l')
    b = Body(rig, 'l')
    n = frames_for(seconds)
    leg = b.leg
    draw = w.draw
    k = Keys(lag={'head': 2, 'cape': 2})
    k.key(0, **b.still())
    k.key(6, hips_at=V(0, 0, -0.1 * leg), spine=V(10, 0, 0), head=V(2, 0, 0),
          **w.swung(-20, 0.0, 0.04), **arrow_way(w, b, (0.1, -0.5, -0.8), b.wrist(draw, 0.12, -0.18, -0.3)))
    # The signal: turned to his right and back, the arrow thrust up high on that side.
    signal = arrow_way(w, b, (0.1, 0.1, 1.0), b.near(0.25, 0.05, 0.95, draw), (0.8, 0.2, -0.4))
    side = w.swung(-32, 0.0, 0.05)
    k.key(14, 'out', hips_at=V(0, 0, 0.0), hips=V(0, 0, b.yaw(-16)), spine=V(-6, b.side * 4, b.yaw(-22)),
          head=V(-10, 0, b.yaw(-40)), cape=V(10, 0, 0), **signal, **side, **feet(b, None, V(0, 0.02, 0)))
    k.key(20, spine=V(-8, b.side * 4, b.yaw(-24)), head=V(-14, 0, b.yaw(-44)),
          **arrow_way(w, b, (0.1, 0.0, 1.0), b.near(0.25, 0.05, 0.85, draw), (0.8, 0.2, -0.4)))
    k.key(26, 'out', spine=V(-8, b.side * 4, b.yaw(-24)), head=V(-14, 0, b.yaw(-44)), **signal)
    k.key(32, spine=V(-8, b.side * 4, b.yaw(-24)), head=V(-14, 0, b.yaw(-44)),
          **arrow_way(w, b, (0.1, 0.0, 1.0), b.near(0.25, 0.05, 0.85, draw), (0.8, 0.2, -0.4)))
    # Turned to the field: a gather, then both raised high and wide.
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


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = {'idle': at_draw(ambush_idle), 'victory': won(signal_victory)}

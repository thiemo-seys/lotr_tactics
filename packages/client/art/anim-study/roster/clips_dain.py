"""Dáin's options in the roster study (README.md here). A is Gimli's Berserker carried over to the
lord of the Iron Hills with his war hammer in both hands: the crouch and the bounce with the hammer
cocked over his left shoulder, the roar with the hammer up in one fist and the other flung wide, and
the haft beaten twice on the iron plate of his forearm for the signature; B is Ironfoot, brash and
blunt: pawing the ground with his iron-shod feet and cracking his neck, then a headbutt, a shake of
the head, and the hammer slung on his shoulder as he laughs.

His clips are fitted as his script fits them (units/dain.py): kept in his hex between frames too, the
left hand kept on the haft in his idle (both_hands()), and his beard hanging from his chin
(hanging()). The victories let go of the haft and take hold of it again themselves (`on_haft()`).
Like his blows, the hammer stays before his beard: the hands beside it and past it, the haft
across in front of it (art/README.md, Blows before a long beard).

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw)
degrees: pitch tips the top forward, tilt to its left, yaw turns the front to its left.
"""

from clips import Body, Haft, Keys, arc, both_hands, fit, frames_for, hanging, mix, wave
from clips_frodo import looped
from rig import Clip, V
from study_clips import bob, feet, shield_at


def grip(b, h, mid, aim, elbow=(0.7, 0.3, -0.5), apart=0.24):
    """The hammer held in both hands as haft_blow() holds it: the middle of the hands at `mid`, from
    the middle of the shoulders in units of the shorter arm's reach, the haft pointing along `aim` up
    to the head, both with x outwards on the hammer hand's side, the head's faces turned with it
    from how they are built; in the model's frame. both_hands() or on_haft() puts the left hand on
    the haft."""
    rig = b.rig
    middle = (rig.joint('shoulder_l') + rig.joint('shoulder_r')) / 2
    reach = min(rig.reach('arm_l'), rig.reach('arm_r'))
    aim = b.out(*aim).normalized()
    face = h.axis.rotation_difference(aim) @ h.face
    face = (face - face.dot(aim) * aim).normalized()
    wrist, turn = h.held_at(middle + reach * b.out(*mid) - apart / 2 * aim, aim, face)
    return b.arm(b.hand, wrist, turn, elbow, world=1.0)


def hammer_up(b, height=0.95, out=0.45, lean=20.0, theta=0.0, ahead=0.05):
    """The hammer held up in its fist, as raise holds it with `out` and `lean`: the haft up beside
    the head, tipped `lean` degrees out to its own side so the butt clears his crest, `theta` from
    upright towards the front (arc()), the fist `ahead` of the shoulder."""
    aim, _ = arc(theta, 0.0, b.yaw(lean))
    return b.arm(b.hand, b.near(out, -ahead, height), b.rig.aim(b.hand, aim, b.out(1, 0, 0)), (0.9, 0.2, -0.3),
                 world=0.0)


def on_haft(rig, k, held):
    """A keyed one-shot clip's pose function with the left hand on the haft as much as `held(f)`
    says, 0 to 1: at 1 where both_hands() would put it, at 0 as keyed, and between, on the way. Both
    hands are keyed in the model's frame, as the haft's hand is, so the two blend."""
    h = Haft(rig, 'r')

    def pose(f):
        ch = k(f)
        ch['hand_l_world'] = ch['hand_r_world'] = 1.0  # every hand keyed in the model's frame
        w = held(f)
        if w <= 0:
            return ch
        on, _ = h.on(ch)
        if w >= 1:
            ch.update(on)
            return ch
        for name, value in on.items():
            ch[name] = mix(name, ch[name], value, w) if name in ch else value
        return ch

    return pose


def ramp(f, *spans):
    """1 where the left hand holds the haft: `spans` are (let go from, let go by, take hold from,
    take hold by) frames, easing between."""
    w = 1.0
    for a, b_, c, d in spans:
        if a <= f < b_:
            w = min(w, 1 - (f - a) / (b_ - a))
        elif b_ <= f < c:
            w = 0.0
        elif c <= f < d:
            w = min(w, (f - c) / (d - c))
    return w


# A: Berserker ------------------------------------------------------------------------------------


def dain_berserk_idle(rig, hand='r', seconds=1.6):
    """A low, wide crouch, bouncing on his iron-shod toes four times a loop, leaning in, the hammer
    cocked in both hands with its head high over his left shoulder, circling, the head darting from
    foe to foe."""
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    wide = 0.04

    def pose(f):
        up = bob(f, n, 4)
        ch = feet(b, V(wide, 0.02, 0), V(-wide, -0.02, 0))
        ch['hips_at'] = V(0.02 * leg * wave(f, n, 1), 0, -0.16 * leg + 0.05 * leg * up)
        ch['hips'] = V(4, 0, 6.0 * wave(f, n, 1))
        ch['spine'] = V(3 - 3.0 * up, 3.0 * wave(f, n, 1), -5.0 * wave(f, n, 1, 0.1))
        ch['head'] = V(-4 + 2.0 * up, 0, 12.0 * wave(f, n, 2, 0.2))
        s, c = wave(f, n, 2), wave(f, n, 2, 0.25)
        bounce = (-0.16 + 0.05 * up) * leg / min(rig.reach('arm_l'), rig.reach('arm_r'))
        ch.update(grip(b, h, (-0.05 + 0.04 * c, -0.86, 0.28 + bounce + 0.04 * s), (-0.78 - 0.05 * s, 0.22, 0.6)))
        return ch

    return Clip(n, pose, loop=True)


def dain_berserk_victory(rig, hand='r', seconds=2.5):
    """A crouch over the hammer, then a roar: the hammer swung up in his fist and the other fist
    flung wide, head thrown back and the body shaking with it; then the haft beaten twice on the
    iron plate of his other forearm, held up before him; then the hammer thrust up high, the other
    fist up beside it."""
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    lifted = hammer_up(b, 0.9, out=0.45, lean=18, theta=-10)
    beat = b.arm(hand, b.near(0.35, -0.75, -0.2), b.rig.aim(hand, b.out(-1.0, -0.05, 0.12).normalized(), V(0, -1, 0)),
                 (0.8, 0.3, -0.5))
    bracer = shield_at(b, -0.04, -0.9, -0.14, elbow=(0.9, 0.0, -0.4))
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    # Crouched over it, held across him in both hands as he stands, a little lower.
    k.key(8, **b.arm(hand, b.rest[f'hand_{hand}_at'] + V(0, -0.04, -0.06), b.rest[f'hand_{hand}_aim']),
          hips_at=V(0, 0, -0.16 * leg), spine=V(3, 0, 0), head=V(-6, 0, 0))
    k.key(8, **shield_at(b, 0.1, -0.6, -0.35))
    # The roar: heaved up in his fist and swung over to his right, the other fist flung wide.
    k.key(12, **hammer_up(b, 0.5, out=0.3, lean=-40, theta=-5, ahead=0.3), hips_at=V(0, 0, -0.06 * leg), spine=V(0, 0, 0))
    k.key(15, 'out', hips_at=V(0, 0, -0.02 * leg), spine=V(-14, 0, 0), head=V(-24, 0, 0),
          **hammer_up(b, 0.92, out=0.5, lean=22), **shield_at(b, 0.75, 0.0, 0.42, elbow=(0.6, 0.4, -0.7)))
    for i, f in enumerate(range(18, 37, 3)):
        s = 1 if i % 2 else -1
        k.key(f, hips_at=V(0, 0, (-0.03 + 0.012 * s) * leg), spine=V(-14, 4 * s, 2 * s), head=V(-24, -3 * s, 5 * s))
    # The haft beaten twice on the plate of his forearm, held up before him.
    for f in (41, 50):
        k.key(f, **lifted, **bracer, hips_at=V(0, 0, -0.03 * leg), spine=V(-4, 0, b.yaw(8)), head=V(-6, 0, b.yaw(-4)))
        k.key(f + 4, 'in', **beat, hips_at=V(0, 0, -0.1 * leg), spine=V(6, 0, b.yaw(-6)), head=V(-2, 0, b.yaw(-6)))
    # Thrust up high in his fist, the other fist up beside it, roaring again.
    k.key(63, 'out', hips_at=V(0, 0, 0.0), hips=V(0, 0, 0), spine=V(-10, 0, 0), head=V(-20, 0, 0),
          **hammer_up(b, 0.95), **shield_at(b, 0.45, -0.1, 0.5, elbow=(0.7, 0.3, -0.6)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-8, 0, 0), head=V(-17, 0, 0), **hammer_up(b, 0.93),
          **shield_at(b, 0.42, -0.1, 0.46, elbow=(0.7, 0.3, -0.6)))
    return Clip(n, on_haft(rig, k, lambda f: ramp(f, (8, 11, 999, 1000))))


# B: In character ---------------------------------------------------------------------------------


def ironfoot_idle(rig, hand='r', seconds=3.0):
    """Ironfoot pawing the ground like a boar: a stamp of the right iron-shod foot and of the left,
    head down; the hammer hefted twice in his hands; then his neck cracked to one side and the
    other, with a roll of the shoulders."""
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    held = grip(b, h, (-0.03, -0.86, 0.24), (-0.78, 0.22, 0.6))
    rest = dict(hips_at=V(0, 0, -0.08 * leg), hips=V(2, 0, 0), spine=V(6, 0, 0), head=V(-2, 0, 0), **feet(b))
    k = Keys()
    k.key(0, **held, **rest)
    lift = V(0, 0.02, 0.32 * leg)
    for f, s in ((8, 'r'), (22, 'l')):
        other = 1 if s == 'r' else -1  # the weight onto the other foot (+X is his left)
        k.key(f, 'out', **feet(b, lift if s == 'l' else None, lift if s == 'r' else None),
              hips_at=V(other * 0.05 * leg, 0, -0.05 * leg), spine=V(5, other * -4, 0), head=V(-2, 0, 0))
        k.key(f + 4, 'in', **feet(b), hips_at=V(0, 0, -0.15 * leg), spine=V(7, 0, 0), head=V(0, 0, 0))
        k.key(f + 9, hips_at=V(0, 0, -0.1 * leg), spine=V(8, 0, 0), head=V(2, 0, 0))
    # The hammer hefted twice.
    for f in (38, 46):
        k.key(f, 'out', **grip(b, h, (-0.03, -0.86, 0.38), (-0.76, 0.22, 0.62)), hips_at=V(0, 0, -0.05 * leg))
        k.key(f + 4, 'in', **held, hips_at=V(0, 0, -0.11 * leg))
    # The neck cracked to one side, then the other, the shoulders rolling.
    k.key(58, 'out', head=V(-4, 12, 0), spine=V(4, -5, 0), hips_at=V(0, 0, -0.07 * leg))
    k.key(61, 'in', head=V(-4, 17, 0))
    k.key(68, 'out', head=V(-4, -22, 0), spine=V(4, 5, 0))
    k.key(71, 'in', head=V(-4, -28, 0))
    k.key(80, **rest, **held)
    k.key(n, **held, **rest)

    def pose(f):
        return looped(k, f, n, {'head': 1})

    return Clip(n, pose, loop=True)


def headbutt_victory(rig, hand='r', seconds=2.7):
    """The head drawn back, then a headbutt, the body thrown in behind it and the arms pulled back;
    a shake of the head; then the hammer swung up onto his shoulder, his fist on his hip, and a
    laugh with his head thrown back, shaking with it."""
    b = Body(rig, hand)
    h = Haft(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hip = b.arm(b.off, b.wrist(b.off, 0.12, 0.15, 0.18), elbow=(1.0, 0.3, 0))
    low = hammer_up(b, 0.0, out=0.55, lean=10, theta=25)
    shouldered = b.arm(hand, b.near(0.0, -0.55, -0.25), b.aim((0.0, 0.68, 0.73), (1.0, 0.0, 0.0)), (0.8, 0.2, -0.55),
                       world=0.0)
    k = Keys(lag={'head': 1})
    k.key(0, **b.still())
    # Drawn back, the hammer let down to his side, the left hand let go out to his left, then back.
    k.key(5, **shield_at(b, 0.65, -0.35, -0.35))
    k.key(9, hips_at=V(0, 0.04 * leg, -0.05 * leg), hips=V(-4, 0, 0), spine=V(-12, 0, 0), head=V(-20, 0, 0),
          **low, **shield_at(b, 0.45, 0.2, -0.75))
    # The headbutt.
    k.key(13, 'in', hips_at=V(0, -0.08 * leg, -0.12 * leg), hips=V(6, 0, 0), spine=V(22, 0, 0), head=V(22, 0, 0),
          **shield_at(b, 0.5, 0.3, -0.7))
    k.key(16, 'out', hips_at=V(0, -0.06 * leg, -0.1 * leg), spine=V(18, 0, 0), head=V(14, 0, 0))
    # A shake of the head.
    k.key(22, spine=V(6, 0, 0), head=V(-4, 0, 0), hips_at=V(0, -0.03 * leg, -0.06 * leg))
    for i, f in enumerate(range(24, 34, 2)):
        s = 1 if i % 2 else -1
        k.key(f, head=V(-4, 3 * s, 16 * s))
    k.key(36, head=V(-6, 0, 0))
    # The hammer swung up onto his shoulder, the fist on his hip.
    k.key(44, 'out', **shouldered, **hip, hips_at=V(0, 0, -0.03 * leg), hips=V(0, 0, b.yaw(4)), spine=V(-6, 0, b.yaw(6)),
          head=V(-10, 0, b.yaw(-6)))
    # The laugh: head thrown back, shoulders shaking, settling.
    shake = list(range(48, 72, 3))
    for i, f in enumerate(shake):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.6 * i / len(shake)
        k.key(f, hips_at=V(0, 0, (-0.03 + (0.016 if s > 0 else -0.004) * fade) * leg), spine=V(-12 + 3 * s * fade, 0, b.yaw(6)),
              head=V(-22 + 5 * s * fade, 2 * s * fade, b.yaw(-4)))
    k.key(n, 'smooth', hips_at=V(0, 0, -0.03 * leg), spine=V(-9, 0, b.yaw(6)), head=V(-14, 0, b.yaw(-4)))
    return Clip(n, on_haft(rig, k, lambda f: ramp(f, (0, 6, 999, 1000))))


OPTIONS = {
    'a': hanging(both_hands(fit({'idle': dain_berserk_idle, 'victory': dain_berserk_victory}, between=True))),
    'b': hanging(both_hands(fit({'idle': ironfoot_idle, 'victory': headbutt_victory}, between=True))),
}

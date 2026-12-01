"""Bilbo's options in the roster study (README.md here). A is Gimli's Berserker carried over to a
hobbit with a short knife and his riddling hand, crouched lower and bouncing higher for his size,
the riddling hand up for a guard, and two quick stabs for the signature; B is the riddler: bobbing
on his heels, he taps his temple, wags a finger at the foe and pats his pocket, then dances a jig,
bows to the crowd as at his party, and straightens with his finger raised.

The Hobbits' helpers are Frodo's (clips_frodo.py). Coordinates are the rig's: z up, the model faces
-Y, its left is +X. Turns are (pitch, tilt, yaw) degrees: pitch tips the top forward, tilt to its
left, yaw turns the front to its left.
"""

from clips import Body, Keys, arc, fit, frames_for, wave
from clips_frodo import berserk_idle, blade, looped, roar
from rig import Clip, V, turn_of
from study_clips import axe_up, bob, feet, shield_at

# A: Berserker ------------------------------------------------------------------------------------


def finger_guard(b, f, n):
    """The riddling hand up before him, finger raised, rising and falling with the bounce."""
    up = bob(f, n, 4)
    return shield_at(b, -0.2, -0.75, -0.15 + 0.05 * up, elbow=(0.9, 0.1, -0.4))


def bilbo_berserk_idle(rig):
    return berserk_idle(rig, guard=finger_guard)


def bilbo_berserk_victory(rig, hand='r', seconds=2.3):
    """A crouch, then the roar: arms flung wide, the knife high, head back, shaking with it; then two
    quick stabs straight ahead, the body thrown behind each, and the knife thrust up high as he
    roars again, the free hand up with its finger raised."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(8, hips_at=V(0, 0, -0.2 * leg), spine=V(22, 0, 0), head=V(-2, 0, 0), cape=V(-6, 0, 0),
          **b.arm(hand, b.wrist(hand, -0.05, -0.05, -0.05), b.tip(10)), **shield_at(b, 0.1, -0.55, -0.55))
    roar(k, b, 14, 32, {**axe_up(b, 0.55, -25, out=0.75), **shield_at(b, 0.75, 0.0, 0.42, elbow=(0.6, 0.4, -0.7))})
    drawn = dict(**blade(b, 80, b.near(0.42, -0.28, -0.25), (0.9, 0.4, -0.2)), hips_at=V(0, 0.02 * leg, -0.12 * leg),
                 spine=V(4, 0, b.yaw(16)), head=V(-8, 0, b.yaw(-10)), cape=V(4, 0, 0))
    stab = dict(**blade(b, 88, b.near(-0.05, -1.0, -0.1), (0.6, 0.5, -0.4)), hips_at=V(0, -0.06 * leg, -0.17 * leg),
                spine=V(16, 0, b.yaw(-14)), head=V(-6, 0, b.yaw(8)), cape=V(10, 0, 0))
    k.key(38, **drawn, **shield_at(b, -0.1, -0.7, -0.2))
    k.key(41, 'in', **stab)
    k.key(45, 'out', **drawn)
    k.key(48, 'in', **stab)
    k.key(51, 'out', **blade(b, 86, b.near(-0.05, -0.95, -0.08), (0.6, 0.5, -0.4)))
    k.key(59, 'out', hips_at=V(0, 0, 0.01 * leg), spine=V(-14, 0, 0), head=V(-24, 0, 0), cape=V(14, 0, 0),
          **axe_up(b, 0.98, -4, out=0.35), **shield_at(b, 0.4, -0.15, 0.45, elbow=(0.7, 0.3, -0.6)))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-11, 0, 0), head=V(-20, 0, 0), cape=V(5, 0, 0),
          **axe_up(b, 0.95, -2, out=0.35), **shield_at(b, 0.38, -0.15, 0.4, elbow=(0.7, 0.3, -0.6)))
    return Clip(n, k)


# B: In character ---------------------------------------------------------------------------------


def wag(b, at, degrees):
    """The riddling hand at `at` by its shoulder, finger raised, turned `degrees` from side to side."""
    return b.arm(b.off, b.near(*at, b.off), turn_of((0, degrees, 0)), (0.9, 0.1, -0.4))


def riddler_idle(rig, hand='r', seconds=3.2):
    """Bobbing on his heels, his head cocking from side to side: he taps his temple twice, thinking;
    wags a finger at the foe; then pats his waistcoat pocket with a sly look, the knife held low
    and swaying."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    temple = b.held(b.off)
    out = b.arm(b.off, b.wrist(b.off, 0.1, -0.12, 0.04))
    k = Keys()
    k.key(0, **temple)
    for f in (8, 20):  # two taps at the temple
        k.key(f - 4, 'out', **out)
        k.key(f, 'in', **temple)
    # A finger wagged at the foe, the body leaning in behind it.
    k.key(32, 'out', **wag(b, (0.0, -0.85, 0.2), 0), spine=V(12, 0, b.yaw(-10)), head=V(-6, 0, 0))
    for i, f in enumerate(range(35, 48, 3)):
        k.key(f, **wag(b, (0.0, -0.85, 0.2), 28 if i % 2 else -28))
    k.key(50, **wag(b, (0.0, -0.85, 0.2), 0), spine=V(10, 0, b.yaw(-8)))
    # A pat at his pocket, twice, with a sly look round.
    pocket = (-0.2, -0.86, -0.45)
    k.key(58, 'out', **b.arm(b.off, b.near(*pocket, b.off), elbow=(0.8, 0.3, -0.4)), spine=V(8, 0, b.yaw(8)),
          head=V(6, 0, b.yaw(18)))
    for f in (62, 68):
        k.key(f, 'out', **b.arm(b.off, b.near(pocket[0], pocket[1] - 0.12, pocket[2] + 0.06, b.off)))
        k.key(f + 3, 'in', **b.arm(b.off, b.near(*pocket, b.off)))
    k.key(76, spine=V(6, 0, b.yaw(6)), head=V(4, 0, b.yaw(14)))
    k.key(n, **temple, spine=V(0, 0, 0), head=V(0, 0, 0))
    k.key(0, spine=V(0, 0, 0), head=V(0, 0, 0))

    def pose(f):
        ch = looped(k, f, n, {'head': 2})
        rock = wave(f, n, 4)
        ch.update(b.planted())
        ch['hips_at'] = V(0, 0.03 * leg * rock, -0.08 * leg + 0.05 * leg * bob(f, n, 4, 0.25))
        ch['hips'] = V(-3.0 * rock, 0, 0)
        sp = ch['spine']
        ch['spine'] = V(sp[0] + 4.0 + 3.0 * rock, sp[1] + 3.0 * wave(f, n, 2), sp[2])
        hd = ch['head']
        ch['head'] = V(hd[0] - 4.0, hd[1] + 12.0 * wave(f, n, 2, 0.15), hd[2])
        ch['cape'] = V(-4.0 * rock, 0, 0)
        ch.update(blade(b, 80 + 12 * wave(f, n, 2), b.near(0.15, -0.5, -0.55 + 0.04 * wave(f, n, 2, 0.2)),
                        (0.9, 0.4, -0.2), yaw=-8 * wave(f, n, 1)))
        return ch

    return Clip(n, pose, loop=True)


def party_victory(rig, hand='r', seconds=2.7):
    """A jig: two hops, a foot kicked up on each, arms up; then a sweeping bow to the crowd, as at
    his party, the knife swept out wide and the other hand on his heart; then up again, chin up,
    the knife flourished high and the finger raised by his temple: he has thought of a riddle."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    hop = V(0, 0, 0.15 * leg)
    up_arms = {**axe_up(b, 0.75, -15, out=0.5), **shield_at(b, 0.55, -0.1, 0.35, elbow=(0.7, 0.3, -0.6))}
    k = Keys(lag={'head': 1, 'cape': 2})
    k.key(0, **b.still())
    k.key(6, hips_at=V(0, 0, -0.14 * leg), spine=V(10, 0, 0), head=V(-4, 0, 0), cape=V(-4, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0, -0.03)))
    for f, kick in ((11, 'r'), (21, 'l')):
        lift = V(0, -0.08, 0.28 * leg)
        k.key(f, 'out', hips_at=V(0, 0, 0.19 * leg), spine=V(-6, 4 if kick == 'r' else -4, 0), head=V(-12, 0, 0),
              cape=V(14, 0, 0), **feet(b, hop + (lift if kick == 'l' else V(0, 0, 0)), hop + (lift if kick == 'r' else V(0, 0, 0))),
              **up_arms)
        k.key(f + 5, 'in', hips_at=V(0, 0, -0.12 * leg), spine=V(8, 0, 0), head=V(-4, 0, 0), cape=V(-2, 0, 0), **feet(b))
    # The bow: the knife swept out wide, the other hand on his heart, low and slow.
    k.key(34, 'out', hips_at=V(0, 0.04 * leg, -0.08 * leg), hips=V(10, 0, 0), spine=V(30, 0, 0), head=V(14, 0, 0),
          cape=V(-10, 0, 0), **blade(b, 120, b.near(0.75, -0.2, -0.25), (0.9, 0.2, -0.2)),
          **shield_at(b, -0.42, -0.8, -0.22, elbow=(0.8, 0.2, -0.6)))
    k.key(42, hips_at=V(0, 0.04 * leg, -0.09 * leg), spine=V(32, 0, 0), head=V(16, 0, 0))
    # Up again with a flourish, the finger by his temple raised high.
    k.key(52, 'out', hips_at=V(0, 0, 0.0), hips=V(0, 0, 0), spine=V(-10, 0, b.yaw(-6)), head=V(-16, -8, b.yaw(8)),
          cape=V(10, 0, 0), **axe_up(b, 0.92, -20, out=0.45),
          **b.arm(b.off, b.wrist(b.off, 0.05, 0.0, 0.18), elbow=(0.9, 0.1, -0.4)))
    k.key(58, head=V(-12, -10, b.yaw(8)), spine=V(-8, 0, b.yaw(-6)), hips_at=V(0, 0, -0.02 * leg))
    k.key(n, hips_at=V(0, 0, -0.01 * leg), spine=V(-9, 0, b.yaw(-6)), head=V(-13, -10, b.yaw(8)), cape=V(3, 0, 0),
          **axe_up(b, 0.9, -18, out=0.45), **b.arm(b.off, b.wrist(b.off, 0.05, 0.0, 0.16), elbow=(0.9, 0.1, -0.4)))
    return Clip(n, k)


OPTIONS = {
    'a': fit({'idle': bilbo_berserk_idle, 'victory': bilbo_berserk_victory}, between=True),
    'b': fit({'idle': riddler_idle, 'victory': party_victory}, between=True),
}

"""Ringwraith's idle and victory, "Hunter" (../README.md, Idle and victory).

- idle: Hunched low and swaying, the hood thrust out and casting about for the scent in quick jerks,
  the claw groping ahead and snapping shut, the knife twitching low.
- victory: Rears up to its full height, arms spread like black wings, and shrieks; then stoops and
  stabs the knife down at the fallen, the claw clenched, and looms there.

Chosen as option B of the roster study (../anim-study/roster/).
"""

from clips import Body, Keys, arc, fit, frames_for, robed, wave
from rig import Clip, V
from character.common import feet


def wrapped(**clips):
    """The clips as the Ringwraith's are: fitted, then the robe hung from the hips."""
    return robed(fit(clips, between=True))


def claw_at(b, x, y, z, elbow=(0.9, 0.1, -0.4)):
    """The claw at a point by its shoulder (Body.near())."""
    return b.arm(b.off, b.near(x, y, z, b.off), elbow=elbow)


def hunting_idle(rig, hand='r', seconds=3.2):
    """Hunched low, swaying slowly from side to side, the hood thrust out and casting about for the
    scent in quick jerks; once a loop the claw gropes out ahead and snaps shut, drawing back; the
    knife held low and twitching."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    grope = Keys().key(0, u=0.0).key(round(0.45 * n), u=0.0).key(round(0.62 * n), 'out', u=1.0)
    grope.key(round(0.7 * n), 'in', u=0.6).key(round(0.9 * n), u=0.0).key(n, u=0.0)

    def pose(f):
        sway = wave(f, n, 1)
        u = grope.value('u', f)
        # The hood casting about: a slow sweep with quick jerks over it, steps of a sniff.
        sniff = 5.0 * wave(f, n, 8) * (1 - u)
        ch = feet(b, V(0.05, -0.03, 0), V(-0.05, 0.04, 0))
        ch['hips_at'] = V(0.09 * leg * sway, -0.02 * leg * u, -0.14 * leg + 0.015 * leg * wave(f, n, 2))
        ch['hips'] = V(8 + 4 * u, -6 * sway, 10 * wave(f, n, 1, 0.1))
        ch['spine'] = V(20 + 8 * u, 9 * sway, 14 * wave(f, n, 1, 0.15))
        ch['head'] = V(-18 - 6 * u + 0.5 * sniff, 4 * sway, 26 * wave(f, n, 1, 0.3) * (1 - u) + sniff)
        reach = b.near(0.05 - 0.05 * u, -0.45 - 0.45 * u, -0.25 + 0.15 * u + 0.04 * wave(f, n, 2), b.off)
        ch.update(b.arm(b.off, reach, b.tip(-20 * u), (0.8, 0.1, -0.5)))
        twitch = 6.0 * wave(f, n, 5, 0.2) ** 3
        ch.update(b.arm(hand, b.wrist(hand, 0.06, -0.1, 0.02 * sway), b.tip(-10 + twitch)))
        return ch

    return Clip(n, pose, loop=True)


def looming_victory(rig, hand='r', seconds=2.6):
    """It rears up from its hunch to its full height, arms spread wide like black wings, the hood thrown
    back in a shriek that shakes it; then stoops, the knife stabbed down at the fallen before it and
    the claw clenched before its hood, and looms there."""
    b = Body(rig, hand)
    n = frames_for(seconds)
    leg = b.leg
    k = Keys(lag={'head': 2})
    k.key(0, **b.still())
    k.key(9, hips_at=V(0, 0, -0.18 * leg), spine=V(26, 0, 0), head=V(-14, 0, 0),
          **b.arm(hand, b.wrist(hand, 0.05, 0.05, -0.1), b.tip(-20)), **claw_at(b, 0.05, -0.3, -0.6))
    wings = {**b.arm(hand, b.near(0.85, 0.12, 0.25), b.aim((1.0, 0.0, 0.7), (0, -1, 0)), (0.2, 0.5, -0.8)),
             **claw_at(b, 0.85, 0.12, 0.25, elbow=(0.2, 0.5, -0.8))}
    k.key(14, **b.arm(hand, b.near(0.6, -0.25, -0.25), b.aim((1.0, -0.4, -0.1), (0, -1, 0)), (0.2, 0.5, -0.8)),
          **claw_at(b, 0.6, -0.25, -0.25, elbow=(0.2, 0.5, -0.8)))
    k.key(20, 'out', hips_at=V(0, 0, 0.03 * leg), spine=V(-12, 0, 0), head=V(-30, 0, 0), **wings)
    for i, f in enumerate(range(23, 40, 2)):
        s = 1 if i % 2 else -1
        fade = 1.0 - 0.5 * i / 9
        k.key(f, hips_at=V(0, 0, (0.02 + 0.01 * s * fade) * leg), spine=V(-12, 3 * s * fade, 2 * s * fade),
              head=V(-30, -4 * s * fade, 7 * s * fade))
    # Stooped over the fallen, the knife stabbed down before it, the claw clenched.
    aim, face = arc(145, b.yaw(-45))
    down = b.arm(hand, b.near(0.45, -0.5, -0.35), b.rig.aim(hand, aim, face), (0.9, 0.3, -0.2))
    clench = {**claw_at(b, 0.15, -0.35, 0.7, elbow=(0.9, 0.1, -0.5)), f'hand_{b.off}_aim': b.tip(-40)}
    k.key(44, hips_at=V(0, 0, -0.04 * leg), spine=V(-4, 0, 0), head=V(-10, 0, 0),
          **b.arm(hand, b.near(0.3, -0.2, 0.5), b.rig.aim(hand, *arc(-20)), (0.9, 0.2, -0.3)))
    k.key(50, 'in', hips_at=V(0, -0.02 * leg, -0.1 * leg), spine=V(16, 0, 0), head=V(-16, 0, 0), **down, **clench)
    k.key(56, 'out', hips_at=V(0, -0.02 * leg, -0.08 * leg), spine=V(13, 0, 0), head=V(-14, 0, 0),
          **b.arm(hand, b.near(0.47, -0.46, -0.3), b.rig.aim(hand, aim, face), (0.9, 0.3, -0.2)))
    k.key(n, hips_at=V(0, -0.02 * leg, -0.08 * leg), spine=V(13, 0, 0), head=V(-12, 0, 0))
    return Clip(n, k)


# Its idle and victory, as its Rig takes them (rig.py, Rig.build()).
CLIPS = wrapped(idle=hunting_idle, victory=looming_victory)

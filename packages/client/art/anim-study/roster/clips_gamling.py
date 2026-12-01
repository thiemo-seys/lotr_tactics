"""Gamling's options in the roster study (README.md here), fitted and hung as his clips are
(units/gamling.py: fit() with `between`, his beard and hair hanging()), led by the great horn in his
left hand, the reins in his right. A is the Berserker on horseback (clips_eomer.py): the horse
stamping and tossing under him, the horn brandished like a club; a rear and a roar, the horn pumped
twice and raised. B is the Horn of the Hornburg: short blasts on the horn as the horse stamps and
tosses, a look round between them; then a half-rear and a long blast with his head thrown back,
the horse stamping under it, and the horn raised high.

Coordinates are the rig's: z up, the model faces -Y, its left is +X. Turns are (pitch, tilt, yaw).
"""

import math

from clips import Body, Keys, Steed, arc, fit, frames_for, hanging, haunches, hoof, mount_grounded, seated, together
from clips import wave
from clips_eomer import darting, fury_idle, fury_victory, rein, restless, up
from rig import Clip, V, turn_of
from study_clips import bump

HORN = 'l'


def kept(clips):
    """His clips' wrapping (units/gamling.py)."""
    return hanging(hanging(fit(clips, between=True)), bone='hair')


def gamling_idle(rig, hand=HORN, seconds=2.0):
    """The Berserker on horseback, the horn cocked out by his head like a club and circling."""
    return fury_idle(rig, hand, seconds, cock=(0.42, -0.22, 0.3), theta=-30.0, off=low_rein)


def gamling_victory(rig, hand=HORN, seconds=2.4):
    """The Berserker's rear and roar, then the horn pumped twice, and raised clear of his helm."""
    b = Body(rig, hand)
    return fury_victory(rig, hand, seconds, out=0.35, guard=low_rein(b), off_finale=low_rein(b))


# B: the Horn of the Hornburg -----------------------------------------------------------------------


def sounding(rig, b, ch, u, lift=10.0):
    """A pose's channels with the horn a share `u` of the way from where the pose holds it to his lips,
    its bell tipped `lift` degrees up, going with his head as it sounds (as clips.py's sound does)."""
    if u <= 0.0:
        return ch
    hand = b.hand
    mouth, piece, wrist = rig.joint('mouth'), rig.joint('mouthpiece'), rig.joint(f'wrist_{hand}')
    motions = rig.solve(ch)
    chest, head, seat = motions['spine'], motions['head'], motions[rig.seat]
    blowing = head.turn @ turn_of((-lift, 0, 0))
    held_at = chest(ch[f'hand_{hand}_at'])
    held_turn = chest.turn @ ch[f'hand_{hand}_aim']
    at = held_at.lerp(head(mouth) - blowing @ (piece - wrist), u)
    back = seat.turn.inverted()
    out = dict(ch)
    out[f'hand_{hand}_at'] = seat.head + back @ (at - seat.at)
    out[f'hand_{hand}_aim'] = back @ held_turn.slerp(blowing, u)
    out[f'hand_{hand}_world'] = 1.0
    out[f'elbow_{hand}'] = back @ (chest.turn @ b.rest[f'elbow_{hand}'])
    return out


def ready(b):
    """The horn held up at his left side, ready, a little higher than it rests."""
    return b.arm(b.hand, b.wrist(b.hand, 0.06, -0.04, 0.12), b.tip(-10))


def low_rein(b, f=0, n=1):
    """The rein hand kept forward and low, clear of his beard."""
    return rein(b, 0.0, -0.1, 0.03)


BLASTS = (('fore_l', 0.2, 0.16, 0.45), ('fore_r', 0.5, 0.16, 0.45), ('hind_l', 0.72, 0.12, 0.12))


def alarm_idle(rig, hand=HORN, seconds=3.0):
    """Sounding the alarm: the horn held ready as he twists in the saddle to look over each shoulder,
    then put to his lips for two short blasts, head thrown back, as the horse stamps and tosses its
    head at each."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    blasts = ((0.16, 0.36), (0.44, 0.64))  # shares of the loop the horn is at his lips

    def pose(f):
        ch = restless(rig, m, f, n, BLASTS, ((0.18, 0.2), (0.46, 0.2)), sidle=0.8, arch=0.3)
        blow = max(min(1.0, 2.5 * bump(f, a * n - 3, c * n + 3)) for a, c in blasts)
        look = darting(f, n, (0, 0, 0, -24, 26, 0), 0.35)
        ch['hips'] = V(0, 0, b.yaw(0.3 * look))
        ch['spine'] = V(6 - 14 * blow, 0, b.yaw(0.6 * look))
        ch['head'] = V(-4 - 14 * blow, 0, b.yaw(0.75 * look))
        ch.update(ready(b))
        ch.update(rein(b, -0.02, -0.12, 0.01 + 0.02 * wave(f, n, 2)))
        return sounding(rig, b, mount_grounded(rig, m, lambda _: ch)(f), blow)

    return Clip(n, pose, loop=True)


def horn_victory(rig, hand=HORN, seconds=2.6):
    """The Horn of the Hornburg: a breath drawn as the horse gathers, then a half-rear as he sets the
    horn to his lips and sounds it long, head thrown back; the horse down and stamping under the call,
    tossing its head; then the horn swung up and held high, his head up, the horse standing proud."""
    b = Body(rig, hand)
    m = Steed(rig)
    n = frames_for(seconds)
    h = m.height
    hind = haunches(m)
    k = Keys(lag={'head': 1, 'cape': 2, 'mount_head': 1, 'mount_tail': 2})
    k.key(0, **seated(b, m), u=0.0)
    planted = together(*(m.planted(leg) for leg in m.legs))
    k.key(5, **planted, **m.body(-3, 0, 0, at=V(0, 0.02, -0.03 * h), about=hind), spine=V(8, 0, 0), head=V(6, 0, 0),
          cape=V(-4, 0, 0), **ready(b), **low_rein(b), u=0.0)
    half = together(*(hoof(m, leg, -0.1 + 0.06 * i, 0.5 + 0.07 * i, 95) for i, leg in enumerate(m.fore)),
                    *(m.planted(leg) for leg in m.hind))
    k.key(13, 'out', **half, **m.body(-17, 0, 0, at=V(0, 0.02, 0.0), about=hind), mount_neck=V(-12, 0, 0),
          mount_head=V(-6, 0, 0), mount_tail=V(10, 0, 0), hips=V(-2, 0, 0), spine=V(4, 0, b.yaw(-4)),
          head=V(-22, 0, b.yaw(-6)), cape=V(10, 0, 0), **rein(b, 0.0, -0.1, 0.05), u=1.0)
    k.key(22, **m.body(-15, 0, 0, at=V(0, 0.02, 0.0), about=hind), spine=V(4, 0, b.yaw(-3)), head=V(-24, 0, b.yaw(-5)))
    # Down, stamping under the call, tossing its head.
    k.key(28, 'in', **planted, **m.body(3, 0, 0, at=V(0, 0, -0.04 * h)), mount_neck=V(8, 0, 0), mount_head=V(2, 0, 0),
          mount_tail=V(4, 0, 0), spine=V(-6, 0, b.yaw(-3)), head=V(-18, 0, b.yaw(-4)), cape=V(4, 0, 0))
    for f, leg in ((34, m.fore[0]), (40, m.fore[-1])):
        k.key(f - 3, **hoof(m, leg, -0.12, 0.45, 85), mount_neck=V(-6, 0, 4), mount_head=V(-6, 0, 0))
        k.key(f, 'in', **m.planted(leg), **m.body(2, 0, 0, at=V(0, 0, -0.03 * h)), mount_neck=V(4, 0, -4),
              mount_head=V(4, 0, 0))
    k.key(44, spine=V(-8, 0, b.yaw(-3)), head=V(-20, 0, b.yaw(-4)), u=1.0)
    # The horn swung up and held high.
    proud = dict(m.stance(), mount_neck=V(-8, 0, 0), mount_head=V(6, 0, 0), mount_tail=V(6, 0, 0))
    k.key(52, 'out', **up(b, -8, 0.98, out=0.35), **proud, spine=V(-10, 0, 0), head=V(-18, 0, b.yaw(6)), cape=V(10, 0, 0),
          **low_rein(b), u=0.0)
    k.key(n, spine=V(-9, 0, 0), head=V(-16, 0, b.yaw(6)), cape=V(5, 0, 0))
    kept_ = mount_grounded(rig, m, lambda f: {c: v for c, v in k(f).items() if c != 'u'})

    def pose(f):
        return sounding(rig, b, kept_(f), k.value('u', f))

    return Clip(n, pose)


OPTIONS = {
    'a': kept({'idle': gamling_idle, 'victory': gamling_victory}),
    'b': kept({'idle': alarm_idle, 'victory': horn_victory}),
}

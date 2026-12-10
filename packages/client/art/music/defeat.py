"""The Defeat music: the call to arms broken off, as the person's fight is lost.

The horns start the call's climb in D minor, low and slow, break off at its third and sink back
to D; the trombones go to B flat and A, and settle on D minor with a tubular bell tolling and the
timpani rolling away. Two bars of 4/4 at 72 BPM, about 6.7 seconds, then 3 seconds ringing out.
It plays once, in place of the battle music, which comes back in after it (`OUTCOME_MUSIC` in
`src/outcome-music.ts`).

    python3 packages/client/art/music/defeat.py [out.mp3]
"""

import sys

from outcome import PARTS, held, tremolo
from score import MUSIC, Score, chord, render_once


def compose():
    """Two bars at 72 BPM: the call in D minor, low and halting, falling back onto D minor and a toll."""
    s = Score(PARTS, 72, 2)
    s.note('timpani', 'D2', 0, 4, 84)
    s.note('bass', 'D2', 0, 16, 74, gate=0.98)
    tremolo(s, chord('Dm', 'D3'), 0, 16, 40, rise=10)
    # The call breaks off at the F and sinks back to D.
    s.phrase('horn', 0, [('A3', 0, 3), ('D4', 3, 1), ('F4', 4, 6), ('E4', 10, 2), ('D4', 12, 4)], 88)
    s.phrase('brass', 0, [('D3', 0, 8), ('A2', 8, 8)], 70)
    # B flat, then A, then D minor held, with a tubular bell tolling.
    for start, length, name in ((16, 4, 'Bb'), (20, 4, 'A')):
        held(s, 'brass', chord(name, 'F2'), start, length, 82)
        held(s, 'pad', chord(name, 'D3'), start, length, 64)
        s.note('bass', chord(name, 'F1')[0], start, length, 82, gate=0.98)
        s.note('timpani', chord(name, 'F1')[0], start, 2, 82)
    s.note('horn', 'C#4', 20, 4, 82)
    held(s, 'brass', chord('Dm', 'D2'), 24, 8, 80)
    held(s, 'pad', chord('Dm', 'D3') + ['D4'], 24, 8, 62)
    held(s, 'choir', ['D4', 'F4', 'A4'], 24, 8, 58)
    s.note('horn', 'D4', 24, 8, 74)
    s.note('bass', 'D1', 24, 8, 92, gate=0.98)
    s.note('bell', 'D4', 24, 8, 90)
    for i in range(8):
        s.note('timpani', 'D2', 24 + i, 1, 74 - 6 * i, jitter=False)
    return s


if __name__ == '__main__':
    render_once(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'defeat.mp3', tail=3)

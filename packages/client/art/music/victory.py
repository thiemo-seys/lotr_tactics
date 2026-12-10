"""The Victory music: the call to arms answered, as the person's fight is won.

The horns climb the call's dotted figure again, now in D major, over a rising roll; the trumpets
climb over G and A; then a full D major chord with a crash, the choir and the glockenspiel running
up. Three bars of 4/4 at 126 BPM, about 5.7 seconds, then 2.5 seconds ringing out. It plays once,
in place of the battle music, which comes back in after it (`OUTCOME_MUSIC` in `src/outcome-music.ts`).

    python3 packages/client/art/music/victory.py [out.mp3]
"""

import sys

from outcome import PARTS, call, held, tremolo
from score import CRASH, MUSIC, SNARE, TOM_LOW, Score, chord, render_once


def compose():
    """Three bars at 126 BPM: the call in D major, G and A climbing, then D with everything."""
    s = Score(PARTS, 126, 3)
    # Bar 1: the call, now major, over a rising roll.
    s.note('taiko', 'D3', 0, 2, 112)
    s.note('timpani', 'D2', 0, 4, 100)
    s.note('bass', 'D2', 0, 16, 90, gate=0.98)
    s.phrase('horn', 0, call(['A3', 'D4', 'F#4', 'A4', 'D5']), 106, gate=0.95)
    s.phrase('brass', 0, call(['A3', 'D4', 'F#4', 'A4', 'D5']), 92, octave=-1, gate=0.95)
    tremolo(s, chord('D', 'D3'), 0, 16, 60, rise=28)
    for i in range(8):
        s.note('drums', SNARE, 8 + i, 1, 50 + 7 * i, jitter=False)
    # Bar 2: G, then A, the trumpets climbing over them.
    for start, name in ((16, 'G'), (24, 'A')):
        s.note('taiko', 'D3', start, 2, 104)
        s.note('timpani', chord(name, 'F1')[0], start, 4, 104)
        s.note('bass', chord(name, 'F1')[0], start, 8, 94, gate=0.98)
        held(s, 'brass', chord(name, 'F2'), start, 8, 92)
        held(s, 'pad', chord(name, 'D4'), start, 8, 78)
        tremolo(s, chord(name, 'D3'), start, 8, 76)
    s.phrase('trumpet', 1, [('B4', 0, 3), ('D5', 3, 1), ('G5', 4, 4), ('A5', 8, 3), ('C#6', 11, 1), ('E6', 12, 4)], 100)
    s.phrase('horn', 1, [('D4', 0, 8), ('E4', 8, 8)], 96)
    s.phrase('choir', 1, [('B4', 0, 8), ('C#5', 8, 8)], 70)
    for i in range(4):
        s.note('drums', TOM_LOW + 4 * (i % 2), 28 + i, 1, 80 + 8 * i, jitter=False)
    # Bar 3: D major, held, with a crash and the glockenspiel running up.
    s.note('drums', CRASH, 32, 16, 112)
    s.note('taiko', 'D3', 32, 2, 120)
    s.note('timpani', 'D2', 32, 6, 116)
    s.note('bass', 'D2', 32, 16, 100, gate=0.98)
    held(s, 'horn', chord('D', 'D4') + ['D5'], 32, 16, 108)
    held(s, 'trumpet', chord('D', 'F#4') + ['D6'], 32, 16, 100)
    held(s, 'brass', chord('D', 'D2') + ['D3'], 32, 16, 98)
    held(s, 'pad', chord('D', 'D4') + chord('D', 'D5'), 32, 16, 88)
    held(s, 'choir', ['D4', 'A4', 'F#5', 'D5'], 32, 16, 84)
    s.note('bell', 'D5', 32, 16, 72)
    for i, key in enumerate(['D6', 'F#6', 'A6', 'D7']):
        s.note('glock', key, 32 + i, 4, 78 + 6 * i)
    tremolo(s, chord('D', 'D3') + chord('D', 'D4'), 32, 16, 86)
    return s


if __name__ == '__main__':
    render_once(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'victory.mp3', tail=2.5)

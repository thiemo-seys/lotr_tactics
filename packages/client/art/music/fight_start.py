"""The call to arms: a short brass call as a fight starts, leading into the battle music.

The horns climb the D minor chord over a drum roll, then the brass swing to B flat and hold A
major, the dominant, so the battle music, which starts on D minor with a crash, lands as its
answer. Two bars of 4/4 at 120 BPM: the battle music comes in 4 seconds after the call starts,
as the last chord lets go and its reverb rings on under the start (`CALL_ENTRY` in
`src/sound.ts`).

    python3 packages/client/art/music/fight_start.py [out.mp3]
"""

import sys

from score import CRASH, MUSIC, SNARE, Score, chord, render_once

BPM = 120
BARS = 2

PARTS = {
    'horn': (0, 60, 50, 70),
    'trumpet': (1, 56, 80, 62),
    'brass': (2, 57, 70, 55),  # trombones
    'strings': (3, 44, 40, 60),  # tremolo strings
    'bass': (4, 43, 64, 40),
    'taiko': (7, 116, 64, 45),
    'timpani': (8, 47, 64, 50),
    'drums': (9, 48, 64, 45),
}

# The call: a dotted climb up the D minor chord.
CALL = [('A3', 0, 3), ('D4', 3, 1), ('F4', 4, 3), ('A4', 7, 1), ('D5', 8, 8)]


def tremolo(score, keys, start, length, velocity, rise=0):
    """The strings bowing each note in quick sixteenths, getting louder by `rise` over the run."""
    for i in range(length):
        for key in keys:
            score.note('strings', key, start + i, 1, velocity + rise * i // max(1, length - 1), gate=0.95)


def compose():
    score = Score(PARTS, BPM, BARS)
    # Bar 1: the call over a low D, the drums rolling up into bar 2.
    score.note('taiko', 'D3', 0, 2, 112)
    score.note('timpani', 'D2', 0, 4, 104)
    score.note('bass', 'D2', 0, 16, 92, gate=0.98)
    score.phrase('horn', 0, CALL, 104, gate=0.95)
    score.phrase('brass', 0, CALL, 92, octave=-1, gate=0.95)
    tremolo(score, chord('Dm', 'D3'), 0, 16, 62, rise=30)
    for i in range(8):
        score.note('drums', SNARE, 8 + i, 1, 50 + 7 * i, jitter=False)
        score.note('timpani', 'A1', 8 + i, 1, 60 + 6 * i, jitter=False)
    # Bar 2: B flat, then the held A major the battle music answers.
    score.note('drums', CRASH, 16, 8, 104)
    for start, length, name in ((16, 8, 'Bb'), (24, 8, 'A')):
        score.note('taiko', 'D3', start, 2, 116 if start == 16 else 104)
        score.note('timpani', chord(name, 'F1')[0], start, 4, 108)
        score.note('bass', chord(name, 'F1')[0], start, length, 96, gate=0.98)
        for key in chord(name, 'D4'):
            score.note('horn', key, start, length, 104, gate=0.96)
        for key in chord(name, 'F4'):
            score.note('trumpet', key, start, length, 96, gate=0.96)
        for key in chord(name, 'F2'):
            score.note('brass', key, start, length, 94, gate=0.96)
        tremolo(score, chord(name, 'D3') + chord(name, 'D4'), start, length, 80)
    return score


if __name__ == '__main__':
    render_once(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'fight-start.mp3')

"""Calm music: Hearth.

The music out of fights, for the menu, the lobby, Councils, planning and the end: a harp rolling
under a wooden flute in D Dorian, a soft string pad and a cello on the roots, a hand drum every
other bar, and a warmer middle where the cello takes the tune. Calm enough to think over.
32 bars of 4/4 at 84 BPM, about 91 seconds.

    python3 packages/client/art/music/calm.py [out.mp3]
"""

import sys

from score import MUSIC, Score, chord, render, root

BPM = 84
BARS = 32

PARTS = {
    'flute': (0, 73, 80, 72),
    'harp': (1, 46, 50, 60),
    'pad': (2, 49, 64, 75),  # slow strings
    'cello': (3, 42, 40, 62),
    'bass': (4, 43, 64, 50),
    'oboe': (5, 68, 92, 70),
    'drums': (9, 0, 64, 45),
}

LOW_CONGA, MUTE_CONGA = 64, 62

A_CHORDS = ['Dm', 'C', 'G', 'Dm', 'Dm', 'F', 'C', 'Dm']
B_CHORDS = ['F', 'C', 'Bb', 'F', 'Dm', 'C', 'G', 'A']

# The tune on the flute: (note, start, length) in sixteenths.
TUNE = [
    [('A4', 0, 6), ('G4', 6, 2), ('F4', 8, 4), ('E4', 12, 4)],
    [('D4', 0, 4), ('E4', 4, 4), ('G4', 8, 8)],
    [('B4', 0, 6), ('A4', 6, 2), ('G4', 8, 4), ('D5', 12, 4)],
    [('A4', 0, 12), ('G4', 12, 2), ('A4', 14, 2)],
    [('D5', 0, 4), ('C5', 4, 2), ('D5', 6, 2), ('E5', 8, 4), ('F5', 12, 4)],
    [('E5', 0, 4), ('C5', 4, 4), ('A4', 8, 8)],
    [('G4', 0, 4), ('A4', 4, 2), ('C5', 6, 2), ('E5', 8, 4), ('D5', 12, 2), ('C5', 14, 2)],
    [('D5', 0, 16)],
]

# The tune's last bar when it leads back to the top: up to the leading note and held.
TURN = [('E5', 0, 6), ('D5', 6, 2), ('C#5', 8, 8)]

# The oboe's answers under the flute's long notes in A', by the bar.
ANSWERS = {
    1: [('E4', 8, 4), ('C4', 12, 4)],
    3: [('F4', 8, 4), ('D4', 12, 4)],
    5: [('C5', 8, 4), ('F4', 12, 4)],
}

# The middle: a broader tune for the cello.
SONG = [
    [('A3', 0, 6), ('C4', 6, 2), ('F4', 8, 8)],
    [('E4', 0, 6), ('D4', 6, 2), ('C4', 8, 4), ('G3', 12, 4)],
    [('Bb3', 0, 6), ('D4', 6, 2), ('F4', 8, 4), ('E4', 12, 4)],
    [('C4', 0, 12), ('A3', 12, 4)],
    [('D4', 0, 6), ('E4', 6, 2), ('F4', 8, 4), ('A4', 12, 4)],
    [('G4', 0, 6), ('E4', 6, 2), ('C4', 8, 8)],
    [('B3', 0, 4), ('D4', 4, 4), ('G4', 8, 4), ('F4', 12, 4)],
    [('E4', 0, 12), ('C#4', 12, 4)],
]


def harp(score, bar, name, velocity, low='D3'):
    """The harp rolling up and down the chord in eighths."""
    r, third, fifth = chord(name, low)
    for i, key in enumerate([r, fifth, r + 12, third + 12, fifth + 12, third + 12, r + 12, fifth]):
        score.note('harp', key, bar * 16 + 2 * i, 4, velocity + (10 if i % 4 == 0 else 0), gate=1)


def ground(score, bar, name, pad, drum):
    """The cello's root under the chord, the pad, and the hand drum every other bar."""
    top = bar * 16
    score.note('bass', root(name, 'C2'), top, 16, 52, gate=0.98)
    if pad:
        for key in chord(name, 'F3'):
            score.note('pad', key, top, 16, pad, gate=0.99, jitter=False)
    if drum:
        score.note('drums', LOW_CONGA, top, 2, 58)
        score.note('drums', MUTE_CONGA, top + 6, 1, 34)
        score.note('drums', LOW_CONGA, top + 10, 2, 44)


def compose():
    score = Score(PARTS, BPM, BARS)
    bar = 0
    # A: the flute's tune over the harp.
    for i, name in enumerate(A_CHORDS):
        ground(score, bar, name, 0 if i < 4 else 30, i % 2 == 1)
        harp(score, bar, name, 54)
        score.phrase('flute', bar, TUNE[i], 70)
        bar += 1
    # A': the tune again, the oboe answering in the long notes, the pad under it.
    for i, name in enumerate(A_CHORDS):
        ground(score, bar, name, 36, i % 2 == 1)
        harp(score, bar, name, 52)
        score.phrase('flute', bar, TUNE[i], 72)
        if i in ANSWERS:
            score.phrase('oboe', bar, ANSWERS[i], 56)
        bar += 1
    # B: warmer, in F, the cello taking a broader tune.
    for i, name in enumerate(B_CHORDS):
        ground(score, bar, name, 40, i % 2 == 1)
        harp(score, bar, name, 50, low='F3' if name in ('F', 'G', 'A') else 'Bb2')
        score.phrase('cello', bar, SONG[i], 78, gate=0.97)
        bar += 1
    # A'': the tune on the flute and the oboe an octave apart, turning back to the top.
    for i, name in enumerate(A_CHORDS[:7] + ['A']):
        ground(score, bar, name, 34, i % 2 == 1)
        harp(score, bar, name, 54)
        notes = TURN if i == 7 else TUNE[i]
        score.phrase('flute', bar, notes, 72)
        score.phrase('oboe', bar, notes, 50, octave=-1)
        bar += 1
    assert bar == BARS
    return score


if __name__ == '__main__':
    render(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'calm.mp3', room=0.7, level=0.7)

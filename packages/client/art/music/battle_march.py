"""Battle music, variant 3: the deep march.

A host marching out from under the mountain: a heavy dotted march in the low strings and tuba,
taiko and timpani on the beats, a forge-bell clang, a stern horn theme in C minor and a broad one
on the trombones. Slower and weightier than the others. 32 bars of 4/4 at 112, about 69 seconds.

    python3 packages/client/art/music/battle_march.py [out.mp3]
"""

import sys

from score import CRASH, KICK, MUSIC, SNARE, Score, chord, render, root

BPM = 112
BARS = 32

PARTS = {
    'horn': (0, 60, 52, 72),
    'brass': (1, 57, 76, 58),  # trombones
    'tuba': (2, 58, 64, 40),
    'strings': (3, 48, 40, 62),  # the high pad
    'cello': (4, 42, 30, 50),  # the march
    'bass': (5, 43, 64, 35),
    'bells': (6, 14, 96, 70),  # tubular bells: the forge
    'taiko': (7, 116, 64, 48),
    'timpani': (8, 47, 64, 52),
    'drums': (9, 48, 64, 42),
}

HORN_CHORDS = ['Cm', 'Bb', 'Ab', 'Bb', 'Cm', 'Bb', 'Ab', 'G']
BRASS_CHORDS = ['Ab', 'Eb', 'Bb', 'Cm', 'Ab', 'Eb', 'F', 'G']

HORN = [
    [('G4', 0, 6), ('G4', 6, 2), ('C5', 8, 8)],
    [('D5', 0, 4), ('C5', 4, 4), ('Bb4', 8, 4), ('F4', 12, 4)],
    [('Eb5', 0, 6), ('D5', 6, 2), ('C5', 8, 4), ('Ab4', 12, 4)],
    [('Bb4', 0, 8), ('C5', 8, 4), ('D5', 12, 4)],
    [('Eb5', 0, 6), ('D5', 6, 2), ('C5', 8, 4), ('G4', 12, 4)],
    [('Bb4', 0, 4), ('C5', 4, 4), ('D5', 8, 8)],
    [('C5', 0, 4), ('Eb5', 4, 4), ('D5', 8, 4), ('C5', 12, 4)],
    [('B4', 0, 8), ('D5', 8, 4), ('G4', 12, 4)],
]

BRASS = [
    [('C4', 0, 8), ('Ab3', 8, 8)],
    [('Bb3', 0, 8), ('G3', 8, 4), ('Eb3', 12, 4)],
    [('F3', 0, 4), ('G3', 4, 4), ('Bb3', 8, 4), ('D4', 12, 4)],
    [('C4', 0, 16)],
    [('Eb4', 0, 8), ('C4', 8, 8)],
    [('Bb3', 0, 8), ('Eb4', 8, 8)],
    [('C4', 0, 4), ('A3', 4, 4), ('F3', 8, 8)],
    [('G3', 0, 8), ('B3', 8, 4), ('D4', 12, 4)],
]

# Dotted march: (start, length) in sixteenths.
MARCH = [(0, 3), (3, 1), (4, 4), (8, 3), (11, 1), (12, 4)]


def march(score, bar, name, clang):
    """The march in the cellos and basses, the tuba, timpani, drums and the forge bell for one bar."""
    top = bar * 16
    r, third, fifth = chord(name, 'G2')
    for i, (step, length) in enumerate(MARCH):
        key = fifth - 12 if i == 5 else r
        score.note('cello', key, top + step, length, 86 if length > 1 else 70, gate=0.55)
        score.note('bass', root(name, 'C2'), top + step, length, 80, gate=0.5)
    score.note('tuba', root(name, 'C2'), top, 8, 84, gate=0.8)
    score.note('tuba', chord(name, 'C2')[2], top + 8, 8, 76, gate=0.8)
    score.note('timpani', root(name, 'F2'), top, 4, 96)
    score.note('timpani', root(name, 'F2'), top + 8, 4, 84)
    for step, vel in ((0, 110), (4, 70), (8, 100), (12, 70), (14, 60)):
        score.note('taiko', 'C3', top + step, 2, vel)
    score.note('drums', KICK, top, 1, 90)
    score.note('drums', KICK, top + 8, 1, 84)
    for step, vel in ((4, 86), (12, 86), (14, 50), (15, 56)):
        score.note('drums', SNARE, top + step, 1, vel)
    if clang:
        score.note('bells', root(name, 'C5'), top, 8, 64)


def held(score, bar, name, part, low, velocity):
    for key in chord(name, low):
        score.note(part, key, bar * 16, 16, velocity, gate=0.98, jitter=False)


def compose():
    score = Score(PARTS, BPM, BARS)
    bar = 0
    # A: the horn theme over the march.
    score.note('drums', CRASH, 0, 8, 96)
    for i, name in enumerate(HORN_CHORDS):
        march(score, bar, name, i % 2 == 0)
        score.phrase('horn', bar, HORN[i], 100, gate=0.95)
        bar += 1
    # B: the trombones' theme, the strings holding the chords high.
    score.note('drums', CRASH, bar * 16, 8, 92)
    for i, name in enumerate(BRASS_CHORDS):
        march(score, bar, name, True)
        score.phrase('brass', bar, BRASS[i], 104, gate=0.95)
        held(score, bar, name, 'strings', 'G4', 52)
        bar += 1
    # A': the horn theme with the strings an octave up and the trombones an octave down.
    score.note('drums', CRASH, bar * 16, 8, 96)
    for i, name in enumerate(HORN_CHORDS):
        march(score, bar, name, i % 2 == 0)
        score.phrase('horn', bar, HORN[i], 102, gate=0.95)
        score.phrase('strings', bar, HORN[i], 78, octave=1, gate=0.95)
        score.phrase('brass', bar, HORN[i], 80, octave=-1, gate=0.95)
        bar += 1
    # B': the trombones' theme with the horns an octave up, everyone in.
    score.note('drums', CRASH, bar * 16, 8, 100)
    for i, name in enumerate(BRASS_CHORDS):
        march(score, bar, name, True)
        score.phrase('brass', bar, BRASS[i], 106, gate=0.95)
        score.phrase('horn', bar, BRASS[i], 92, octave=1, gate=0.95)
        held(score, bar, name, 'strings', 'G4', 56)
        bar += 1
    # A snare roll back into the top.
    for i in range(8):
        score.note('drums', SNARE, (bar - 1) * 16 + 8 + i, 1, 60 + 5 * i)
    assert bar == BARS
    return score


if __name__ == '__main__':
    render(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'battle.mp3')

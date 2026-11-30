"""Battle music, variant 4: the woodland skirmish.

A fight among the trees, quick and light: a harp running in sixteenths, pizzicato under it, a
flute tune in E minor, a cello theme in the middle and a skirmish of spiccato strings and horn
calls before the tune comes back in full. 40 bars of 4/4 at 140, about 69 seconds.

    python3 packages/client/art/music/battle_woodland.py [out.mp3]
"""

import sys

from score import CRASH, KICK, MUSIC, SNARE, TOM_HIGH, TOM_LOW, TOM_MID, Score, chord, render, root

BPM = 140
BARS = 40

PARTS = {
    'flute': (0, 73, 80, 72),
    'harp': (1, 46, 40, 66),
    'pizz': (2, 45, 64, 50),
    'cello': (3, 42, 30, 60),
    'strings': (4, 49, 70, 70),  # slow strings: the pad
    'violins': (5, 48, 92, 62),  # spiccato
    'horn': (6, 60, 52, 72),
    'taiko': (7, 116, 64, 50),
    'timpani': (8, 47, 64, 52),
    'drums': (9, 48, 64, 44),
}

TUNE_CHORDS = ['Em', 'C', 'D', 'Em', 'Em', 'C', 'D', 'B']
THEME_CHORDS = ['Am', 'Em', 'C', 'D', 'Am', 'Em', 'C', 'B']
SKIRMISH_CHORDS = ['Em', 'C', 'D', 'B', 'Em', 'C', 'D', 'B']

TUNE = [
    [('B4', 0, 2), ('E5', 2, 2), ('F#5', 4, 2), ('G5', 6, 6), ('F#5', 12, 2), ('E5', 14, 2)],
    [('G5', 0, 4), ('E5', 4, 4), ('C5', 8, 6), ('D5', 14, 2)],
    [('F#5', 0, 4), ('A5', 4, 4), ('D5', 8, 8)],
    [('E5', 0, 2), ('F#5', 2, 2), ('G5', 4, 2), ('B5', 6, 6), ('A5', 12, 2), ('G5', 14, 2)],
    [('B4', 0, 2), ('E5', 2, 2), ('F#5', 4, 2), ('G5', 6, 6), ('F#5', 12, 2), ('E5', 14, 2)],
    [('G5', 0, 2), ('A5', 2, 2), ('B5', 4, 4), ('C6', 8, 4), ('B5', 12, 2), ('A5', 14, 2)],
    [('A5', 0, 4), ('F#5', 4, 4), ('D5', 8, 4), ('E5', 12, 2), ('F#5', 14, 2)],
    [('F#5', 0, 8), ('D#5', 8, 4), ('B4', 12, 4)],
]

THEME = [
    [('A3', 0, 6), ('C4', 6, 2), ('E4', 8, 8)],
    [('B3', 0, 6), ('E4', 6, 2), ('G4', 8, 8)],
    [('E4', 0, 6), ('D4', 6, 2), ('C4', 8, 8)],
    [('D4', 0, 8), ('F#4', 8, 4), ('A4', 12, 4)],
    [('A4', 0, 6), ('G4', 6, 2), ('E4', 8, 8)],
    [('G4', 0, 6), ('F#4', 6, 2), ('E4', 8, 8)],
    [('E4', 0, 4), ('G4', 4, 4), ('C5', 8, 8)],
    [('B4', 0, 8), ('F#4', 8, 4), ('D#4', 12, 4)],
]


def grove(score, bar, name, drums):
    """The harp, pizzicato bass and light drums for one bar."""
    top = bar * 16
    r, third, fifth = chord(name, 'D4')
    figure = [r, fifth, r + 12, third + 12]
    for i in range(16):
        score.note('harp', figure[i % 4], top + i, 2, 62 + (10 if i % 4 == 0 else 0), gate=0.9)
    low = root(name, 'E2')
    for step, key in ((0, low), (6, low + 7), (8, low), (12, low + 12)):
        score.note('pizz', key, top + step, 2, 86)
    for step, vel in ((0, 84), (6, 62), (8, 76), (10, 52), (12, 62)):
        score.note('taiko', 'E3', top + step, 2, vel if drums else vel - 24)
    if drums:
        score.note('drums', KICK, top, 1, 78)
        score.note('drums', KICK, top + 8, 1, 72)
        score.note('drums', SNARE, top + 4, 1, 64)
        score.note('drums', SNARE, top + 12, 1, 70)


def held(score, bar, name, part, low, velocity):
    for key in chord(name, low):
        score.note(part, key, bar * 16, 16, velocity, gate=0.98, jitter=False)


def compose():
    score = Score(PARTS, BPM, BARS)
    bar = 0
    # A: the flute tune over the harp.
    for i, name in enumerate(TUNE_CHORDS):
        grove(score, bar, name, False)
        score.phrase('flute', bar, TUNE[i], 96)
        bar += 1
    # A': the drums come in, the strings hold the chords, the cellos walk under.
    score.note('drums', CRASH, bar * 16, 8, 80)
    for i, name in enumerate(TUNE_CHORDS):
        grove(score, bar, name, True)
        score.phrase('flute', bar, TUNE[i], 98)
        held(score, bar, name, 'strings', 'E4', 46)
        r, third, _ = chord(name, 'C3')
        score.note('cello', r, bar * 16, 8, 72, gate=0.95)
        score.note('cello', third, bar * 16 + 8, 8, 68, gate=0.95)
        bar += 1
    # B: the cello theme, the flute holding a descant above.
    score.note('drums', CRASH, bar * 16, 8, 84)
    for i, name in enumerate(THEME_CHORDS):
        grove(score, bar, name, True)
        score.phrase('cello', bar, THEME[i], 100, gate=0.95)
        score.note('flute', chord(name, 'C6')[0], bar * 16, 16, 52, gate=0.95)
        bar += 1
    # C: the skirmish, spiccato violins, horn calls and the timpani.
    score.note('drums', CRASH, bar * 16, 8, 92)
    for i, name in enumerate(SKIRMISH_CHORDS):
        grove(score, bar, name, True)
        r, third, fifth = chord(name, 'G4')
        for s in range(16):
            score.note('violins', [r, third, fifth, third][s % 4], bar * 16 + s, 1, 56 + i * 3, gate=0.5)
        call = root(name, 'A3')
        for step, length, key in ((0, 2, call), (2, 2, call + 7), (4, 6, call + 12), (12, 2, call + 7), (14, 2, call + 12)):
            score.note('horn', key, bar * 16 + step, length, 90)
        score.note('timpani', root(name, 'F2'), bar * 16, 4, 92)
        score.note('timpani', root(name, 'F2'), bar * 16 + 8, 4, 80)
        bar += 1
    for i, tom in enumerate([TOM_HIGH, TOM_HIGH, TOM_MID, TOM_MID, TOM_LOW, TOM_LOW, TOM_MID, TOM_LOW]):
        score.note('drums', tom, (bar - 1) * 16 + 8 + i, 1, 66 + 4 * i)
    # A'': the tune in full, violins an octave down, horns and strings holding.
    score.note('drums', CRASH, bar * 16, 8, 96)
    for i, name in enumerate(TUNE_CHORDS):
        grove(score, bar, name, True)
        score.phrase('flute', bar, TUNE[i], 100)
        score.phrase('violins', bar, TUNE[i], 80, octave=-1, gate=0.95)
        held(score, bar, name, 'strings', 'E4', 48)
        held(score, bar, name, 'horn', 'C3', 52)
        bar += 1
    assert bar == BARS
    return score


if __name__ == '__main__':
    render(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'battle.mp3')

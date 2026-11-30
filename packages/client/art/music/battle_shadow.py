"""Battle music, variant 5: the shadow host.

The dark side's war-band: a Phrygian ostinato grinding in the low strings, trombones and tuba
in a brutal figure, a 3-3-2 war-drum groove, tremolo strings and a horn fanfare that fights its
way up. C minor. 36 bars of 4/4 at 132, about 65 seconds, the last four a drum break.

    python3 packages/client/art/music/battle_shadow.py [out.mp3]
"""

import sys

from score import CRASH, KICK, MUSIC, SNARE, TOM_HIGH, TOM_LOW, TOM_MID, Score, chord, render, root

BPM = 132
BARS = 36

PARTS = {
    'horn': (0, 60, 54, 72),
    'brass': (1, 57, 76, 56),  # trombones
    'tuba': (2, 58, 64, 40),
    'tremolo': (3, 44, 40, 66),  # tremolo strings
    'strings': (4, 48, 30, 56),  # the ostinato
    'bass': (5, 43, 64, 35),
    'taiko': (7, 116, 64, 48),
    'timpani': (8, 47, 64, 52),
    'drums': (9, 48, 64, 44),
}

FIGURE_CHORDS = ['Cm', 'Db', 'Cm', 'Bb', 'Cm', 'Db', 'Ab', 'G']
FANFARE_CHORDS = ['Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'Bb', 'G', 'G']

FIGURE = [
    [('C3', 0, 3), ('C3', 3, 3), ('Eb3', 6, 2), ('G3', 8, 4), ('F3', 12, 2), ('Eb3', 14, 2)],
    [('Ab3', 0, 6), ('F3', 6, 2), ('Db3', 8, 8)],
    [('C3', 0, 3), ('C3', 3, 3), ('Eb3', 6, 2), ('G3', 8, 4), ('Ab3', 12, 2), ('G3', 14, 2)],
    [('F3', 0, 8), ('D3', 8, 8)],
    [('C3', 0, 3), ('C3', 3, 3), ('Eb3', 6, 2), ('G3', 8, 4), ('F3', 12, 2), ('Eb3', 14, 2)],
    [('Ab3', 0, 6), ('Bb3', 6, 2), ('Ab3', 8, 4), ('F3', 12, 4)],
    [('Eb3', 0, 4), ('C3', 4, 4), ('Ab2', 8, 8)],
    [('B2', 0, 8), ('G2', 8, 8)],
]

FANFARE = [
    [('C5', 0, 6), ('Bb4', 6, 2), ('Ab4', 8, 8)],
    [('Bb4', 0, 6), ('D5', 6, 2), ('F5', 8, 8)],
    [('Eb5', 0, 8), ('D5', 8, 4), ('C5', 12, 4)],
    [('C5', 0, 16)],
    [('Eb5', 0, 6), ('C5', 6, 2), ('Ab4', 8, 8)],
    [('F5', 0, 6), ('D5', 6, 2), ('Bb4', 8, 8)],
    [('D5', 0, 8), ('B4', 8, 8)],
    [('B4', 0, 4), ('D5', 4, 4), ('G5', 8, 8)],
]


def grind(score, bar, name, full):
    """The ostinato, bass, timpani and war drums for one bar."""
    top = bar * 16
    r, _, fifth = chord(name, 'G2')
    # A half step above the root where the key allows it, a whole step elsewhere.
    n = r + (1 if name in ('Cm', 'G') else 2)
    for i, key in enumerate([r, r, r, n, r, r, fifth, n]):
        score.note('strings', key, top + 2 * i, 2, 84 if i in (0, 4) else 68, gate=0.5)
        score.note('bass', root(name, 'E1'), top + 2 * i, 2, 84 if i % 2 == 0 else 66, gate=0.5)
    score.note('timpani', root(name, 'F2'), top, 4, 96)
    score.note('timpani', root(name, 'F2'), top + 8, 4, 84)
    for step, vel in ((0, 112), (3, 84), (6, 92), (8, 106), (11, 84), (14, 92)):
        score.note('taiko', 'C3', top + step, 2, vel)
    score.note('drums', KICK, top, 1, 92)
    score.note('drums', KICK, top + 8, 1, 86)
    if full:
        score.note('drums', SNARE, top + 4, 1, 88)
        score.note('drums', SNARE, top + 12, 1, 88)
        score.note('drums', TOM_LOW, top + 6, 1, 76)
        score.note('drums', TOM_LOW, top + 14, 1, 80)


def held(score, bar, name, part, low, velocity):
    for key in chord(name, low):
        score.note(part, key, bar * 16, 16, velocity, gate=0.98, jitter=False)


def compose():
    score = Score(PARTS, BPM, BARS)
    bar = 0
    # A: the trombones' figure over the grind, the tuba an octave down.
    score.note('drums', CRASH, 0, 8, 96)
    for i, name in enumerate(FIGURE_CHORDS):
        grind(score, bar, name, False)
        score.phrase('brass', bar, FIGURE[i], 102)
        score.phrase('tuba', bar, FIGURE[i], 84, octave=-1)
        bar += 1
    # A': tremolo strings, and horn stabs on the offbeats.
    for i, name in enumerate(FIGURE_CHORDS):
        grind(score, bar, name, True)
        score.phrase('brass', bar, FIGURE[i], 104)
        score.phrase('tuba', bar, FIGURE[i], 86, octave=-1)
        held(score, bar, name, 'tremolo', 'G3', 58)
        for step in (6, 14):
            for key in chord(name, 'G3'):
                score.note('horn', key, bar * 16 + step, 2, 84, gate=0.6)
        bar += 1
    # B: the horn fanfare over the tremolo, the trombones holding the roots.
    score.note('drums', CRASH, bar * 16, 8, 96)
    for i, name in enumerate(FANFARE_CHORDS):
        grind(score, bar, name, True)
        score.phrase('horn', bar, FANFARE[i], 104, gate=0.95)
        held(score, bar, name, 'tremolo', 'G3', 62)
        score.note('brass', root(name, 'G2'), bar * 16, 16, 80, gate=0.95)
        score.note('tuba', root(name, 'C2'), bar * 16, 16, 76, gate=0.95)
        bar += 1
    # A'': the figure in full, the horns two octaves above the trombones.
    score.note('drums', CRASH, bar * 16, 8, 100)
    for i, name in enumerate(FIGURE_CHORDS):
        grind(score, bar, name, True)
        score.phrase('brass', bar, FIGURE[i], 106)
        score.phrase('tuba', bar, FIGURE[i], 88, octave=-1)
        score.phrase('horn', bar, FIGURE[i], 92, octave=2)
        held(score, bar, name, 'tremolo', 'G3', 60)
        bar += 1
    # The break: drums alone on G, the timpani rolling, the brass climbing back to C.
    for b in range(4):
        top = bar * 16
        for step, vel in ((0, 112), (3, 84), (6, 92), (8, 106), (11, 84), (14, 92)):
            score.note('taiko', 'C3', top + step, 2, vel)
        score.note('drums', KICK, top, 1, 92)
        score.note('drums', KICK, top + 8, 1, 86)
        toms = [TOM_LOW, TOM_MID, TOM_HIGH, TOM_MID] if b < 3 else [TOM_HIGH, TOM_HIGH, TOM_MID, TOM_LOW]
        for s in range(8 if b < 3 else 16):
            at = (8 + s) if b < 3 else s
            score.note('drums', toms[s % 4], top + at, 1, 64 + (b * 8) + s)
        held(score, bar, 'G', 'tremolo', 'G3', 56 + b * 4)
        for s in range(0, 16, 2 if b < 2 else 1):
            score.note('timpani', 'G2', top + s, 1, 58 + b * 10 + s, gate=0.9)
        bar += 1
    score.phrase('brass', bar - 4, [('G3', 0, 16)], 86, gate=0.98)
    score.phrase('tuba', bar - 4, [('G2', 0, 16)], 80, gate=0.98)
    score.phrase('brass', bar - 2, [('G3', 0, 4), ('Ab3', 4, 4), ('B3', 8, 8)], 96)
    score.phrase('brass', bar - 1, [('D4', 0, 4), ('Eb4', 4, 4), ('F4', 8, 4), ('B3', 12, 4)], 102)
    score.phrase('horn', bar - 1, [('G4', 0, 8), ('B4', 8, 8)], 90, gate=0.95)
    assert bar == BARS
    return score


if __name__ == '__main__':
    render(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'battle.mp3')

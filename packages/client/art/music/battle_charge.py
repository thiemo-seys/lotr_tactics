"""Battle music: Charge, a gallop.

Riders on the plain: a 6/8 gallop in the low strings, war drums on the beats, a fiddle tune in D
Dorian over it and a broad horn theme in the middle. Less a game loop than a charge.
56 bars of 6/8, 112 dotted quarters a minute, about 60 seconds.

    python3 packages/client/art/music/battle_charge.py [out.mp3]
"""

import sys

from score import CRASH, KICK, MUSIC, SNARE, TOM_HIGH, TOM_LOW, TOM_MID, Score, chord, render, root

BPM = 168  # quarters: 112 dotted quarters
BARS = 56
STEPS = 12

PARTS = {
    'fiddle': (0, 110, 44, 62),
    'horn': (1, 60, 54, 70),
    'brass': (2, 57, 74, 55),  # trombones
    'strings': (3, 48, 36, 60),  # the gallop
    'violins': (4, 48, 90, 62),
    'bass': (5, 43, 64, 35),
    'flute': (6, 73, 96, 70),
    'taiko': (7, 116, 64, 45),
    'timpani': (8, 47, 64, 50),
    'drums': (9, 48, 64, 40),
}

TUNE_CHORDS = ['Dm', 'C', 'Bb', 'C', 'Dm', 'C', 'Bb', 'A']
THEME_CHORDS = ['F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'A']
BREAK_CHORDS = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A']

# The fiddle tune: (note, start, length) in sixteenths, twelve to a bar.
TUNE = [
    [('A4', 0, 4), ('D5', 4, 2), ('E5', 6, 4), ('F5', 10, 2)],
    [('G5', 0, 6), ('E5', 6, 4), ('C5', 10, 2)],
    [('D5', 0, 4), ('F5', 4, 2), ('E5', 6, 4), ('D5', 10, 2)],
    [('C5', 0, 4), ('D5', 4, 2), ('E5', 6, 6)],
    [('A4', 0, 4), ('D5', 4, 2), ('E5', 6, 4), ('F5', 10, 2)],
    [('G5', 0, 4), ('A5', 4, 2), ('G5', 6, 4), ('E5', 10, 2)],
    [('F5', 0, 4), ('E5', 4, 2), ('D5', 6, 6)],
    [('E5', 0, 4), ('C#5', 4, 2), ('A4', 6, 6)],
]

# The horn theme, in dotted quarters.
THEME = [
    [('C5', 0, 6), ('A4', 6, 6)],
    [('G4', 0, 6), ('E5', 6, 6)],
    [('D5', 0, 6), ('F5', 6, 4), ('E5', 10, 2)],
    [('D5', 0, 12)],
    [('C5', 0, 6), ('F5', 6, 6)],
    [('E5', 0, 6), ('G5', 6, 6)],
    [('F5', 0, 4), ('E5', 4, 2), ('D5', 6, 6)],
    [('E5', 0, 6), ('C#5', 6, 6)],
]

# The break: a figure on the trombones.
FIGURE = [
    [('D3', 0, 4), ('F3', 4, 2), ('A3', 6, 4), ('G3', 10, 2)],
    [('F3', 0, 4), ('E3', 4, 2), ('D3', 6, 6)],
    [('D3', 0, 4), ('F3', 4, 2), ('Bb3', 6, 4), ('A3', 10, 2)],
    [('G3', 0, 4), ('E3', 4, 2), ('C3', 6, 6)],
    [('D3', 0, 4), ('F3', 4, 2), ('A3', 6, 4), ('G3', 10, 2)],
    [('F3', 0, 4), ('E3', 4, 2), ('D3', 6, 6)],
    [('D3', 0, 4), ('F3', 4, 2), ('Bb3', 6, 4), ('A3', 10, 2)],
    [('A2', 0, 4), ('C#3', 4, 2), ('E3', 6, 6)],
]

RUN = ['A4', 'Bb4', 'C#5', 'D5', 'E5', 'F5', 'G5', 'A5', 'Bb5', 'C#6', 'D6', 'E6']


def gallop(score, bar, name, drive):
    """The gallop in the low strings, the bass, timpani and drums for one bar."""
    top = bar * STEPS
    r, third, fifth = chord(name, 'A2')
    # Dum da-da dum, twice a bar.
    for half in (0, 6):
        for step, length, key, vel in ((0, 2, r, 84), (2, 1, r, 64), (3, 1, r, 66), (4, 2, fifth if half else third, 72)):
            score.note('strings', key, top + half + step, length, vel, gate=0.5)
        score.note('bass', root(name, 'E1'), top + half, 6, 86, gate=0.5)
    score.note('timpani', root(name, 'F2'), top, 4, 90)
    for step, vel in ((0, 104), (4, 62), (6, 88), (10, 62)):
        score.note('taiko', 'D3', top + step, 2, vel)
    score.note('drums', KICK, top, 1, 84)
    score.note('drums', KICK, top + 6, 1, 74)
    if drive:
        score.note('drums', SNARE, top + 3, 1, 56)
        score.note('drums', SNARE, top + 9, 1, 56)
        score.note('drums', SNARE, top + 11, 1, 66)


def held(score, bar, name, part, low, velocity):
    """The chord held for the bar."""
    for key in chord(name, low):
        score.note(part, key, bar * STEPS, STEPS, velocity, gate=0.98, jitter=False)


def arpeggio(score, bar, name, part, low, velocity):
    """Running eighths up and down the chord."""
    r, third, fifth = chord(name, low)
    for i, key in enumerate([r, third, fifth, r + 12, fifth, third]):
        score.note(part, key, bar * STEPS + 2 * i, 2, velocity + (8 if i % 3 == 0 else 0), gate=0.7)


def compose():
    score = Score(PARTS, BPM, BARS, STEPS)
    bar = 0
    # A: the fiddle tune over the gallop.
    score.note('drums', CRASH, 0, 8, 90)
    for i, name in enumerate(TUNE_CHORDS):
        gallop(score, bar, name, False)
        score.phrase('fiddle', bar, TUNE[i], 94)
        bar += 1
    # A': the horns join the tune an octave down, the violins hold the chords.
    for i, name in enumerate(TUNE_CHORDS):
        gallop(score, bar, name, True)
        score.phrase('fiddle', bar, TUNE[i], 96)
        score.phrase('horn', bar, TUNE[i], 80, octave=-1)
        held(score, bar, name, 'violins', 'F4', 40)
        bar += 1
    # B: the horn theme, the fiddle running under it.
    score.note('drums', CRASH, bar * STEPS, 8, 92)
    for i, name in enumerate(THEME_CHORDS):
        gallop(score, bar, name, True)
        score.phrase('horn', bar, THEME[i], 100, gate=0.95)
        arpeggio(score, bar, name, 'fiddle', 'D4', 62)
        bar += 1
    # B': the theme on the violins too, the trombones under it.
    for i, name in enumerate(THEME_CHORDS):
        gallop(score, bar, name, True)
        score.phrase('horn', bar, THEME[i], 100, gate=0.95)
        score.phrase('violins', bar, THEME[i], 84, octave=1, gate=0.95)
        arpeggio(score, bar, name, 'fiddle', 'D4', 58)
        score.note('brass', root(name, 'C3'), bar * STEPS, STEPS, 70, gate=0.95)
        bar += 1
    # C: the break, trombones over the gallop, the flute holding high.
    score.note('drums', CRASH, bar * STEPS, 8, 88)
    for i, name in enumerate(BREAK_CHORDS):
        gallop(score, bar, name, False)
        score.phrase('brass', bar, FIGURE[i], 98)
        score.note('flute', chord(name, 'C5')[1], bar * STEPS, STEPS, 56, gate=0.95)
        bar += 1
    # C': the break again, the horns answering, the fiddle running up into the tune.
    for i, name in enumerate(BREAK_CHORDS):
        gallop(score, bar, name, True)
        score.phrase('brass', bar, FIGURE[i], 102)
        for step in (4, 10):
            for key in chord(name, 'F3'):
                score.note('horn', key, bar * STEPS + step, 2, 78, gate=0.6)
        bar += 1
    for i, name in enumerate(RUN):
        score.note('fiddle', name, (bar - 1) * STEPS + i, 1, 64 + 3 * i, gate=0.85)
    # A'': the tune in full, fiddle, flute and horns.
    score.note('drums', CRASH, bar * STEPS, 8, 100)
    for i, name in enumerate(TUNE_CHORDS):
        gallop(score, bar, name, True)
        score.phrase('fiddle', bar, TUNE[i], 98)
        score.phrase('flute', bar, TUNE[i], 70, octave=1)
        score.phrase('horn', bar, TUNE[i], 84, octave=-1)
        held(score, bar, name, 'violins', 'F4', 44)
        bar += 1
    for i, tom in enumerate([TOM_HIGH, TOM_HIGH, TOM_MID, TOM_MID, TOM_LOW, TOM_LOW]):
        score.note('drums', tom, (bar - 1) * STEPS + 6 + i, 1, 72 + 5 * i)
    assert bar == BARS
    return score


if __name__ == '__main__':
    render(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'battle-charge.mp3')

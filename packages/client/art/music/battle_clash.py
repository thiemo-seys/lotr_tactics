"""Battle music: Clash, a handheld-battle loop in Middle-earth colours.

A looping battle theme in the manner of the old handheld monster-battle games: fast, short
four-bar phrases, a catchy hook that keeps coming back, a driving bass, and a loop of about a
minute. It is coloured like Middle-earth rather than like a chip: horns, low strings, taiko and
timpani, a fiddle, a piccolo for the whistle. D minor, with A major as the dominant.

    python3 packages/client/art/music/battle_clash.py [out.mp3]

Rendered by `score.py`, which says what it needs.
"""

import sys

from score import CRASH, KICK, MUSIC, SNARE, TOM_HIGH, TOM_LOW, TOM_MID, Score, pitch, render

BPM = 152
BARS = 40

# Channel, General MIDI program (0-based), pan (0 left, 64 centre, 127 right), reverb send.
PARTS = {
    'horn': (0, 60, 52, 70),  # French horns: the hook
    'brass': (1, 57, 76, 55),  # trombones: the menacing figure, and stabs
    'strings': (2, 48, 40, 60),  # string ensemble: the ostinato and the soaring line
    'violins': (3, 48, 88, 60),  # spiccato sixteenths
    'bass': (4, 43, 64, 35),  # contrabass
    'piccolo': (5, 72, 96, 70),  # the whistle: doubles the hook an octave up
    'fiddle': (6, 110, 30, 60),  # countermelody
    'taiko': (7, 116, 64, 45),
    'timpani': (8, 47, 64, 50),
    'drums': (9, 48, 64, 40),  # the orchestral kit
}

# --- The music --------------------------------------------------------------------------------

# Chords, one a bar, as the bass root and the notes the pads and ostinato use.
CHORDS = {
    'Dm': ('D', ['D', 'F', 'A']),
    'Bb': ('Bb', ['Bb', 'D', 'F']),
    'C': ('C', ['C', 'E', 'G']),
    'A': ('A', ['A', 'C#', 'E']),
    'F': ('F', ['F', 'A', 'C']),
    'Gm': ('G', ['G', 'Bb', 'D']),
    'Eb': ('Eb', ['Eb', 'G', 'Bb']),
}

HOOK_CHORDS = ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'A']
LIFT_CHORDS = ['Bb', 'C', 'F', 'Dm', 'Gm', 'C', 'F', 'A']
BUILD_CHORDS = ['Dm', 'Dm', 'Eb', 'Eb', 'Gm', 'Gm', 'A', 'A']

# The hook, eight bars on the horns: (note, start, length) in sixteenths.
HOOK = [
    [('A4', 0, 3), ('A4', 3, 3), ('D5', 6, 4), ('C5', 10, 2), ('A4', 12, 4)],
    [('G4', 0, 2), ('A4', 2, 2), ('F4', 4, 6), ('E4', 10, 2), ('D4', 12, 4)],
    [('F4', 0, 3), ('F4', 3, 3), ('Bb4', 6, 4), ('A4', 10, 2), ('G4', 12, 4)],
    [('E4', 0, 2), ('F4', 2, 2), ('G4', 4, 8), ('C5', 12, 4)],
    [('A4', 0, 3), ('A4', 3, 3), ('D5', 6, 4), ('C5', 10, 2), ('A4', 12, 4)],
    [('G4', 0, 2), ('A4', 2, 2), ('F4', 4, 4), ('G4', 8, 2), ('A4', 10, 2), ('D5', 12, 4)],
    [('D5', 0, 3), ('C5', 3, 3), ('Bb4', 6, 4), ('A4', 10, 2), ('G4', 12, 4)],
    [('A4', 0, 6), ('C#5', 6, 4), ('E5', 10, 6)],
]

# The fiddle's answer under the second time through the hook: long notes, moving where the horns hold.
COUNTER = [
    [('F5', 0, 8), ('E5', 8, 8)],
    [('D5', 0, 4), ('C5', 4, 4), ('A4', 8, 8)],
    [('D5', 0, 8), ('F5', 8, 8)],
    [('E5', 0, 8), ('G5', 8, 8)],
    [('F5', 0, 8), ('A5', 8, 8)],
    [('G5', 0, 4), ('F5', 4, 4), ('E5', 8, 4), ('F5', 12, 4)],
    [('F5', 0, 8), ('D5', 8, 8)],
    [('E5', 0, 8), ('C#5', 8, 4), ('E5', 12, 4)],
]

# The lift to the relative major: a soaring line on the strings.
LIFT = [
    [('F5', 0, 6), ('D5', 6, 2), ('Bb4', 8, 4), ('C5', 12, 2), ('D5', 14, 2)],
    [('E5', 0, 6), ('C5', 6, 2), ('G4', 8, 4), ('A4', 12, 2), ('Bb4', 14, 2)],
    [('C5', 0, 8), ('A4', 8, 4), ('C5', 12, 4)],
    [('F5', 0, 12), ('E5', 12, 2), ('D5', 14, 2)],
    [('D5', 0, 6), ('Bb4', 6, 2), ('G4', 8, 4), ('A4', 12, 2), ('Bb4', 14, 2)],
    [('C5', 0, 6), ('E5', 6, 2), ('G5', 8, 8)],
    [('A5', 0, 8), ('G5', 8, 4), ('F5', 12, 4)],
    [('E5', 0, 8), ('C#5', 8, 4), ('A4', 12, 4)],
]

# The build: a menacing figure on the trombones, climbing.
BUILD = [
    [('D3', 0, 4), ('D3', 4, 2), ('F3', 6, 2), ('E3', 8, 4), ('A2', 12, 4)],
    [('D3', 0, 4), ('D3', 4, 2), ('F3', 6, 2), ('G3', 8, 4), ('A3', 12, 4)],
    [('Eb3', 0, 4), ('Eb3', 4, 2), ('G3', 6, 2), ('F3', 8, 4), ('Bb2', 12, 4)],
    [('Eb3', 0, 4), ('Eb3', 4, 2), ('G3', 6, 2), ('Ab3', 8, 4), ('Bb3', 12, 4)],
    [('G3', 0, 4), ('G3', 4, 2), ('Bb3', 6, 2), ('A3', 8, 4), ('D3', 12, 4)],
    [('G3', 0, 4), ('A3', 4, 2), ('Bb3', 6, 2), ('C4', 8, 4), ('D4', 12, 4)],
    [('A3', 0, 4), ('C#4', 4, 4), ('E4', 8, 8)],
    [('A3', 0, 16)],
]

# The piccolo's run up into the return of the hook, over the last two bars of the build.
RUN = ['A4', 'Bb4', 'C#5', 'D5', 'E5', 'F5', 'G5', 'A5', 'Bb5', 'C#6', 'D6', 'E6', 'F6', 'E6', 'D6', 'C#6']

def chord_bar(score, bar, chord, section):
    """Bass, ostinato, timpani and drums for one bar."""
    root, tones = CHORDS[chord]
    low = pitch(root + '2')
    if low > pitch('A2'):
        low -= 12
    # Bass: a bouncing eighth-note line, root and octave.
    for i, step in enumerate(range(0, 16, 2)):
        key = low + (12 if i % 4 == 2 else 0)
        score.note('bass', key, bar * 16 + step, 2, 88 if i % 2 == 0 else 72, gate=0.6)
    # Low strings: the driving staccato ostinato, root, fifth and octave.
    r = pitch(root + '3')
    if r > pitch('G3'):
        r -= 12
    third = pitch(tones[1] + '3')
    third += 12 if third < r else 0
    fifth = r + 7
    figure = [r, r, fifth, r, r + 12, r, fifth, third]
    if section == 'build':
        # A creeping neighbour note: a half step up, but a whole step over E flat, where the
        # half step would clash with the chord.
        step = 2 if chord == 'Eb' else 1
        figure = [r, r, r + step, r, r, r, r + step, r + 2 * step + 1]
    for i, key in enumerate(figure):
        score.note('strings', key, bar * 16 + i * 2, 2, 80 if i in (0, 4) else 66, gate=0.45)
    # Timpani on the root, beats one and three.
    tim = pitch(root + '2')
    tim += 12 if tim < pitch('F2') else 0
    score.note('timpani', tim, bar * 16, 4, 92)
    score.note('timpani', tim, bar * 16 + 8, 4, 76)
    # Taiko and kit: the battle groove.
    for step, vel in ((0, 100), (6, 70), (8, 92), (11, 60), (14, 74)):
        score.note('taiko', pitch('D3'), bar * 16 + step, 2, vel)
    for step in (0, 3, 8, 10):
        score.note('drums', KICK, bar * 16 + step, 1, 84)
    for step in (4, 12):
        score.note('drums', SNARE, bar * 16 + step, 1, 90)
    score.note('drums', SNARE, bar * 16 + 15, 1, 52)


def pad_bar(score, bar, chord, part, velocity, octave=4):
    """A held chord, the chord's tones from `octave` up."""
    _, tones = CHORDS[chord]
    base = pitch(tones[0] + str(octave))
    for t in tones:
        key = pitch(t + str(octave))
        key += 12 if key < base else 0
        score.note(part, key, bar * 16, 16, velocity, gate=0.98, jitter=False)


def spiccato_bar(score, bar, chord, velocity):
    """Violins in sixteenths, an arpeggio of the chord."""
    _, tones = CHORDS[chord]
    keys = [pitch(t + '5') for t in tones]
    keys = [k - 12 if k > pitch('D6') else k for k in keys]
    figure = [keys[0], keys[1], keys[2], keys[1]]
    for i in range(16):
        score.note('violins', figure[i % 4], bar * 16 + i, 1, velocity + (10 if i % 4 == 0 else 0), gate=0.5)


def fill(score, bar):
    """A tom fill over the second half of the bar, back into the top."""
    toms = [TOM_HIGH, TOM_HIGH, TOM_MID, TOM_MID, TOM_LOW, TOM_LOW, TOM_MID, TOM_LOW]
    for i, tom in enumerate(toms):
        score.note('drums', tom, bar * 16 + 8 + i, 1, 70 + i * 4)


def compose():
    score = Score(PARTS, BPM, BARS)
    bar = 0
    # A: the hook on the horns, plain.
    for i, chord in enumerate(HOOK_CHORDS):
        chord_bar(score, bar, chord, 'hook')
        score.phrase('horn', bar, HOOK[i], 96)
        bar += 1
    score.note('drums', CRASH, 0, 8, 96)
    # A': the hook again, with the piccolo above, the fiddle answering and a string pad.
    score.note('drums', CRASH, bar * 16, 8, 96)
    for i, chord in enumerate(HOOK_CHORDS):
        chord_bar(score, bar, chord, 'hook')
        score.phrase('horn', bar, HOOK[i], 98)
        score.phrase('piccolo', bar, HOOK[i], 70, octave=1)
        score.phrase('fiddle', bar, COUNTER[i], 72, gate=0.95)
        pad_bar(score, bar, chord, 'violins', 38)
        bar += 1
    # B: the lift, strings soaring in octaves, horns holding the harmony underneath.
    score.note('drums', CRASH, bar * 16, 8, 90)
    for i, chord in enumerate(LIFT_CHORDS):
        chord_bar(score, bar, chord, 'lift')
        score.phrase('violins', bar, LIFT[i], 92, gate=0.95)
        score.phrase('fiddle', bar, LIFT[i], 64, octave=-1, gate=0.95)
        pad_bar(score, bar, chord, 'horn', 56, octave=3)
        bar += 1
    # C: the build, trombones over a creeping ostinato and spiccato violins.
    score.note('drums', CRASH, bar * 16, 8, 90)
    for i, chord in enumerate(BUILD_CHORDS):
        chord_bar(score, bar, chord, 'build')
        score.phrase('brass', bar, BUILD[i], 100)
        spiccato_bar(score, bar, chord, 58 + i * 3)
        bar += 1
    for i, name in enumerate(RUN):
        score.note('piccolo', name, (bar - 1) * 16 + i, 1, 60 + i * 2, gate=0.8)
    # D: the hook in full, horns and trombones in octaves, piccolo and fiddle above.
    score.note('drums', CRASH, bar * 16, 8, 100)
    for i, chord in enumerate(HOOK_CHORDS):
        chord_bar(score, bar, chord, 'hook')
        score.phrase('horn', bar, HOOK[i], 100)
        score.phrase('brass', bar, HOOK[i], 82, octave=-1)
        score.phrase('piccolo', bar, HOOK[i], 72, octave=1)
        score.phrase('fiddle', bar, COUNTER[i], 66, gate=0.95)
        spiccato_bar(score, bar, chord, 54)
        bar += 1
    fill(score, bar - 1)
    assert bar == BARS
    return score


def main():
    render(compose(), sys.argv[1] if len(sys.argv) > 1 else MUSIC / 'battle-clash.mp3')


if __name__ == '__main__':
    main()

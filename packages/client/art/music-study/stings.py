"""Scored candidates for the music that plays as a fight is won or lost (README.md).

Three pairs, each a Victory and a Defeat, written with the battle music's own score helpers
(`../music/score.py`) and rendered once with FluidSynth, like the call to arms:

- `horn`: the call to arms answered. Its dotted climb, in D major for a win, and in D minor,
  halting and falling back, for a loss. Picked for the game: its scores are `../music/victory.py`
  and `../music/defeat.py`.
- `hearth`: from the calm music's world. A jig on the fiddle and flute for a win, a lament on the
  flute over the harp for a loss.
- `jingle`: in the manner of Clash, the handheld-battle loop. A quick run and hook for a win, a
  cheeky chromatic fall for a loss.

    python3 packages/client/art/music-study/stings.py <out dir> [names]
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'music'))

from score import CRASH, KICK, SNARE, TOM_HIGH, TOM_LOW, TOM_MID, Score, chord, render_once  # noqa: E402

FOLK = {
    'fiddle': (0, 40, 74, 55),
    'flute': (1, 73, 54, 70),
    'harp': (2, 46, 40, 65),
    'cello': (3, 42, 64, 55),
    'pad': (4, 48, 64, 70),
    'drums': (9, 0, 64, 40),
}

HANDHELD = {
    'horn': (0, 60, 50, 55),
    'piccolo': (1, 72, 80, 50),
    'trumpet': (2, 56, 70, 50),
    'muted': (3, 59, 64, 45),  # muted trumpet
    'brass': (4, 57, 60, 45),
    'pizz': (5, 45, 44, 40),
    'timpani': (6, 47, 64, 45),
    'drums': (9, 0, 64, 40),
}

def held(score, part, keys, start, length, velocity):
    for key in keys:
        score.note(part, key, start, length, velocity, gate=0.98)


# The call to arms answered: picked for the game, so its scores live in ../music.

from victory import compose as horn_victory  # noqa: E402
from defeat import compose as horn_defeat  # noqa: E402


# From the hearth


def hearth_victory():
    """A jig in 6/8, four bars at 120 dotted quarters a minute, on the fiddle and flute in D."""
    s = Score(FOLK, 180, 4, bar_steps=12)
    tune = [
        [('D5', 0, 2), ('F#5', 2, 2), ('A5', 4, 2), ('B5', 6, 2), ('A5', 8, 2), ('F#5', 10, 2)],
        [('G5', 0, 2), ('B5', 2, 2), ('D6', 4, 2), ('C#6', 6, 2), ('B5', 8, 2), ('A5', 10, 2)],
        [('D6', 0, 2), ('A5', 2, 2), ('F#5', 4, 2), ('A5', 6, 6)],
        [('D6', 0, 12)],
    ]
    for bar, notes in enumerate(tune):
        s.phrase('fiddle', bar, notes, 96, gate=0.8 if bar < 3 else 0.98)
        s.phrase('flute', bar, notes, 84, octave=-1 if bar < 3 else 0, gate=0.85 if bar < 3 else 0.98)
    for bar, names in enumerate([['D'], ['G', 'A'], ['D'], ['D']]):
        for half, name in enumerate(names * (2 // len(names))):
            start = bar * 12 + half * 6
            keys = chord(name, 'D3') + [chord(name, 'D4')[0]]
            for i, key in enumerate(keys if bar < 3 else keys + chord(name, 'D4')[1:]):
                s.note('harp', key, start + i * (1.5 if bar < 3 else 0.5), 6, 80)
            s.note('cello', chord(name, 'D2')[0], start, 6, 86)
            s.note('drums', TOM_LOW, start, 1, 96)
            s.note('drums', TOM_MID, start + 4, 1, 70)
    held(s, 'pad', chord('D', 'D4'), 36, 12, 70)
    return s


def hearth_defeat():
    """A lament in 3/4, three bars at 76 BPM: the flute alone over the harp, in D Dorian."""
    s = Score(FOLK, 76, 3, bar_steps=12)
    s.phrase('flute', 0, [('A4', 0, 4), ('G4', 4, 2), ('F4', 6, 4), ('E4', 10, 2)], 82)
    s.phrase('flute', 1, [('D4', 0, 6), ('E4', 6, 2), ('F4', 8, 2), ('E4', 10, 2)], 76)
    s.phrase('flute', 2, [('D4', 0, 12)], 72, gate=0.98)
    for bar, names in enumerate([['Dm'], ['Bb', 'C'], ['Dm']]):
        for half, name in enumerate(names):
            start = bar * 12 + half * 6
            length = 12 // len(names)
            for i, key in enumerate(chord(name, 'D3')):
                s.note('harp', key, start + i * 1.5, length, 66)
            s.note('cello', chord(name, 'A1')[0], start, length, 72, gate=0.98)
            held(s, 'pad', chord(name, 'F3'), start, length, 44)
    return s


# In the manner of Clash


def jingle_victory():
    """Two bars at 152 BPM, like Clash: a quick climb, a hook over G and A, then two stabs and a held D."""
    s = Score(HANDHELD, 152, 2)
    lead = [('D5', 0, 1), ('F#5', 1, 1), ('A5', 2, 1), ('D6', 3, 3), ('C#6', 6, 1), ('B5', 7, 1),
            ('B5', 8, 2), ('D6', 10, 2), ('C#6', 12, 2), ('E6', 14, 2)]
    s.phrase('piccolo', 0, lead, 96, gate=0.8)
    s.phrase('horn', 0, lead, 100, octave=-1, gate=0.8)
    s.phrase('trumpet', 0, [(n, st, ln) for n, st, ln in lead if st >= 8], 86, octave=-1, gate=0.8)
    for start, name in ((0, 'D'), (8, 'G'), (12, 'A')):
        for i in range(0, 8 if start == 0 else 4, 2):
            s.note('pizz', chord(name, 'D2')[0] + (12 if i % 4 else 0), start + i, 1, 92)
    for i in range(0, 12, 4):
        s.note('drums', KICK, i, 1, 104)
        s.note('drums', SNARE, i + 2, 1, 88)
    for i, tom in enumerate([TOM_HIGH, TOM_HIGH, TOM_MID, TOM_LOW]):
        s.note('drums', tom, 12 + i, 1, 90 + 6 * i, jitter=False)
    # Bar 2: two stabs, then the held D.
    for start, length in ((16, 2), (19, 1)):
        held(s, 'brass', chord('D', 'D3'), start, length, 104)
        held(s, 'horn', chord('D', 'F#4'), start, length, 104)
        s.note('drums', KICK, start, 1, 110)
        s.note('timpani', 'D2', start, 1, 104)
    s.phrase('piccolo', 1, [('D6', 0, 2), ('D6', 3, 1), ('A5', 5, 1), ('D6', 6, 10)], 100, gate=0.95)
    held(s, 'trumpet', chord('D', 'A4'), 22, 10, 98)
    held(s, 'horn', chord('D', 'D4'), 22, 10, 104)
    held(s, 'brass', chord('D', 'D2') + ['D3'], 22, 10, 100)
    s.note('timpani', 'D2', 22, 4, 112)
    s.note('drums', CRASH, 22, 10, 112)
    s.note('drums', KICK, 22, 1, 116)
    return s


def jingle_defeat():
    """Two bars at 112 BPM: a muted trumpet falling by half steps, A to F sharp, then a low D thud."""
    s = Score(HANDHELD, 112, 2)
    fall = [('A4', 0, 3), ('G#4', 4, 3), ('G4', 8, 3), ('F#4', 12, 10)]
    for name, start, length in fall:
        s.note('muted', name, start, length, 100, gate=0.95)
        s.note('brass', name, start, length, 84 if start < 12 else 78, gate=0.95)
        s.note('pizz', 'D3', start, 1, 70)
    # The last note wobbling: the trombone shaking a half step under it.
    for i in range(6):
        s.note('brass', 'F4' if i % 2 else 'F#4', 13 + i, 1, 62, jitter=False)
    s.note('pizz', 'D2', 24, 4, 104)
    s.note('timpani', 'D2', 24, 6, 96)
    s.note('drums', TOM_LOW, 24, 1, 100)
    held(s, 'brass', ['D2', 'A2'], 24, 6, 70)
    return s


PIECES = {
    'horn-victory': (horn_victory, 2.5),
    'horn-defeat': (horn_defeat, 3),
    'hearth-victory': (hearth_victory, 2.5),
    'hearth-defeat': (hearth_defeat, 3),
    'jingle-victory': (jingle_victory, 2),
    'jingle-defeat': (jingle_defeat, 2),
}

if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    out = Path(sys.argv[1])
    for name in sys.argv[2:] or PIECES:
        compose, tail = PIECES[name]
        render_once(compose(), out / f'{name}.mp3', tail=tail)

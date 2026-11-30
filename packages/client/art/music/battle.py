"""The battle track, composed as a score and rendered with FluidSynth.

A looping battle theme in the manner of the old handheld monster-battle games: fast, short
four-bar phrases, a catchy hook that keeps coming back, a driving bass, and a loop of about a
minute. It is coloured like Middle-earth rather than like a chip: horns, low strings, taiko and
timpani, a fiddle, a piccolo for the whistle. D minor, with A major as the dominant.

    python3 packages/client/art/music/battle.py [out.mp3]

Writes the score as MIDI, renders it with FluidSynth and the FluidR3 General MIDI soundfont
(MIT licence), cuts one seamless pass out of the middle of three so the reverb tail of the end
rings into the start, evens the loudness to -16 LUFS and encodes an MP3 with ffmpeg. Needs
`fluidsynth`, `ffmpeg` and the soundfont (Debian and Ubuntu: `apt-get install fluidsynth
fluid-soundfont-gm ffmpeg`). Python's standard library only; the humanising is seeded, so the
same script gives the same file.
"""

import json
import random
import re
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

BPM = 152
BARS = 40
PPQ = 480
STEP = PPQ // 4  # one sixteenth
BAR = STEP * 16
RATE = 44100
SOUNDFONT = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
OUT = Path(__file__).resolve().parents[2] / 'public' / 'music' / 'battle.mp3'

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

NOTE = re.compile(r'([A-G])(#|b)?(-?\d)')
SEMITONE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def pitch(name):
    """MIDI note number of a note name such as 'D4', 'Bb3' or 'C#5' (C4 = 60)."""
    m = NOTE.fullmatch(name)
    if m is None:
        raise ValueError(name)
    letter, accidental, octave = m.groups()
    shift = {'#': 1, 'b': -1}.get(accidental, 0)
    return 12 * (int(octave) + 1) + SEMITONE[letter] + shift


class Score:
    def __init__(self, seed=7):
        self.events = []  # (tick, order, bytes): order puts note-offs before note-ons
        self.rand = random.Random(seed)

    def note(self, part, name, start, length, velocity, gate=0.9, jitter=True):
        """A note `length` sixteenths long from `start`, in sixteenths from the top."""
        channel = PARTS[part][0]
        key = pitch(name) if isinstance(name, str) else name
        on = start * STEP
        off = on + max(1, int(length * STEP * gate))
        if jitter:
            on += self.rand.randint(0, 6)
            velocity += self.rand.randint(-6, 6)
        velocity = max(1, min(127, velocity))
        self.events.append((on, 1, bytes([0x90 | channel, key, velocity])))
        self.events.append((off, 0, bytes([0x80 | channel, key, 0])))

    def phrase(self, part, bar, notes, velocity, octave=0, gate=0.9):
        """Notes as (name, start, length) in sixteenths within the bar, shifted by `octave`."""
        for name, start, length in notes:
            self.note(part, pitch(name) + 12 * octave, bar * 16 + start, length, velocity, gate)

    def midi(self):
        """The score as a type 0 standard MIDI file."""
        head = []
        tempo = round(60_000_000 / BPM)
        head.append((0, 0, b'\xff\x51\x03' + tempo.to_bytes(3, 'big')))
        for channel, program, pan, reverb in PARTS.values():
            head.append((0, 0, bytes([0xC0 | channel, program])))
            head.append((0, 0, bytes([0xB0 | channel, 10, pan])))
            head.append((0, 0, bytes([0xB0 | channel, 91, reverb])))
            head.append((0, 0, bytes([0xB0 | channel, 93, 0])))
        events = head + sorted(self.events, key=lambda e: (e[0], e[1]))
        track = bytearray()
        last = 0
        for tick, _, data in events:
            track += varlen(tick - last) + data
            last = tick
        track += varlen(0) + b'\xff\x2f\x00'
        return b'MThd' + struct.pack('>IHHH', 6, 0, 1, PPQ) + b'MTrk' + struct.pack('>I', len(track)) + track


def varlen(value):
    out = [value & 0x7F]
    value >>= 7
    while value:
        out.append(0x80 | (value & 0x7F))
        value >>= 7
    return bytes(reversed(out))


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

# Drum kit notes (General MIDI): concert bass drum, concert snare, crash, toms.
KICK, SNARE, CRASH, TOM_LOW, TOM_MID, TOM_HIGH = 35, 38, 49, 41, 45, 48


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
    score = Score()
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


def looped(score, times):
    """The score played `times` times end to end."""
    out = Score()
    length = BARS * BAR
    for n in range(times):
        out.events += [(tick + n * length, order, data) for tick, order, data in score.events]
    return out


def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def main():
    out = Path(sys.argv[1]) if len(sys.argv) > 1 else OUT
    out.parent.mkdir(parents=True, exist_ok=True)
    score = compose()
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        mid, wav, cut = tmp / 'battle.mid', tmp / 'battle.wav', tmp / 'cut.wav'
        mid.write_bytes(looped(score, 3).midi())
        run('fluidsynth', '-ni', '-q', '-g', '0.6', '-r', str(RATE),
            '-o', 'synth.reverb.room-size=0.55', '-o', 'synth.reverb.level=0.6',
            '-o', 'synth.chorus.active=0', '-F', str(wav), SOUNDFONT, str(mid))
        # One pass from the middle, cut to the sample, so the end rings on into the start.
        pass_samples = round(BARS * 4 * 60 / BPM * RATE)
        run('ffmpeg', '-y', '-i', str(wav), '-af',
            f'atrim=start_sample={pass_samples}:end_sample={2 * pass_samples},asetpts=N/SR/TB', str(cut))
        # Measure, then even the loudness to -16 LUFS in one linear gain.
        probe = subprocess.run(
            ['ffmpeg', '-i', str(cut), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
            check=True, capture_output=True, text=True).stderr
        m = json.loads(probe[probe.rindex('{'):probe.rindex('}') + 1])
        norm = (f"loudnorm=I=-16:TP=-1.5:LRA=11:linear=true:measured_I={m['input_i']}:"
                f"measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}")
        run('ffmpeg', '-y', '-i', str(cut), '-af', f'{norm},aresample={RATE}',
            '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', str(RATE), str(out))
    print(f'{out} ({pass_samples / RATE:.1f} s)')


if __name__ == '__main__':
    main()

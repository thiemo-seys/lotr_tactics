import json
import random
import re
import struct
import subprocess
import tempfile
from pathlib import Path

PPQ = 480
STEP = PPQ // 4
RATE = 44100
SOUNDFONT = '/usr/share/sounds/sf2/FluidR3_GM.sf2'
MUSIC = Path(__file__).resolve().parents[2] / 'public' / 'music'

NOTE = re.compile(r'([A-G])(#|b)?(-?\d)')
SEMITONE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}

KICK, SNARE, CRASH, TOM_LOW, TOM_MID, TOM_HIGH = 35, 38, 49, 41, 45, 48


def pitch(name):
    if isinstance(name, int):
        return name
    m = NOTE.fullmatch(name)
    if m is None:
        raise ValueError(name)
    letter, accidental, octave = m.groups()
    shift = {'#': 1, 'b': -1}.get(accidental, 0)
    return 12 * (int(octave) + 1) + SEMITONE[letter] + shift


class Score:
    def __init__(self, parts, bpm, bars, bar_steps=16, seed=7):
        self.parts = parts
        self.bpm = bpm
        self.bars = bars
        self.bar_steps = bar_steps
        self.events = []
        self.rand = random.Random(seed)

    def note(self, part, name, start, length, velocity, gate=0.9, jitter=True):
        channel = self.parts[part][0]
        key = pitch(name)
        on = round(start * STEP)
        off = on + max(1, int(length * STEP * gate))
        if jitter:
            on += self.rand.randint(0, 6)
            velocity += self.rand.randint(-6, 6)
        velocity = max(1, min(127, velocity))
        self.events.append((on, 1, bytes([0x90 | channel, key, velocity])))
        self.events.append((off, 0, bytes([0x80 | channel, key, 0])))

    def phrase(self, part, bar, notes, velocity, octave=0, gate=0.9):
        for name, start, length in notes:
            self.note(part, pitch(name) + 12 * octave, bar * self.bar_steps + start, length, velocity, gate)

    def seconds(self):
        return self.bars * self.bar_steps / 4 * 60 / self.bpm

    def midi(self, times=1):
        head = [(0, 0, b'\xff\x51\x03' + round(60_000_000 / self.bpm).to_bytes(3, 'big'))]
        for channel, program, pan, reverb in self.parts.values():
            head.append((0, 0, bytes([0xC0 | channel, program])))
            head.append((0, 0, bytes([0xB0 | channel, 10, pan])))
            head.append((0, 0, bytes([0xB0 | channel, 91, reverb])))
            head.append((0, 0, bytes([0xB0 | channel, 93, 0])))
        length = self.bars * self.bar_steps * STEP
        body = [(tick + n * length, order, data) for n in range(times) for tick, order, data in self.events]
        track = bytearray()
        last = 0
        for tick, _, data in head + sorted(body, key=lambda e: (e[0], e[1])):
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


def run(*args):
    subprocess.run(args, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)


def render(score, out, room=0.55, level=0.6):
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        mid, wav, cut = tmp / 'score.mid', tmp / 'score.wav', tmp / 'cut.wav'
        mid.write_bytes(score.midi(3))
        run('fluidsynth', '-ni', '-q', '-g', '0.6', '-r', str(RATE),
            '-o', f'synth.reverb.room-size={room}', '-o', f'synth.reverb.level={level}',
            '-o', 'synth.chorus.active=0', '-F', str(wav), SOUNDFONT, str(mid))
        samples = round(score.seconds() * RATE)
        run('ffmpeg', '-y', '-i', str(wav), '-af',
            f'atrim=start_sample={samples}:end_sample={2 * samples},asetpts=N/SR/TB', str(cut))
        probe = subprocess.run(
            ['ffmpeg', '-i', str(cut), '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
            check=True, capture_output=True, text=True).stderr
        m = json.loads(probe[probe.rindex('{'):probe.rindex('}') + 1])
        norm = (f"loudnorm=I=-16:TP=-1.5:LRA=11:linear=true:measured_I={m['input_i']}:"
                f"measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}")
        run('ffmpeg', '-y', '-i', str(cut), '-af', f'{norm},aresample={RATE}',
            '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', str(RATE), str(out))
    print(f'{out} ({score.seconds():.1f} s)')


def render_once(score, out, tail=2.5, room=0.55, level=0.6, loudness=-16):
    out = Path(out)
    out.parent.mkdir(parents=True, exist_ok=True)
    length = score.bars * score.bar_steps * STEP + round(tail * score.bpm / 60 * PPQ)
    score.events.append((length, 0, bytes([0xBF, 7, 0])))
    with tempfile.TemporaryDirectory() as tmp:
        tmp = Path(tmp)
        mid, wav, cut = tmp / 'score.mid', tmp / 'score.wav', tmp / 'cut.wav'
        mid.write_bytes(score.midi(1))
        run('fluidsynth', '-ni', '-q', '-g', '0.6', '-r', str(RATE),
            '-o', f'synth.reverb.room-size={room}', '-o', f'synth.reverb.level={level}',
            '-o', 'synth.chorus.active=0', '-F', str(wav), SOUNDFONT, str(mid))
        samples = round((score.seconds() + tail) * RATE)
        run('ffmpeg', '-y', '-i', str(wav), '-af',
            f'atrim=end_sample={samples},asetpts=N/SR/TB,afade=t=out:st={score.seconds() + tail - 0.5}:d=0.5', str(cut))
        probe = subprocess.run(
            ['ffmpeg', '-i', str(cut), '-af', f'loudnorm=I={loudness}:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'],
            check=True, capture_output=True, text=True).stderr
        m = json.loads(probe[probe.rindex('{'):probe.rindex('}') + 1])
        norm = (f"loudnorm=I={loudness}:TP=-1.5:LRA=11:linear=true:measured_I={m['input_i']}:"
                f"measured_TP={m['input_tp']}:measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}")
        run('ffmpeg', '-y', '-i', str(cut), '-af', f'{norm},aresample={RATE}',
            '-c:a', 'libmp3lame', '-b:a', '160k', '-ar', str(RATE), str(out))
    print(f'{out} ({score.seconds():.1f} s and {tail:.1f} s of tail)')


CHORD = re.compile(r'([A-G][#b]?)(m?)')


def chord(name, low):
    m = CHORD.fullmatch(name)
    if m is None:
        raise ValueError(name)
    floor = pitch(low)
    root = floor + (pitch(m[1] + '0') - floor) % 12
    return [root, root + (3 if m[2] else 4), root + 7]


def root(name, low):
    return chord(name, low)[0]

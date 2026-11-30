"""The fights' sound files (docs/sound-plan.md, Sound files).

    pnpm sfx            level the picked take of each sound into public/sfx/<id>.mp3
    pnpm sfx generate   first make the takes still missing in takes/, with ElevenLabs' Sound Effects API

The prompts are in sounds.json and the picks in picks.json. Generating needs a key for
api.elevenlabs.io: the cloud session's proxy adds it, or set ELEVENLABS_API_KEY to send it yourself.
Levelling needs ffmpeg.
"""

import json
import os
import pathlib
import re
import subprocess
import sys
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
TAKES = HERE / "takes"
OUT = HERE.parent.parent / "public" / "sfx"

# Said at the head of every prompt, so the kit sounds like one world.
STYLE = (
    "Fantasy battle sound effect for a game, grounded and realistic, recorded close and dry "
    "with a slight stone-hall reverb. A single one-shot that starts immediately. No music, no voices, no speech."
)
TAKES_PER_SOUND = 3
# Each file is levelled to this loudness, mono, with peaks held under -1 dBFS; the game sets each one's
# volume from there (SAMPLE_GAIN in src/fight-sound.ts).
LOUDNESS = -16


def sounds() -> list[dict]:
    return json.loads((HERE / "sounds.json").read_text())


def generate() -> None:
    TAKES.mkdir(exist_ok=True)
    key = os.environ.get("ELEVENLABS_API_KEY")
    for sound in sounds():
        for take in range(1, TAKES_PER_SOUND + 1):
            path = TAKES / f"{sound['id']}-{take}.mp3"
            if path.exists():
                continue
            body = json.dumps({"text": f"{STYLE} {sound['prompt']}", "duration_seconds": sound["seconds"], "prompt_influence": 0.5}).encode()
            headers = {"Content-Type": "application/json"}
            if key:
                headers["xi-api-key"] = key
            request = urllib.request.Request(
                "https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128", data=body, headers=headers, method="POST"
            )
            with urllib.request.urlopen(request, timeout=120) as response:
                path.write_bytes(response.read())
            print("made", path.name, flush=True)


def loudness(path: pathlib.Path) -> float:
    log = subprocess.run(
        ["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True
    ).stderr
    found = re.findall(r"I:\s+(-?[\d.]+) LUFS", log)
    return float(found[-1]) if found else LOUDNESS


def duration(path: pathlib.Path) -> float:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)], capture_output=True, text=True)
    return float(out.stdout)


def level() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    picks = json.loads((HERE / "picks.json").read_text())
    for sound in sounds():
        take = TAKES / f"{sound['id']}-{picks[sound['id']]}.mp3"
        # Quiet takes are raised at most 30 dB, so their noise isn't raised with them.
        gain = max(-12.0, min(LOUDNESS - loudness(take), 30.0))
        fade = max(0.0, duration(take) - 0.06)
        filters = f"volume={gain}dB,alimiter=limit=0.89:attack=1:release=30,afade=t=out:st={fade}:d=0.06"
        out = OUT / f"{sound['id']}.mp3"
        subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", str(take), "-af", filters, "-ac", "1", "-b:a", "96k", str(out)], check=True)
        print(f"{out.name}: take {picks[sound['id']]}, {gain:+.1f} dB", flush=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["generate"]:
        generate()
    elif sys.argv[1:]:
        sys.exit(__doc__)
    level()

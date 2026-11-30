# Fight sounds

The fights' sound files (`docs/game-spec.md` section 12, Sound; `docs/sound-plan.md`), made with ElevenLabs' Sound Effects and played by the play page from `packages/client/public/sfx/`. `src/fight-sound.ts` decides which file goes with what: each ability's family, Large fighters' basic attacks and deaths. The page plays a file only if it is there.

## Files here

- `sounds.json`: each sound's id, family, moment (wind-up, release or landing), prompt and length in seconds.
- `takes/`: three takes of each sound, as ElevenLabs made them.
- `picks.json`: the take each sound uses.
- `sfx.py`: `pnpm sfx` levels each pick into `public/sfx/<id>.mp3`: mono, −16 LUFS, peaks under −1 dBFS, with a short fade at the end. `pnpm sfx generate` first makes the takes still missing, so a new sound needs only a row in `sounds.json` and a pick. Levelling needs ffmpeg.

To change a pick, edit `picks.json` and run `pnpm sfx`. How loud each file plays in a fight is `SAMPLE_GAIN` in `src/fight-sound.ts`.

## Prompts

Every prompt starts with the same line, so the kit sounds like one world:

> Fantasy battle sound effect for a game, grounded and realistic, recorded close and dry with a slight stone-hall reverb. A single one-shot that starts immediately. No music, no voices, no speech.

| Sound | Family, moment | Prompt | Seconds |
|---|---|---|---|
| `bow-windup` | Bow, wind-up | A wooden longbow being drawn back, the string creaking under tension. | 0.6 |
| `bow-release` | Bow, release | A longbow string released: a sharp twang and the arrow whooshing away. | 0.6 |
| `bow-hit` | Bow, landing | An arrow striking hard into a leather and wood shield: a solid thunk. | 0.5 |
| `blade-hit` | Blade, landing | A steel sword slashing across chainmail: a sharp metallic slash. | 0.6 |
| `fire-windup` | Fire, wind-up | Flames crackling and building as a fire spell gathers, rising roar. | 0.6 |
| `fire-release` | Fire, release | A ball of fire launched: a deep whoomp of igniting air. | 0.6 |
| `fire-hit` | Fire, landing | A great fireball bursting on stone: an explosion of flame and crackling embers. | 1.2 |
| `shadow-release` | Shadow, release | A cold, ghostly rush of dark wind with a breathy hiss, eerie, no words. | 0.9 |
| `stone-hit` | Stone, landing | A heavy boulder crashing onto stone: rock cracking and debris scattering. | 1.0 |
| `troll-swing` | Large swing, and Blunt's landing for now | A huge troll's stone club smashing down onto the ground: a heavy thud, cracking stone, a low rumble. | 1.0 |
| `horn-call` | Rallying, release | A short, deep blast of an old war horn, echoing off stone walls. | 1.5 |
| `death-shatter` | Death | A small stone statue shattering into shards and crumbling to rubble. | 0.8 |

Generation settings: `prompt_influence` 0.5, MP3 at 44.1 kHz and 128 kbps. A sound costs about 20 credits a second.

## Licence

| Files | Tool and plan | Date | Notes |
|---|---|---|---|
| All takes | ElevenLabs Sound Effects, free plan | 2026-11-29 | A trial. The free plan allows personal use only; the game is not for profit and isn't shared. Generate again on a paid plan before any release. |

/* global Buffer, console, fetch, process */
// Generates the study's AAA candidate (README.md) with ElevenLabs' sound-effects API into
// <out dir>/aaa-raw, two takes of each prompt; render.mjs then evens their loudness. Its music API
// would suit better but needs a paid plan, and what the free plan makes is for non-commercial use
// only, so these takes are for listening, not for the game. The key goes in ELEVENLABS_API_KEY,
// unless a proxy adds it.
//
//   node packages/client/art/music-study/aaa.mjs <out dir>

import fs from 'node:fs';
import path from 'node:path';

const PROMPTS = {
  victory:
    'Epic cinematic orchestral victory fanfare stinger, AAA fantasy video game, full symphony orchestra, soaring french horns and trumpets in D major, choir swelling, thundering taiko and timpani hits, ends on a huge sustained triumphant chord with cymbal swell',
  defeat:
    'Dark cinematic orchestral defeat stinger, AAA fantasy video game, slow low brass and cellos descending in D minor, mournful choir, deep boom and distant war drum, a single tolling bell, fades into a cold low drone, tragic and heavy',
};
const SECONDS = 8;
const INFLUENCE = 0.65;

if (!process.argv[2]) throw new Error('usage: aaa.mjs <out dir>');
const out = path.join(path.resolve(process.argv[2]), 'aaa-raw');
fs.mkdirSync(out, { recursive: true });

for (const [name, text] of Object.entries(PROMPTS)) {
  for (const take of ['a', 'b']) {
    const response = await fetch('https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_192', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'xi-api-key': process.env.ELEVENLABS_API_KEY ?? 'from-the-proxy' },
      body: JSON.stringify({ text, duration_seconds: SECONDS, prompt_influence: INFLUENCE }),
    });
    if (!response.ok) throw new Error(`${name} ${take}: ${response.status} ${await response.text()}`);
    fs.writeFileSync(path.join(out, `${name}-${take}.mp3`), Buffer.from(await response.arrayBuffer()));
    console.log(`${name}-${take}.mp3`);
  }
}

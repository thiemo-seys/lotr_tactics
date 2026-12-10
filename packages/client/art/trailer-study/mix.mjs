/* global console, process */
// Lays the sound under a trailer study clip (README.md): the game's music from public/music and the
// effects in sfx/, each cue placed, trimmed, faded and levelled, mixed and brought to -16 LUFS, and muxed with
// the silent video capture.mjs made, into out/<clip>.mp4.
//
//   node art/trailer-study/mix.mjs <clip id>
//
// The cue times follow the clips' shots (clips/*.ts); the music's tempos are in art/music/*.py.

import path from 'node:path';
import { execFileSync } from 'node:child_process';

const STUDY = import.meta.dirname;
const OUT = path.join(STUDY, 'out');
const music = (name) => path.join(STUDY, '../../public/music', `${name}.mp3`);
const sfx = (name) => path.join(STUDY, 'sfx', `${name}.mp3`);

const clash = 60 / 152;
const gallopBar = (60 / 168) * 3;
const calmBar = (60 / 84) * 4;

/** Each clip's cues: a file, when it starts in the clip, and optionally where in the file, how long, how loud and its fades, in seconds. */
const CUES = {
  aaa: [
    { file: sfx('drone'), at: 0, volume: 1.1, fadeIn: 1, fadeOut: 2 },
    { file: sfx('horn'), at: 1.2, volume: 0.5, fadeOut: 1 },
    { file: sfx('whoosh'), at: 4.3, volume: 0.5 },
    { file: sfx('riser'), at: 5.0, volume: 0.6 },
    { file: sfx('braam'), at: 8.0, volume: 1.0 },
    { file: music('battle-clash'), at: 10.0, length: 16.0, volume: 0.7, fadeIn: 0.2, fadeOut: 0.3 },
    { file: sfx('unsheathe'), at: 10.25, volume: 0.6 },
    { file: sfx('braam'), at: 15.4, volume: 0.45 },
    ...[18.45, 19.2, 19.95, 20.7, 21.45].map((at) => ({ file: sfx('whoosh'), at, volume: 0.5 })),
    { file: sfx('riser'), at: 23.0, volume: 0.75 },
    { file: sfx('impact'), at: 26.0, volume: 1.0 },
    { file: sfx('braam'), at: 26.0, volume: 0.7 },
    { file: sfx('drone'), at: 27.5, length: 5.5, volume: 0.55, fadeIn: 1, fadeOut: 1.5 },
  ],
  hype: [
    { file: music('battle-clash'), at: 0, length: 44 * clash, volume: 0.8, fadeOut: 0.6 },
    { file: sfx('pop'), at: 0.05, volume: 0.9 },
    { file: sfx('coins'), at: 0.3, volume: 0.6 },
    { file: sfx('coins'), at: 3 * clash, volume: 0.8 },
    { file: sfx('pop'), at: 6 * clash, volume: 0.9 },
    ...[0, 1, 2, 3].map((i) => ({ file: sfx('clack'), at: 6 * clash + 0.35 + i * clash, volume: 0.8 })),
    { file: sfx('whoosh'), at: 12 * clash - 0.1, volume: 0.6 },
    { file: sfx('impact'), at: 12 * clash, length: 1.5, volume: 0.45, fadeOut: 0.5 },
    ...[18, 20, 22, 24, 26, 28].map((n) => ({ file: sfx('whoosh'), at: n * clash - 0.12, volume: 0.55 })),
    ...[18, 22, 26].map((n) => ({ file: sfx('pop'), at: n * clash, volume: 0.8 })),
    { file: sfx('braam'), at: 30 * clash, volume: 0.5 },
    { file: sfx('impact'), at: 36 * clash, volume: 0.75 },
    { file: sfx('coins'), at: 36 * clash + 0.6, volume: 0.6 },
  ],
  storybook: [
    { file: music('calm'), at: 0, length: calmBar * 6.5, volume: 0.95, fadeIn: 0.6, fadeOut: 1.4 },
    ...[1, 2, 3].map((n) => ({ file: sfx('pageturn'), at: calmBar * 1.5 * n - 0.45, volume: 0.9 })),
  ],
  diorama: [
    { file: music('battle-gallop'), at: 0, length: gallopBar * 16, volume: 0.8, fadeOut: 0.6 },
    ...[0.35, 4 * gallopBar + 0.3, 8 * gallopBar + 0.3].map((at) => ({ file: sfx('clack'), at, volume: 1.0 })),
    { file: sfx('clack'), at: 12 * gallopBar + 0.3, volume: 1.0 },
    { file: sfx('pop'), at: 12 * gallopBar + 0.32, volume: 0.6 },
  ],
  roster: [
    { file: music('battle-clash'), at: 0, from: 16 * clash * 4, length: 46 * clash, volume: 0.8, fadeIn: 0.3, fadeOut: 0.8 },
    { file: sfx('braam'), at: 0.1, volume: 0.45 },
    ...Array.from({ length: 8 }, (_, i) => [
      { file: sfx('whoosh'), at: (4 + 4 * i) * clash, volume: 0.45 },
      { file: sfx('unsheathe'), at: (4.25 + 4 * i) * clash, volume: 0.5 },
    ]).flat(),
    { file: sfx('impact'), at: 36 * clash, volume: 0.9 },
  ],
};

const id = process.argv[2];
const cues = CUES[id];
if (cues === undefined) throw new Error(`No cues for ${id}; there are ${Object.keys(CUES).join(', ')}`);
const video = path.join(OUT, `${id}.video.mp4`);
const length = (file) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
const seconds = length(video);

const inputs = [];
const parts = [];
cues.forEach((cue, i) => {
  inputs.push('-i', cue.file);
  const from = cue.from ?? 0;
  const long = Math.min(cue.length ?? Infinity, length(cue.file) - from, seconds - cue.at);
  const delay = Math.round(cue.at * 1000);
  const fades = [cue.fadeIn ? `afade=t=in:d=${cue.fadeIn}` : null, cue.fadeOut ? `afade=t=out:st=${(long - cue.fadeOut).toFixed(3)}:d=${cue.fadeOut}` : null].filter(Boolean);
  parts.push(`[${i + 1}:a]aformat=sample_rates=48000:channel_layouts=stereo,atrim=start=${from}:duration=${long.toFixed(3)},asetpts=PTS-STARTPTS,${[...fades, `volume=${cue.volume ?? 1}`].join(',')},adelay=${delay}|${delay}[a${i}]`);
});
const mix = `${cues.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cues.length}:normalize=0:dropout_transition=0,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000,apad,atrim=duration=${seconds.toFixed(3)}[mix]`;
const file = path.join(OUT, `${id}.mp4`);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, ...inputs, '-filter_complex', [...parts, mix].join(';'), '-map', '0:v', '-map', '[mix]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { stdio: 'inherit' });
console.log(`${id}: ${seconds.toFixed(1)} s with ${cues.length} cues in ${path.relative(process.cwd(), file)}`);

// The trailer study's page (README.md): picks the clip named in the URL's hash and hands
// capture.mjs a way to draw each of its frames.

import '@fontsource/cinzel/400.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cinzel/900.css';
import '@fontsource-variable/inter';
import '../../src/style.css';
import './trailer.css';
import { CLIPS } from './clips.js';
import { Director, timeline } from './engine.js';

const clip = CLIPS.find((c) => c.id === location.hash.slice(1)) ?? CLIPS[0]!;
const director = new Director(clip);

Object.assign(window, {
  trailer: {
    async load() {
      await director.load();
      const { frames, seconds } = timeline(clip);
      return { id: clip.id, fps: clip.fps, width: clip.width, height: clip.height, frames, seconds };
    },
    frame: (i: number) => director.frame(i),
  },
});

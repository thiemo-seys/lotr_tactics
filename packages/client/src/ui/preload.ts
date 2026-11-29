// Images loaded and decoded ahead of time, for the play page's loading screen (docs/game-spec.md
// section 12, Loading), so the shop's portraits and the item chips show at once in a game.

import type { Progress } from '../loading.js';

/** Starts loading and decoding images; how many have, or have failed to, so far. */
export function preloadImages(urls: readonly string[]): () => Progress {
  let done = 0;
  // Kept, so the decoded images aren't thrown away before the page shows them.
  const images = urls.map((url) => {
    const image = new Image();
    image.src = url;
    image.decode().then(
      () => done++,
      () => done++,
    );
    return image;
  });
  return () => ({ done, total: images.length });
}

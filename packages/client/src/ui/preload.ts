// Images loaded and decoded ahead of time, for the play page's loading screen (docs/game-spec.md
// section 12, Loading), so the shop's portraits and the item chips show at once in a game.

import { OPENING, loads } from '../load-queue.js';
import type { Progress } from '../loading.js';

/**
 * Queues images to load and decode at their priorities (load-queue.ts); how many of those at
 * `OPENING`, which the loading screen waits for, have loaded or failed so far.
 */
export function preloadImages(order: readonly { readonly url: string; readonly priority: number }[]): () => Progress {
  let done = 0;
  let total = 0;
  // Kept, so the decoded images aren't thrown away before the page shows them.
  const images: HTMLImageElement[] = [];
  for (const { url, priority } of order) {
    const opening = priority === OPENING;
    if (opening) total++;
    loads.add(url, priority, () => {
      const image = new Image();
      image.src = url;
      images.push(image);
      return image.decode().finally(() => {
        if (opening) done++;
      });
    });
  }
  return () => ({ done, total });
}

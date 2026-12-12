import { OPENING, loads } from '../load-queue.js';
import type { Progress } from '../loading.js';

export function preloadImages(order: readonly { readonly url: string; readonly priority: number }[]): () => Progress {
  let done = 0;
  let total = 0;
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

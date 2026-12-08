// Keeping a map of views in step with the items a frame shows (docs/viewer-spec.md section 2), as the
// scene does for its floating numbers. No Three.js or DOM, so it can be tested.

/** What draws an effect, marked with the last frame its effect was in the playback's lists (`sync`). */
export interface EffectView {
  seen: number;
}

/**
 * Removes the views of items that are gone, then adds a view for each new item. Views are marked
 * with the frame their item was last seen in, so a frame in which nothing comes or goes, as most
 * don't, allocates nothing.
 */
export function sync<K, V extends EffectView>(views: Map<K, V>, items: readonly K[], frame: number, create: (item: K) => V, remove: (view: V) => void): void {
  let kept = 0;
  for (let i = 0; i < items.length; i++) {
    const view = views.get(items[i]!);
    if (view === undefined) continue;
    view.seen = frame;
    kept++;
  }
  if (kept < views.size) {
    for (const [item, view] of views) {
      if (view.seen === frame) continue;
      remove(view);
      views.delete(item);
    }
  }
  if (kept === items.length) return;
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    if (views.has(item)) continue;
    const view = create(item);
    view.seen = frame;
    views.set(item, view);
  }
}

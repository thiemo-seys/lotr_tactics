export interface EffectView {
  seen: number;
}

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

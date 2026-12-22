import type { PageCountName, Panel } from '@lotr-tactics/server/stats';
import type { PlayFlow } from '../flow.js';
import type { FrameCap } from '../frame-cap.js';
import { PageCounter, kindOfGame, type PageMoment, type Visit } from '../page-counter.js';
import { show } from '../ui/dom.js';

const VISIT_KEY = 'lotr-tactics-visit';

const OPENED: readonly { readonly panel: Panel; readonly id: string; readonly attribute: string }[] = [
  { panel: 'compendium', id: 'compendium-open', attribute: 'aria-expanded' },
  { panel: 'recipes', id: 'recipes', attribute: 'aria-expanded' },
  { panel: 'settings', id: 'settings', attribute: 'aria-expanded' },
  { panel: 'performance', id: 'perf-stats', attribute: 'aria-pressed' },
  { panel: 'about', id: 'about', attribute: 'hidden' },
  { panel: 'other-board', id: 'viewing', attribute: 'hidden' },
];

export interface PageCountsPanel {
  add(name: PageCountName): void;
  frame(now: number, loading: boolean, flow: PlayFlow): void;
}

export function pageCounts(frameCap: FrameCap): PageCountsPanel {
  const counter = new PageCounter(__APP_VERSION__, visit());
  let collects = false;
  let game: PageMoment['game'] = null;
  void collected().then((yes) => {
    collects = yes;
    show(document.getElementById('collects')!, yes);
    if (yes) saveVisit('seen');
  });
  for (const { panel, id, attribute } of OPENED) {
    const element = document.getElementById(id)!;
    const isOpen = () => (attribute === 'hidden' ? !element.hidden : element.getAttribute(attribute) === 'true');
    let open = isOpen();
    new MutationObserver(() => {
      if (isOpen() === open) return;
      open = !open;
      if (open) counter.add(`panel:${panel}`);
    }).observe(element, { attributeFilter: [attribute] });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !collects) return;
    const counts = counter.take();
    if (counts !== null) navigator.sendBeacon('/api/counts', JSON.stringify(counts));
  });
  return {
    add: (name) => counter.add(name),
    frame(now, loading, flow) {
      game = flow.inGame ? (game ?? kindOfGame(flow.lobby?.seats ?? [], flow.state!.firstGame, flow.lobby?.practice === true)) : null;
      if (counter.frame(now, { loading, capped: frameCap.on, game }) && collects) saveVisit('played');
    },
  };
}

async function collected(): Promise<boolean> {
  try {
    const response = await fetch('/api/info');
    return response.ok && ((await response.json()) as { collects?: unknown }).collects === true;
  } catch {
    return false;
  }
}

function visit(): Visit {
  try {
    const saved = sessionStorage.getItem(VISIT_KEY);
    return { seen: saved !== null, played: saved === 'played' };
  } catch {
    return { seen: false, played: false };
  }
}

function saveVisit(state: 'seen' | 'played'): void {
  try {
    if (sessionStorage.getItem(VISIT_KEY) !== 'played') sessionStorage.setItem(VISIT_KEY, state);
  } catch {}
}

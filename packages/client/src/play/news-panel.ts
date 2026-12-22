import { menuNews, newUnits, newsDate, newsKey, versionTag, type NewsPost } from '../news.js';
import { el, icon, show } from '../ui/dom.js';
import { portraitOrEmblem } from '../ui/tip-card.js';

const KEY = 'lotr-tactics-news';

export class NewsPanel {
  private readonly posts = menuNews();
  private readonly mark = document.getElementById('news-unread') as HTMLElement;

  constructor(version: string) {
    document.getElementById('news-list')!.replaceChildren(...this.posts.map((post, i) => el('li', '', newsPost(post, version, i === 0))));
    show(document.getElementById('news-open')!, this.posts.length > 0);
    show(this.mark, this.posts.length > 0 && read() !== newsKey(this.posts[0]!));
  }

  opened(): void {
    show(this.mark, false);
    save(newsKey(this.posts[0]!));
  }
}

function newsPost(post: NewsPost, version: string, open: boolean): HTMLDetailsElement {
  const details = el(
    'details',
    'news-post',
    el(
      'summary',
      '',
      el('span', 'news-post-title', post.title),
      el(
        'span',
        'news-post-meta',
        el('time', '', newsDate(post.date)),
        post.version === undefined ? null : el('span', 'news-post-version', versionTag(post.version, version)),
      ),
    ),
    el('p', 'news-post-text', post.text),
    post.units === undefined ? null : el('ol', 'news-units', ...newUnits(post.units).map(newUnit)),
    post.points === undefined ? null : el('ul', 'news-post-points', ...post.points.map((point) => el('li', '', point))),
  );
  details.querySelector('time')!.dateTime = post.date;
  details.open = open;
  return details;
}

function newUnit(unit: ReturnType<typeof newUnits>[number]): HTMLLIElement {
  return el(
    'li',
    `new-unit cost-${unit.cost}`,
    el('span', 'new-unit-face', portraitOrEmblem(unit.id)),
    el('span', 'new-unit-text', el('span', 'new-unit-name', unit.name), el('span', 'new-unit-traits', unit.traits.join(' · '))),
    el('span', 'new-unit-cost', icon('coin'), el('span', 'hidden-label', 'Cost '), String(unit.cost)),
  );
}

function read(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function save(key: string): void {
  try {
    localStorage.setItem(KEY, key);
  } catch {}
}

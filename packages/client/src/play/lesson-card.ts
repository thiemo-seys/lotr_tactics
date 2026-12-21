import type { MatchView } from '@lotr-tactics/server';
import type { Place } from '@lotr-tactics/sim';
import { bookEntryName } from '../compendium.js';
import { FRESH_MEMORY, Lessons, STOP_CARD, restoredMemory, type LessonMemory, type MentorCard, type PagePart, type Pointer } from '../lessons.js';
import { FRESH_NUDGES, NUDGE_IDS, Nudges, restoredNudges, type NudgeMemory } from '../nudges.js';
import { MENTOR_UNIT, lessonLine, mentorName } from '../mentor.js';
import { clampFrame, dockCard, docksOf, protectedOf, type CardShape } from '../lesson-dock.js';
import type { FightScene } from '../scene.js';
import type { Box } from '../tip-place.js';
import type { Compendium } from '../ui/compendium.js';
import { el, icon, setText, show } from '../ui/dom.js';
import { portraitOrEmblem } from '../ui/tip-card.js';
import { readLayout, visibleRect } from './lesson-layout.js';
import '../styles/first-game.css';

const STORE_KEY = 'lotr-tactics-lessons';

const PARTS: Readonly<Record<PagePart, readonly string[]>> = {
  mentor: ['#mentor-open'],
  players: ['#players'],
  ready: ['#timer'],
  shop: ['#shop'],
  items: ['#items'],
  hp: ['#stat-hp'],
  'gift-offer': ['#gift-options', '#show-gifts'],
  'buy-xp': ['#buy-xp'],
  reroll: ['#reroll'],
  gold: ['#stat-gold'],
  'shop-bar': ['#shop-bar'],
  'council-options': ['#options', '#show-council'],
  'ring-option': ['#options .council-card.one-ring'],
};

const HOLDS_THE_CARD: ReadonlySet<string> = new Set(['#options']);
const FRAME_PAD = 5;
const UNIT_BOX = { side: 44, above: 96, below: 24 } as const;
const PLACE_EVERY_MS = 120;

export class LessonCard {
  private lessons: Lessons | null = null;
  private nudges: Nudges | null = null;
  private seat = '';
  private saved: LessonMemory | null = null;
  private savedNudges: NudgeMemory | null = null;
  private shownCard: MentorCard | null = null;
  private asking = false;
  private readonly gotIt = el('button', 'btn btn-primary btn-sm lesson-ok', icon('ready'), el('span', 'label', 'Got it'));
  private readonly off = el('button', 'btn btn-ghost btn-sm lesson-off', 'No more lessons');
  private readonly callButton = document.getElementById('mentor-open') as HTMLButtonElement | null;
  private drawn: MentorCard | null = null;
  private readonly card = el('aside', 'lesson');
  private readonly line = el('p', 'lesson-line');
  private readonly book = el('button', 'lesson-book');
  private readonly bookName = el('span', '');
  private readonly frames: HTMLElement[] = [];
  private readonly framed: Box = { left: 0, top: 0, right: 0, bottom: 0 };
  private readonly view = { width: 0, height: 0 };
  private readonly places: Place[] = [];
  private readonly targets: Box[] = [];
  private readonly heights = new Map<string, number>();
  private placedAt = -Infinity;
  private placedFor: MentorCard | null = null;
  private placedSize = 0;

  constructor(
    private readonly scene: FightScene,
    private readonly compendium: Compendium,
  ) {
    const name = mentorName();
    const { gotIt, off } = this;
    this.book.append(icon('book'), this.bookName);
    for (const b of [gotIt, off, this.book]) b.type = 'button';
    this.card.append(
      el('span', 'lesson-face', portraitOrEmblem(MENTOR_UNIT), el('span', 'lesson-rune', icon('mentor'))),
      el('div', 'lesson-body', el('p', 'lesson-name', name), this.line, this.book, el('div', 'lesson-actions', gotIt, off)),
    );
    this.card.setAttribute('aria-label', `${name}'s lesson`);
    this.card.setAttribute('aria-live', 'polite');
    this.card.hidden = true;
    gotIt.addEventListener('click', () => this.answer(gotIt, (lessons) => this.gotItOn(lessons)));
    off.addEventListener('click', () => this.answer(off, (lessons) => this.offOn(lessons)));
    this.callButton?.setAttribute('aria-label', `${name}'s last lesson`);
    this.callButton?.addEventListener('click', () => this.answer(this.callButton!, (lessons) => {
      this.asking = false;
      lessons.callBack();
    }));
    this.book.addEventListener('click', () => {
      if (this.drawn?.book != null) this.compendium.openAt(this.drawn.book);
    });
    document.body.append(this.card);
  }

  boxInto(out: Box): boolean {
    if (!this.card.checkVisibility({ visibilityProperty: true })) return false;
    const { left, top, right, bottom } = this.card.getBoundingClientRect();
    out.left = left;
    out.top = top;
    out.right = right;
    out.bottom = bottom;
    return true;
  }

  get nudging(): boolean {
    return this.nudges?.pulsing ?? false;
  }

  see(view: MatchView | null, seat: string, now: number): void {
    if (view === null || !view.firstGame) {
      this.lessons = null;
      this.nudges = null;
      this.asking = false;
      return;
    }
    if (this.lessons === null || this.nudges === null || seat !== this.seat) {
      this.seat = seat;
      const saved = loadMemory(seat);
      this.saved = saved?.memory ?? null;
      this.savedNudges = saved?.nudges ?? null;
      this.lessons = new Lessons(this.saved ?? FRESH_MEMORY);
      this.nudges = new Nudges(this.savedNudges ?? FRESH_NUDGES);
    }
    this.lessons.see(view);
    this.nudges.see(view, now);
    this.save();
  }

  heard(now: number): void {
    this.nudges?.heard(now);
  }

  render(hidden: boolean): void {
    const now = performance.now();
    const current = this.asking ? STOP_CARD : (this.lessons?.card ?? null);
    if (this.shownCard !== null && current === null) this.nudges?.heard(now);
    this.shownCard = current;
    this.nudges?.tick(now, current !== null, this.lessons?.remembered.off !== false);
    this.save();
    this.showCallButton(current);
    const lesson = hidden ? null : (current ?? this.nudges?.card ?? null);
    if (lesson !== this.drawn) this.draw(lesson);
    if (lesson === null) return;
    const view = this.view;
    view.width = window.innerWidth;
    view.height = window.innerHeight;
    let frames = 0;
    this.places.length = 0;
    this.targets.length = 0;
    for (const pointer of lesson.points) {
      if (pointer.kind === 'units') {
        for (const unit of pointer.units) this.places.push(unit.place);
        continue;
      }
      if (pointer.kind === 'hex') {
        this.places.push(pointer.place);
        continue;
      }
      const found = targetOf(pointer);
      if (found === null) continue;
      this.frame(frames++, clampFrame(found.rect, FRAME_PAD, view, this.framed));
      if (!HOLDS_THE_CARD.has(found.selector)) this.targets.push(found.rect);
    }
    for (let i = frames; i < this.frames.length; i++) this.frames[i]!.hidden = true;
    this.scene.mentorRing.show(this.places);
    this.place(lesson, view);
  }

  private gotItOn(lessons: Lessons): void {
    if (this.asking) this.asking = false;
    else if (isNudge(this.drawn)) this.nudges?.dismiss();
    else lessons.gotIt();
  }

  private offOn(lessons: Lessons): void {
    if (this.asking) lessons.stop();
    this.asking = !this.asking;
  }

  private showCallButton(card: MentorCard | null): void {
    const button = this.callButton;
    if (button === null) return;
    show(button, this.lessons !== null && this.lessons.canCallBack);
    const open = card !== null && card === this.lessons?.card && this.lessons.current === null;
    if (button.getAttribute('aria-pressed') !== String(open)) button.setAttribute('aria-pressed', String(open));
  }

  private answer(button: HTMLButtonElement, act: (lessons: Lessons) => void): void {
    button.blur();
    if (this.lessons === null) return;
    act(this.lessons);
    this.save();
  }

  private draw(lesson: MentorCard | null): void {
    this.drawn = lesson;
    this.card.hidden = lesson === null;
    if (lesson === null) {
      for (const frame of this.frames) frame.hidden = true;
      this.scene.mentorRing.show([]);
      return;
    }
    this.card.dataset.lesson = lesson.id;
    const asking = lesson.id === 'stop';
    setText(this.gotIt.querySelector('.label')!, asking ? 'Keep lessons' : 'Got it');
    setText(this.off, asking ? 'Carry on alone' : 'No more lessons');
    this.heights.clear();
    setText(this.line, lessonLine(lesson.id, lesson.subject));
    show(this.book, lesson.book !== null);
    if (lesson.book !== null) {
      const entry = bookEntryName(lesson.book);
      setText(this.bookName, `Compendium › ${entry}`);
      this.book.setAttribute('aria-label', `Open the Compendium at ${entry}`);
    }
  }

  private frame(i: number, box: Box): void {
    let frame = this.frames[i];
    if (frame === undefined) {
      frame = el('div', 'mentor-frame', el('span', 'lesson-rune', icon('mentor')));
      frame.setAttribute('aria-hidden', 'true');
      document.body.append(frame);
      this.frames.push(frame);
    }
    frame.hidden = false;
    const width = `${Math.round(box.right - box.left)}px`;
    const height = `${Math.round(box.bottom - box.top)}px`;
    const transform = `translate(${Math.round(box.left)}px, ${Math.round(box.top)}px)`;
    if (frame.style.width !== width) frame.style.width = width;
    if (frame.style.height !== height) frame.style.height = height;
    if (frame.style.transform !== transform) frame.style.transform = transform;
  }

  private unitBox(place: Place): Box {
    const at = this.scene.placeOnScreen(place);
    return { left: at.x - UNIT_BOX.side, right: at.x + UNIT_BOX.side, top: at.y - UNIT_BOX.above, bottom: at.y + UNIT_BOX.below };
  }

  private place(lesson: MentorCard, view: { width: number; height: number }): void {
    const now = performance.now();
    const size = view.width * 100000 + view.height;
    if (lesson === this.placedFor && size === this.placedSize && now - this.placedAt < PLACE_EVERY_MS) return;
    if (size !== this.placedSize) this.heights.clear();
    this.placedFor = lesson;
    this.placedSize = size;
    this.placedAt = now;
    for (const place of this.places) this.targets.push(this.unitBox(place));
    const page = readLayout(this.scene, this.targets);
    const target = this.targets[0] ?? null;
    const docked = dockCard(docksOf(page), (shape, width) => this.heightOf(shape, width), protectedOf(page), view, target);
    this.shape(docked.shape, docked.width);
    const transform = `translate(${docked.left}px, ${docked.top}px)`;
    if (this.card.style.transform !== transform) this.card.style.transform = transform;
  }

  private heightOf(shape: CardShape, width: number): number {
    const key = `${shape}:${width}`;
    let height = this.heights.get(key);
    if (height === undefined) {
      this.shape(shape, width);
      height = this.card.offsetHeight;
      this.heights.set(key, height);
    }
    return height;
  }

  private shape(shape: CardShape, width: number): void {
    if (this.card.dataset.shape !== shape) this.card.dataset.shape = shape;
    const px = `${width}px`;
    if (this.card.style.width !== px) this.card.style.width = px;
  }

  private save(): void {
    const memory = this.lessons?.remembered ?? null;
    const nudges = this.nudges?.remembered ?? null;
    if (memory === null || nudges === null || (memory === this.saved && nudges === this.savedNudges)) return;
    this.saved = memory;
    this.savedNudges = nudges;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ seat: this.seat, memory, nudges }));
    } catch {}
  }
}

function targetOf(pointer: Exclude<Pointer, { kind: 'units' | 'hex' }>): { selector: string; rect: Box } | null {
  const selectors = pointer.kind === 'trait' ? [`#traits .trait-row[data-trait="${pointer.trait}"]`] : pointer.kind === 'seal' ? [`#council-order .seal-seat[data-seat="${pointer.seat}"] .seal`] : PARTS[pointer.part];
  for (const selector of selectors) {
    const element = document.querySelector(selector);
    const rect = element === null ? null : visibleRect(element);
    if (rect !== null) return { selector, rect };
  }
  return null;
}

function isNudge(card: MentorCard | null): boolean {
  return card !== null && (NUDGE_IDS as readonly string[]).includes(card.id);
}

function loadMemory(seat: string): { memory: LessonMemory; nudges: NudgeMemory | null } | null {
  try {
    const text = sessionStorage.getItem(STORE_KEY);
    const saved = text === null ? null : (JSON.parse(text) as { seat?: unknown; memory?: unknown; nudges?: unknown });
    const memory = saved !== null && saved.seat === seat ? restoredMemory(saved.memory) : null;
    return memory === null ? null : { memory, nudges: restoredNudges(saved!.nudges) };
  } catch {
    return null;
  }
}

import type { MatchView } from '@lotr-tactics/server';
import type { Place } from '@lotr-tactics/sim';
import { bookEntryName } from '../compendium.js';
import { FRESH_MEMORY, Lessons, restoredMemory, type Lesson, type LessonMemory, type PagePart, type PointedUnit, type Pointer } from '../lessons.js';
import { MENTOR_UNIT, lessonLine, mentorName } from '../mentor.js';
import type { FightScene } from '../scene.js';
import { placeTip, type Box } from '../tip-place.js';
import type { Compendium } from '../ui/compendium.js';
import { el, icon, setText, show } from '../ui/dom.js';
import { portraitOrEmblem } from '../ui/tip-card.js';
import '../styles/first-game.css';

const STORE_KEY = 'lotr-tactics-lessons';

const PARTS: Readonly<Record<PagePart, string>> = {
  ready: '#timer',
  'board-count': '#stat-board',
  shop: '#shop',
  items: '#items',
  hp: '#stat-hp',
  'gift-offer': '#gift-options',
  'buy-xp': '#buy-xp',
  gold: '#stat-gold',
  'shop-bar': '#shop-bar',
  'council-options': '#options',
  'ring-option': '#options .council-card.one-ring',
};

const FRAME_PAD = 5;
const UNIT_BOX = { side: 44, above: 96, below: 24 } as const;
const BOARD_GAP = 12;
const FILLS_SCREEN = 0.5;

export class LessonCard {
  private lessons: Lessons | null = null;
  private seat = '';
  private saved: LessonMemory | null = null;
  private drawn: Lesson | null = null;
  private readonly card = el('aside', 'lesson');
  private readonly line = el('p', 'lesson-line');
  private readonly book = el('button', 'lesson-book');
  private readonly bookName = el('span', '');
  private readonly frames: HTMLElement[] = [];
  private readonly anchor: Box = { left: 0, top: 0, right: 0, bottom: 0 };
  private readonly places: Place[] = [];
  private readonly tiles = document.getElementById('stat-level')!;

  constructor(
    private readonly scene: FightScene,
    private readonly compendium: Compendium,
  ) {
    const name = mentorName();
    const gotIt = el('button', 'btn btn-primary btn-sm lesson-ok', icon('ready'), 'Got it');
    const off = el('button', 'btn btn-ghost btn-sm lesson-off', 'No more lessons');
    this.book.append(icon('book'), this.bookName);
    for (const b of [gotIt, off, this.book]) b.type = 'button';
    this.card.append(
      el('span', 'lesson-face', portraitOrEmblem(MENTOR_UNIT), el('span', 'lesson-rune', icon('mentor'))),
      el('div', 'lesson-body', el('p', 'lesson-name', name), this.line, this.book, el('div', 'lesson-actions', gotIt, off)),
    );
    this.card.setAttribute('aria-label', `${name}'s lesson`);
    this.card.setAttribute('aria-live', 'polite');
    this.card.hidden = true;
    gotIt.addEventListener('click', () => this.answer(gotIt, (lessons) => lessons.gotIt()));
    off.addEventListener('click', () => this.answer(off, (lessons) => lessons.stop()));
    this.book.addEventListener('click', () => {
      if (this.drawn?.book != null) this.compendium.openAt(this.drawn.book);
    });
    document.body.append(this.card);
  }

  see(view: MatchView | null, seat: string): void {
    if (view === null || !view.firstGame) {
      this.lessons = null;
      return;
    }
    if (this.lessons === null || seat !== this.seat) {
      this.seat = seat;
      this.saved = loadMemory(seat);
      this.lessons = new Lessons(this.saved ?? FRESH_MEMORY);
    }
    this.lessons.see(view);
    this.save();
  }

  render(hidden: boolean): void {
    const lesson = hidden ? null : (this.lessons?.current ?? null);
    if (lesson !== this.drawn) this.draw(lesson);
    if (lesson === null) return;
    let frames = 0;
    let anchored = false;
    this.places.length = 0;
    for (const pointer of lesson.points) {
      if (pointer.kind === 'units') {
        for (const unit of pointer.units) this.places.push(unit.place);
        if (!anchored) anchored = this.unitsBox(pointer.units);
        continue;
      }
      const target = document.querySelector(selectorOf(pointer));
      const rect = target === null || target.getClientRects().length === 0 ? null : target.getBoundingClientRect();
      if (rect === null || rect.width === 0) continue;
      this.frame(frames++, rect);
      if (!anchored) {
        this.anchor.left = rect.left - FRAME_PAD;
        this.anchor.top = rect.top - FRAME_PAD;
        this.anchor.right = rect.right + FRAME_PAD;
        this.anchor.bottom = rect.bottom + FRAME_PAD;
        anchored = true;
      }
    }
    for (let i = frames; i < this.frames.length; i++) this.frames[i]!.hidden = true;
    this.scene.mentorRing.show(this.places);
    this.place(anchored);
  }

  private answer(button: HTMLButtonElement, act: (lessons: Lessons) => void): void {
    button.blur();
    if (this.lessons === null) return;
    act(this.lessons);
    this.save();
  }

  private draw(lesson: Lesson | null): void {
    this.drawn = lesson;
    this.card.hidden = lesson === null;
    if (lesson === null) {
      for (const frame of this.frames) frame.hidden = true;
      this.scene.mentorRing.show([]);
      return;
    }
    this.card.dataset.lesson = lesson.id;
    setText(this.line, lessonLine(lesson.id, lesson.subject));
    show(this.book, lesson.book !== null);
    if (lesson.book !== null) {
      const entry = bookEntryName(lesson.book);
      setText(this.bookName, `Compendium › ${entry}`);
      this.book.setAttribute('aria-label', `Open the Compendium at ${entry}`);
    }
  }

  private frame(i: number, rect: DOMRect): void {
    let frame = this.frames[i];
    if (frame === undefined) {
      frame = el('div', 'mentor-frame', el('span', 'lesson-rune', icon('mentor')));
      frame.setAttribute('aria-hidden', 'true');
      document.body.append(frame);
      this.frames.push(frame);
    }
    frame.hidden = false;
    const width = `${Math.round(rect.width + 2 * FRAME_PAD)}px`;
    const height = `${Math.round(rect.height + 2 * FRAME_PAD)}px`;
    const transform = `translate(${Math.round(rect.left - FRAME_PAD)}px, ${Math.round(rect.top - FRAME_PAD)}px)`;
    if (frame.style.width !== width) frame.style.width = width;
    if (frame.style.height !== height) frame.style.height = height;
    if (frame.style.transform !== transform) frame.style.transform = transform;
  }

  private unitsBox(units: readonly PointedUnit[]): boolean {
    if (units.length === 0) return false;
    const a = this.anchor;
    a.left = a.top = Infinity;
    a.right = a.bottom = -Infinity;
    for (const unit of units) {
      const at = this.scene.placeOnScreen(unit.place);
      a.left = Math.min(a.left, at.x - UNIT_BOX.side);
      a.right = Math.max(a.right, at.x + UNIT_BOX.side);
      a.top = Math.min(a.top, at.y - UNIT_BOX.above);
      a.bottom = Math.max(a.bottom, at.y + UNIT_BOX.below);
    }
    return true;
  }

  private place(anchored: boolean): void {
    const tiles = this.tiles.getClientRects()[0];
    if (anchored && tiles !== undefined) this.anchor.top = Math.min(this.anchor.top, tiles.top);
    const { width, height } = this.card.getBoundingClientRect();
    const view = { width: window.innerWidth, height: window.innerHeight };
    const a = this.anchor;
    const inside = anchored && a.bottom - a.top > view.height * FILLS_SCREEN;
    const at = inside ? { left: a.right - width - BOARD_GAP, top: a.bottom - height - BOARD_GAP } : anchored ? placeTip(a, { width, height }, view) : boardCorner();
    const transform = `translate(${Math.round(at.left)}px, ${Math.round(at.top)}px)`;
    if (this.card.style.transform !== transform) this.card.style.transform = transform;
  }

  private save(): void {
    const memory = this.lessons?.remembered ?? null;
    if (memory === null || memory === this.saved) return;
    this.saved = memory;
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify({ seat: this.seat, memory }));
    } catch {}
  }
}

function selectorOf(pointer: Exclude<Pointer, { kind: 'units' }>): string {
  return pointer.kind === 'trait' ? `#traits .trait-row[data-trait="${pointer.trait}"]` : PARTS[pointer.part];
}

function boardCorner(): { left: number; top: number } {
  const board = document.getElementById('view')!.getBoundingClientRect();
  const traits = document.getElementById('traits')!;
  const left = traits.hidden ? board.left : traits.getBoundingClientRect().right;
  return { left: left + BOARD_GAP, top: board.top + BOARD_GAP };
}

function loadMemory(seat: string): LessonMemory | null {
  try {
    const text = sessionStorage.getItem(STORE_KEY);
    const saved = text === null ? null : (JSON.parse(text) as { seat?: unknown; memory?: unknown });
    return saved !== null && saved.seat === seat ? restoredMemory(saved.memory) : null;
  } catch {
    return null;
  }
}

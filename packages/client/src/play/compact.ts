// The play page's shape on phones and tablets (docs/game-spec.md section 12, Phones and tablets):
// the cover asking for landscape while the page is taller than wide, and the compact layout while it
// is at most 500 CSS pixels tall, which screen.ts decides. The compact layout folds the overlay up:
// it moves the traits and items into a column down the left edge, the level, gold and timer into
// the bottom strip with the shop's buttons, and Lock into the shop's drawer, and puts them back for
// the desktop layout. Its sizes are the compact values of style.css's tokens. It also frames the
// camera's start for the room the overlay leaves the board, which the `#room` element measures.

import type { Room } from '../look.js';
import type { FightScene } from '../scene.js';
import { isTouchDevice, screenShape, type ScreenShape } from '../screen.js';
import { show, toggle } from '../ui/dom.js';

const element = (id: string) => document.getElementById(id) as HTMLElement;

/** An element the compact layout moves, where it goes there, and a marker where it lives otherwise. */
interface Move {
  readonly element: HTMLElement;
  readonly to: HTMLElement;
  readonly first: boolean;
  readonly home: Comment;
}

export class ScreenLayout {
  shape: ScreenShape = { portrait: false, compact: false };
  /** Whether the device's main pointer is a finger, which shows no keys and caps the frame rate unless chosen. */
  readonly touchDevice: boolean;
  private readonly moves: Move[];
  private readonly cover = element('portrait-cover');
  private readonly room = element('room');
  private readonly view = element('view');

  constructor(private readonly scene: FightScene) {
    const media = (query: string) => window.matchMedia(query).matches;
    this.touchDevice = isTouchDevice({ hover: media('(hover: hover)'), coarse: media('(pointer: coarse)') });
    toggle(document.body, 'touch-device', this.touchDevice);
    const shopBar = element('shop-bar');
    const move = (moved: HTMLElement, to: HTMLElement, first = false): Move => {
      const home = document.createComment(moved.id || moved.className);
      moved.before(home);
      return { element: moved, to, first, home };
    };
    this.moves = [
      move(element('traits'), element('left-col')),
      move(shopBar.querySelector<HTMLElement>('.tray')!, element('left-col')),
      move(element('player-bar'), shopBar, true),
      move(element('lock'), element('shop-drawer')),
    ];
    const update = () => this.update();
    window.addEventListener('resize', update);
    window.visualViewport?.addEventListener('resize', update);
    screen.orientation?.addEventListener('change', update);
    this.update();
  }

  /** Follows the page's size: the cover, the layout, and the room the camera's start is framed for. */
  update(): void {
    const shape = screenShape(window.innerWidth, window.innerHeight);
    if (shape.compact !== this.shape.compact) {
      for (const { element: moved, to, first, home } of this.moves) {
        if (shape.compact) {
          if (first) to.prepend(moved);
          else to.append(moved);
        } else home.after(moved);
      }
    }
    this.shape = shape;
    toggle(document.body, 'compact', shape.compact);
    toggle(document.body, 'portrait', shape.portrait);
    show(this.cover, shape.portrait);
    this.scene.frameRoom(shape.compact ? this.measureRoom() : null);
  }

  /** The room the compact layout's overlay leaves the board, in from each edge of the view. */
  private measureRoom(): Room {
    const view = this.view.getBoundingClientRect();
    const room = this.room.getBoundingClientRect();
    return { left: room.left - view.left, right: view.right - room.right, top: room.top - view.top, bottom: view.bottom - room.bottom };
  }
}

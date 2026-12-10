// See the board (docs/game-spec.md section 12, Keys): an overlay over the board, the Council or the
// Gift offer, that the person can put away to see the board behind it, and bring back, by its
// buttons or the B key. No DOM, so it can be tested.

/**
 * Whether an overlay is put away. What it shows is named by a key: it stays away while the key is
 * the same, even while it isn't up, and comes back once the key changes.
 */
export class SeeBoard {
  /** The key the person put it away at, or null. */
  private away: string | null = null;
  /** The key it showed at the last frame, or null if it wasn't up. */
  private up: string | null = null;

  /** Each frame: the key of what the overlay shows, or null while it isn't up. Whether it is put away. */
  update(key: string | null): boolean {
    this.up = key;
    // Something new on it brings it back for good, so going back to what it showed doesn't hide it.
    if (key !== null && key !== this.away) this.away = null;
    return key !== null && this.away === key;
  }

  /** Forgets it was put away, when a game ends, so the next game's overlays open shown even where their keys repeat. */
  reset(): void {
    this.away = null;
    this.up = null;
  }

  /** Puts the overlay away, or brings it back. False when it isn't up, so there is nothing to do. */
  toggle(): boolean {
    if (this.up === null) return false;
    this.away = this.away === this.up ? null : this.up;
    return true;
  }
}

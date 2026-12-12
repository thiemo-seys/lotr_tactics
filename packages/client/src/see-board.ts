export class SeeBoard {
  private away: string | null = null;
  private up: string | null = null;

  update(key: string | null): boolean {
    this.up = key;
    if (key !== null && key !== this.away) this.away = null;
    return key !== null && this.away === key;
  }

  reset(): void {
    this.away = null;
    this.up = null;
  }

  toggle(): boolean {
    if (this.up === null) return false;
    this.away = this.away === this.up ? null : this.up;
    return true;
  }
}

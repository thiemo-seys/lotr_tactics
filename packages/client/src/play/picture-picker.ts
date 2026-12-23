import { PICTURES } from '@lotr-tactics/server';
import { pictureName } from '../pictures.js';
import { el, icon, setText } from '../ui/dom.js';
import { picture } from '../ui/picture.js';
import type { AccountPanel } from './account.js';

export class PicturePicker {
  private readonly dialog = document.getElementById('pictures') as HTMLDialogElement;
  private readonly problem = document.getElementById('picture-problem') as HTMLElement;
  private readonly choices = PICTURES.map((id) => {
    const button = el('button', 'picture-choice', picture(id), el('span', 'picture-tick', icon('ready')));
    button.type = 'button';
    button.setAttribute('aria-label', pictureName(id));
    button.addEventListener('click', () => this.choose(id));
    return { id, button };
  });
  private saving: Promise<void> = Promise.resolve();
  private unsaved: { readonly id: string } | null = null;

  constructor(private readonly account: AccountPanel) {
    document.getElementById('picture-list')!.replaceChildren(...this.choices.map(({ button }) => button));
    document.getElementById('change-picture')!.addEventListener('click', () => this.open());
    document.getElementById('pictures-close')!.addEventListener('click', () => this.dialog.close());
    this.dialog.addEventListener('click', (event) => {
      if (event.target === this.dialog) this.dialog.close();
    });
    this.dialog.addEventListener('close', () => document.getElementById('profile-open')!.focus());
  }

  private open(): void {
    const chosen = this.unsaved?.id ?? this.account.picture;
    setText(this.problem, '');
    this.mark(chosen);
    this.dialog.showModal();
    this.choices.find(({ id }) => id === chosen)?.button.focus();
  }

  private choose(id: string): void {
    const choice = { id };
    this.unsaved = choice;
    this.mark(id);
    this.saving = this.saving.then(async () => {
      const problem = await this.account.choosePicture(id);
      if (this.unsaved !== choice) return;
      this.unsaved = null;
      setText(this.problem, problem ?? '');
      this.mark(this.account.picture);
    });
  }

  private mark(chosen: string | null): void {
    for (const { id, button } of this.choices) button.setAttribute('aria-pressed', String(id === chosen));
  }
}

// The name the person plays under, remembered in the browser for the menu's name field
// (docs/game-spec.md section 12).

const KEY = 'lotr-tactics-name';

/** Fills `input` with the name last used, and remembers each change to it. */
export function rememberName(input: HTMLInputElement): void {
  input.value = read();
  input.addEventListener('change', () => save(input.value));
}

function read(): string {
  try {
    return localStorage.getItem(KEY) ?? '';
  } catch {
    return '';
  }
}

function save(name: string): void {
  try {
    localStorage.setItem(KEY, name);
  } catch {
    // The name just isn't remembered.
  }
}

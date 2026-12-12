const KEY = 'lotr-tactics-name';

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
  } catch {}
}

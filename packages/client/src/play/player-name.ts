const KEY = 'lotr-tactics-name';

export function rememberName(inputs: readonly HTMLInputElement[]): void {
  const name = read();
  for (const input of inputs) {
    input.value = name;
    input.addEventListener('input', () => {
      for (const other of inputs) if (other !== input) other.value = input.value;
    });
    input.addEventListener('change', () => save(input.value));
  }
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

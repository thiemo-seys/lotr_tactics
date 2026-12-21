import type { SoundSystem } from '../audio.js';
import type { IconName } from '../icons.js';
import { BATTLE_MUSIC, SETTINGS_VERSION, readSettings, soundLevel, withVolume, type SoundLevel, type SoundSettings, type Volume } from '../sound.js';
import { el, icon } from './dom.js';

const KEY = 'lotr-tactics-sound';

const LEVEL_ICONS: Readonly<Record<SoundLevel, IconName>> = { muted: 'muted', off: 'sound-off', low: 'sound-low', high: 'sound' };

export function soundControls(button: HTMLElement, quick: HTMLElement, page: HTMLElement, system: SoundSystem): void {
  let settings = read();
  system.set(settings);

  const quickMaster = slider('master', 'Master');
  const sliders = [quickMaster, slider('master', 'Master'), slider('music', 'Music'), slider('effects', 'Effects')];
  quick.replaceChildren(quickMaster.number, quickMaster.input);
  const fields = sliders.slice(1).map(({ volume, label, input, number }) =>
    el('label', 'sound-field', icon(volume === 'master' ? 'sound' : volume === 'music' ? 'music' : 'pvp'), el('span', '', label), input, number),
  );
  const choices = BATTLE_MUSIC.map(({ id, name }) => {
    const choice = el('button', 'sound-option', name);
    choice.type = 'button';
    choice.addEventListener('click', (event) => {
      change({ battle: id });
      if (event.detail > 0) choice.blur();
    });
    return { id, choice };
  });
  const battle = el('div', 'sound-field sound-choice', el('span', '', 'Battle music'), el('div', 'sound-options', ...choices.map((c) => c.choice)));
  battle.setAttribute('role', 'group');
  battle.setAttribute('aria-label', 'Battle music');
  page.replaceChildren(...fields, battle);

  let level: SoundLevel | null = null;
  const show = () => {
    const now = soundLevel(settings);
    if (now !== level) button.replaceChildren(icon(LEVEL_ICONS[now]));
    level = now;
    button.setAttribute('aria-label', settings.muted ? 'Unmute' : 'Mute');
    for (const part of [quick, page]) part.classList.toggle('is-muted', settings.muted);
    for (const { volume, input, number } of sliders) {
      input.value = String(settings[volume]);
      input.style.setProperty('--value', input.value);
      number.textContent = input.value;
    }
    for (const { id, choice } of choices) choice.setAttribute('aria-pressed', String(id === settings.battle));
  };
  const change = (next: Partial<SoundSettings>, keep = true) => {
    settings = { ...settings, ...next };
    system.set(settings);
    show();
    if (keep) save(settings);
  };
  show();

  button.addEventListener('click', (event) => {
    change({ muted: !settings.muted });
    if (event.detail > 0) button.blur();
  });
  for (const { volume, input } of sliders) {
    input.addEventListener('input', () => change(withVolume(settings, volume, input.valueAsNumber), false));
    input.addEventListener('change', () => save(settings));
  }
}

function slider(volume: Volume, label: string) {
  const input = el('input', 'sound-slider');
  input.type = 'range';
  input.min = '0';
  input.max = '100';
  input.step = '1';
  input.setAttribute('aria-label', `${label} volume`);
  return { volume, label, input, number: el('span', 'sound-value') };
}

function read(): SoundSettings {
  try {
    return readSettings(localStorage.getItem(KEY));
  } catch {
    return readSettings(null);
  }
}

function save(settings: SoundSettings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...settings, version: SETTINGS_VERSION }));
  } catch {}
}

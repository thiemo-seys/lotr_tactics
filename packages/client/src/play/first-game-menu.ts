import { FirstGameQuestion, type AnswerStore } from '../first-game.js';
import { mentorName } from '../mentor.js';
import { setText } from '../ui/dom.js';
import '../styles/first-game.css';

const TEST_START_KEY = 'lotr-tactics-test-start';

export function firstGameMenu(start: (firstGame: boolean) => void): FirstGameQuestion {
  const question = new FirstGameQuestion(localStore());
  const dialog = document.getElementById('first-game') as HTMLDialogElement;
  setText(dialog.querySelector('.first-game-text')!, `No timers, gentler bots, and ${mentorName()}'s lessons as you play.`);
  const choose = (firstGame: boolean) => {
    if (!firstGame) question.answer();
    dialog.close();
    start(firstGame);
  };
  document.getElementById('play-bots')!.addEventListener('click', () => {
    if (question.asks) dialog.showModal();
    else start(false);
  });
  document.getElementById('learn')!.addEventListener('click', () => start(true));
  document.getElementById('first-learn')!.addEventListener('click', () => choose(true));
  document.getElementById('first-normal')!.addEventListener('click', () => choose(false));
  return question;
}

function localStore(): AnswerStore | null {
  try {
    const storage = localStorage;
    const probe = `${TEST_START_KEY}-probe`;
    storage.setItem(probe, '1');
    storage.removeItem(probe);
    return { get: (key) => storage.getItem(key), set: (key, value) => storage.setItem(key, value) };
  } catch {
    return null;
  }
}

export function rememberTestStart(on: boolean): void {
  try {
    if (on) sessionStorage.setItem(TEST_START_KEY, '1');
    else sessionStorage.removeItem(TEST_START_KEY);
  } catch {}
}

export function wasTestStart(): boolean {
  try {
    return sessionStorage.getItem(TEST_START_KEY) !== null;
  } catch {
    return false;
  }
}

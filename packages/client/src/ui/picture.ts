import { pictureArt } from '../pictures.js';
import { el, icon } from './dom.js';
import '../styles/picture.css';

const LIGHT = 'radial-gradient(circle at 50% 35%, #a88a5c, #3a2a1b)';

export function setPicture(frame: HTMLElement, id: string | null): void {
  const shown = id ?? '';
  if (frame.dataset.picture === shown) return;
  frame.dataset.picture = shown;
  const art = pictureArt(id);
  frame.classList.toggle('blank', art === null);
  frame.style.background = art === null ? '' : `url("${art.url}") ${art.position} / ${art.size} no-repeat, ${LIGHT}`;
  frame.replaceChildren(...(art === null ? [icon('person')] : []));
}

export function picture(id: string | null): HTMLElement {
  const frame = el('span', 'picture');
  frame.setAttribute('aria-hidden', 'true');
  setPicture(frame, id);
  return frame;
}

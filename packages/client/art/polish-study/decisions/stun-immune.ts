// Stun immunity: a stub, to be written.

import { decision } from '../decision.js';

export default decision<null, 'a' | 'b'>({
  id: 'stun-immune',
  title: 'Stun immunity',
  today: 'To come.',
  scene: 'To come.',
  units: {
    a: { unit: 'ugluk', team: 'B', col: 3, row: 4 },
    b: { unit: 'beregond', team: 'A', col: 3, row: 3 },
  },
  duration: 3,
  base: () => null,
  current: { id: 'today', name: 'Today', blurb: 'The game as it is.', build() {} },
  options: [
    { id: 'stub-1', name: 'Option 1', blurb: 'To come.', build() {} },
    { id: 'stub-2', name: 'Option 2', blurb: 'To come.', build() {} },
    { id: 'stub-3', name: 'Option 3', blurb: 'To come.', build() {} },
    { id: 'stub-4', name: 'Option 4', blurb: 'To come.', build() {} },
    { id: 'stub-5', name: 'Option 5', blurb: 'To come.', build() {} },
  ],
});

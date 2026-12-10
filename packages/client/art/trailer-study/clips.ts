// The trailer study's clips (README.md), one style each.

import { AAA } from './clips/aaa.js';
import { DIORAMA } from './clips/diorama.js';
import { HYPE } from './clips/hype.js';
import { ROSTER } from './clips/roster.js';
import { STORYBOOK } from './clips/storybook.js';
import type { Clip } from './engine.js';

export const CLIPS: readonly Clip[] = [AAA, HYPE, STORYBOOK, DIORAMA, ROSTER];

import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

// The sim must give identical results in every JavaScript engine (docs/sim-spec.md section 4).
// These are the only Math functions it may use; the others can differ between engines.
const ALLOWED_MATH = ['floor', 'ceil', 'round', 'trunc', 'min', 'max', 'abs', 'sqrt', 'imul'];
const WHY = 'the sim must be deterministic (docs/sim-spec.md section 4)';
// The server's game code is also imported by the client (docs/server-spec.md section 3).
const BROWSER_SAFE = 'the client imports it too; only server.ts and main.ts may use Node (docs/server-spec.md section 3)';

// The client keeps its logic out of the modules that draw or use the page, so that logic runs in
// Node and is tested (docs/viewer-spec.md section 2). Only the modules listed here may import Three.js
// or use the DOM and the browser's globals; every other module in packages/client/src, a new one
// included, may not. A module goes on a list only because drawing or the page is its job, with the
// reason beside it unless the list's own comment gives it. Type-only uses, such as `el: HTMLElement`
// in a signature or `import type` from three, are allowed, since nothing of them is left at runtime.
const CLIENT = 'packages/client/src';
const BOUNDARY = 'keep logic without Three.js or the DOM in a module of its own (docs/viewer-spec.md section 2; the allow-lists are in eslint.config.js)';
// The modules that draw with Three.js: fx-tethers.ts, fx-graces.ts and fx-poisons.ts draw roster slice
// B's, C's and D's marks, fx-shields.ts the shields' aegis, fx-heals.ts an ability's heals,
// fx-lifesteal.ts lifesteal, fx-auras.ts the auras of buffs, slows and reductions, fx-horns.ts horns,
// fx-strikes.ts signature strikes, fx-bolts.ts spell bolts, fx-unseen.ts what is round a unit that
// can't be targeted fx-iron.ts what is round one immune to stuns and fx-eruption.ts a summon's column
// of fire, as parts of fx.ts's FxView; ambient.ts, ambient-layers.ts and ambient-lava.ts draw an
// arena's ambience as parts of arena.ts's ArenaStage; sigils.ts draws the trait highlight,
// aura-skins.ts the auras' skins over the models, iron-skins.ts the iron skin of a unit immune to
// stuns and unseen-skins.ts the ghosts of one that can't be targeted, as parts of scene.ts's
// FightScene; warm-up.ts draws the effects' pieces once, unseen, ahead of the first real ones.
const THREE_MODULES = ['sigils.ts', 'ambient.ts', 'ambient-layers.ts', 'ambient-lava.ts', 'animator.ts', 'arena.ts', 'fx.ts', 'fx-parts.ts', 'fx-tethers.ts', 'fx-graces.ts', 'fx-poisons.ts', 'fx-shields.ts', 'fx-heals.ts', 'fx-lifesteal.ts', 'fx-auras.ts', 'fx-horns.ts', 'fx-strikes.ts', 'fx-bolts.ts', 'fx-unseen.ts', 'fx-iron.ts', 'fx-eruption.ts', 'aura-skins.ts', 'iron-skins.ts', 'unseen-skins.ts', 'models.ts', 'post.ts', 'scene.ts', 'tiles.ts', 'warm-up.ts'];
// The modules that use the page: those, and the DOM pieces in ui/ and play/.
const DOM_MODULES = [
  ...THREE_MODULES,
  'main.ts', // the fight viewer's page
  'play.ts', // the play page
  'audio.ts', // plays sound.ts's choices with Web Audio, and the music
  'connection.ts', // its WebSocket connection keeps the seat in sessionStorage and connects to the page's own host
  'ui/**',
  'play/**',
];
const inClient = (modules) => modules.map((module) => `${CLIENT}/${module}`);
const ELEMENTS = ['', 'Anchor', 'Audio', 'Body', 'Button', 'Canvas', 'Dialog', 'Div', 'FieldSet', 'Form', 'Image',
  'Input', 'Label', 'LI', 'Media', 'Option', 'Paragraph', 'Select', 'Span', 'Style', 'Table', 'TextArea', 'UList', 'Video'];
// The globals of a browser page. Those that Node has as well, such as fetch, WebSocket, URL, performance
// and the timers, aren't on it: they don't tie a module to the page.
const BROWSER_GLOBALS = [
  // The window and the page.
  'window', 'self', 'document', 'navigator', 'location', 'history', 'screen', 'visualViewport', 'customElements',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'outerWidth', 'outerHeight', 'scrollX', 'scrollY',
  'getComputedStyle', 'matchMedia', 'getSelection', 'scrollTo', 'scrollBy',
  'addEventListener', 'removeEventListener', 'dispatchEvent',
  'alert', 'confirm', 'prompt', 'print', 'open', 'close', 'focus', 'blur',
  'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
  'localStorage', 'sessionStorage', 'indexedDB', 'caches',
  // The DOM's classes.
  'Node', 'Element', ...ELEMENTS.map((name) => `HTML${name}Element`), 'SVGElement', 'SVGSVGElement',
  'Document', 'DocumentFragment', 'Text', 'Image', 'Option', 'DOMParser', 'XMLSerializer', 'CSS', 'FontFace',
  'DOMRect', 'DOMMatrix', 'Path2D', 'CanvasRenderingContext2D', 'OffscreenCanvas', 'ImageData', 'createImageBitmap',
  'ResizeObserver', 'IntersectionObserver', 'MutationObserver',
  'UIEvent', 'MouseEvent', 'PointerEvent', 'KeyboardEvent', 'TouchEvent', 'WheelEvent', 'FocusEvent', 'InputEvent', 'DragEvent',
  // Web Audio.
  'Audio', 'AudioContext', 'OfflineAudioContext', 'BaseAudioContext', 'AudioNode', 'AudioBuffer', 'GainNode',
  'OscillatorNode', 'AudioBufferSourceNode', 'BiquadFilterNode', 'DynamicsCompressorNode',
];

export default defineConfig(
  { ignores: ['**/node_modules/', '**/dist/', '**/coverage/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['packages/sim/src/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'Date', message: `No time APIs: ${WHY}.` },
        { name: 'Intl', message: `No locale APIs: ${WHY}.` },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: `MemberExpression[object.name='Math'][property.name!=/^(${ALLOWED_MATH.join('|')})$/]`,
          message: `Only Math.${ALLOWED_MATH.join('/')} are allowed, and randomness comes from the seeded generator in rng.ts: ${WHY}.`,
        },
        {
          // Keeps the allow-list above from being bypassed, e.g. `const { sin } = Math`.
          selector: "Identifier[name='Math']:not(MemberExpression > Identifier.object)",
          message: `Use Math only as Math.<function>(...): ${WHY}.`,
        },
        {
          selector: "BinaryExpression[operator='**'], AssignmentExpression[operator='**=']",
          message: `No exponentiation; use a lookup table or repeated multiplication: ${WHY}.`,
        },
      ],
    },
  },
  {
    files: ['packages/server/src/**/*.ts'],
    ignores: ['packages/server/src/server.ts', 'packages/server/src/main.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['node:*', 'ws', 'fs', 'path', 'http', 'https', 'crypto', 'url', 'os'], message: `No Node modules: ${BROWSER_SAFE}.` }] },
      ],
      'no-restricted-globals': [
        'error',
        ...['process', 'Buffer', 'Date', 'setTimeout', 'setInterval'].map((name) => ({
          name,
          message: `Time and randomness come from the Host, and Node globals are off limits: ${BROWSER_SAFE}.`,
        })),
      ],
    },
  },
  {
    files: [`${CLIENT}/**/*.ts`],
    ignores: inClient(THREE_MODULES),
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [{ regex: '^three(/|$)', allowTypeImports: true, message: `Only the modules that draw may import Three.js: ${BOUNDARY}.` }],
        },
      ],
    },
  },
  {
    files: [`${CLIENT}/**/*.ts`],
    ignores: inClient(DOM_MODULES),
    rules: {
      'no-restricted-globals': [
        'error',
        {
          globals: BROWSER_GLOBALS.map((name) => ({ name, message: `Only the modules that use the page may use the DOM or the browser's globals: ${BOUNDARY}.` })),
          checkGlobalObject: true,
        },
      ],
    },
  },
);

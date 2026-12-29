import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const ALLOWED_MATH = ['floor', 'ceil', 'round', 'trunc', 'min', 'max', 'abs', 'sqrt', 'imul'];
const WHY = 'the sim must be deterministic (docs/sim-spec.md section 4)';
const BROWSER_SAFE = 'the client imports it too; only server.ts, main.ts and node/ may use Node (docs/server-spec.md section 3)';

const NO_COMMENTS = 'No comments: say what the code does with names and helpers, and write why in the docs (CLAUDE.md, Conventions).';
const noComments = {
  meta: { type: 'suggestion', schema: [], messages: { comment: NO_COMMENTS } },
  create: (context) => ({
    Program: () => {
      for (const comment of context.sourceCode.getAllComments()) {
        if (comment.type !== 'Shebang') context.report({ loc: comment.loc, messageId: 'comment' });
      }
    },
  }),
};
const NODE_SCRIPT_GLOBALS = ['console', 'process', 'Buffer', 'URL', 'fetch', 'performance', 'setTimeout'];
const PAGE_GLOBALS = ['window', 'document', 'localStorage', 'HTMLCanvasElement'];
const readonlyGlobals = (names) => Object.fromEntries(names.map((name) => [name, 'readonly']));

const CLIENT = 'packages/client/src';
const BOUNDARY = 'keep logic without Three.js or the DOM in a module of its own (docs/viewer-spec.md section 2; the allow-lists are in eslint.config.js)';
const THREE_MODULES = ['sigils.ts', 'mentor-ring.ts', 'ground-shadows.ts', 'back-light.ts', 'ambient.ts', 'ambient-layers.ts', 'ambient-lava.ts', 'animator.ts', 'arena.ts', 'painted-arena.ts', 'fx.ts', 'fx-parts.ts', 'fx-tethers.ts', 'fx-graces.ts', 'fx-poisons.ts', 'fx-shields.ts', 'fx-surf.ts', 'fx-heals.ts', 'fx-lifesteal.ts', 'fx-auras.ts', 'fx-horns.ts', 'fx-mace.ts', 'fx-strikes.ts', 'fx-bolts.ts', 'fx-unseen.ts', 'fx-iron.ts', 'fx-eruption.ts', 'aura-skins.ts', 'iron-skins.ts', 'unseen-skins.ts', 'models.ts', 'post.ts', 'scene.ts', 'bench.ts', 'terrain.ts', 'grid.ts', 'tiles.ts', 'warm-up.ts'];
const DOM_MODULES = [
  ...THREE_MODULES,
  'main.ts',
  'play.ts',
  'audio.ts',
  'connection.ts',
  'stats/page.ts',
  'stats/parts.ts',
  'stats/tables.ts',
  'stats/how-they-play.ts',
  'stats/how-they-use.ts',
  'stats/how-well-it-runs.ts',
  'ui/**',
  'play/**',
];
const inClient = (modules) => modules.map((module) => `${CLIENT}/${module}`);
const ELEMENTS = ['', 'Anchor', 'Audio', 'Body', 'Button', 'Canvas', 'Dialog', 'Div', 'FieldSet', 'Form', 'Image',
  'Input', 'Label', 'LI', 'Media', 'Option', 'Paragraph', 'Select', 'Span', 'Style', 'Table', 'TextArea', 'UList', 'Video'];
const BROWSER_GLOBALS = [
  'window', 'self', 'document', 'navigator', 'location', 'history', 'screen', 'visualViewport', 'customElements',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'outerWidth', 'outerHeight', 'scrollX', 'scrollY',
  'getComputedStyle', 'matchMedia', 'getSelection', 'scrollTo', 'scrollBy',
  'addEventListener', 'removeEventListener', 'dispatchEvent',
  'alert', 'confirm', 'prompt', 'print', 'open', 'close', 'focus', 'blur',
  'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback',
  'localStorage', 'sessionStorage', 'indexedDB', 'caches',
  'Node', 'Element', ...ELEMENTS.map((name) => `HTML${name}Element`), 'SVGElement', 'SVGSVGElement',
  'Document', 'DocumentFragment', 'Text', 'Image', 'Option', 'DOMParser', 'XMLSerializer', 'CSS', 'FontFace',
  'DOMRect', 'DOMMatrix', 'Path2D', 'CanvasRenderingContext2D', 'OffscreenCanvas', 'ImageData', 'createImageBitmap',
  'ResizeObserver', 'IntersectionObserver', 'MutationObserver',
  'UIEvent', 'MouseEvent', 'PointerEvent', 'KeyboardEvent', 'TouchEvent', 'WheelEvent', 'FocusEvent', 'InputEvent', 'DragEvent',
  'Audio', 'AudioContext', 'OfflineAudioContext', 'BaseAudioContext', 'AudioNode', 'AudioBuffer', 'GainNode',
  'OscillatorNode', 'AudioBufferSourceNode', 'BiquadFilterNode', 'DynamicsCompressorNode',
];

export default defineConfig(
  { ignores: ['**/node_modules/', '**/dist/', '**/coverage/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { rules: { 'no-empty': ['error', { allowEmptyCatch: true }] } },
  { plugins: { local: { rules: { 'no-comments': noComments } } }, rules: { 'local/no-comments': 'error' } },
  { files: ['**/*.mjs'], languageOptions: { globals: readonlyGlobals(NODE_SCRIPT_GLOBALS) } },
  { files: ['packages/client/art/**/*.mjs'], languageOptions: { globals: readonlyGlobals(PAGE_GLOBALS) } },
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
    ignores: ['packages/server/src/server.ts', 'packages/server/src/main.ts', 'packages/server/src/node/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['node:*', 'ws', 'pg', 'fs', 'path', 'http', 'https', 'crypto', 'url', 'os'], message: `No Node modules: ${BROWSER_SAFE}.` }] },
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

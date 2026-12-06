// The golden hashes in the browsers' JavaScript engines: SpiderMonkey (Firefox), JavaScriptCore
// (WebKit, as in Safari) and V8 (Chromium). Online play needs the client's sim to give the same
// fights and games as the server's in Node (docs/sim-spec.md section 4), so these runs must give
// the hashes golden.test.ts holds. They only check them: the hashes are updated in Node, with
// `vitest -u test/golden.test.ts`, never here.
//
// pnpm --filter @lotr-tactics/sim test:engines [--project firefox|webkit|chromium]

import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

if (process.argv.some((arg) => arg === '-u' || arg.startsWith('--update'))) {
  throw new Error('The golden hashes are updated in Node (vitest -u test/golden.test.ts), not in the browsers.');
}

export default defineConfig({
  test: {
    include: ['test/golden.test.ts'],
    // Run once, and never write a snapshot, not even a new one.
    watch: false,
    update: 'none',
    // Each test takes a few seconds in a browser; this leaves room for a busy machine.
    testTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      // A page with nothing on it has nothing to show.
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'firefox' }, { browser: 'webkit' }, { browser: 'chromium' }],
    },
  },
});

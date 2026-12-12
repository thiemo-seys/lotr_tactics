import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

if (process.argv.some((arg) => arg === '-u' || arg.startsWith('--update'))) {
  throw new Error('The golden hashes are updated in Node (vitest -u test/golden.test.ts), not in the browsers.');
}

export default defineConfig({
  test: {
    include: ['test/golden.test.ts'],
    watch: false,
    update: 'none',
    testTimeout: 60_000,
    browser: {
      enabled: true,
      headless: true,
      screenshotFailures: false,
      provider: playwright(),
      instances: [{ browser: 'firefox' }, { browser: 'webkit' }, { browser: 'chromium' }],
    },
  },
});

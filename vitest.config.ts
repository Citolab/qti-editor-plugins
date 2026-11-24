import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { playwright } from '@vitest/browser-playwright';
import { defineConfig } from 'vitest/config';

const dirname = path.dirname(fileURLToPath(import.meta.url));

/** Tests run against package sources, not built `dist`, so no build is needed before testing. */
const sourceAliases = {
  '@citolab/prose-plugin-core': path.join(dirname, 'packages/core/src/index.ts'),
  '@citolab/prose-plugin-prosekit': path.join(dirname, 'packages/prosekit/src/index.ts'),
  '@citolab/prose-plugin-anchoring': path.join(dirname, 'packages/anchoring/src/index.ts'),
  '@citolab/prose-plugin-marker/components': path.join(dirname, 'packages/marker/src/components/index.ts'),
  '@citolab/prose-plugin-marker': path.join(dirname, 'packages/marker/src/index.ts'),
};

export default defineConfig({
  resolve: {
    alias: sourceAliases,
  },
  test: {
    // The shells have no tests yet; remove once the first package has one.
    passWithNoTests: true,
    projects: [
      {
        extends: true,
        test: {
          name: 'browser',
          include: ['packages/**/src/**/*.browser.test.ts'],
          browser: {
            enabled: true,
            headless: true,
            screenshotFailures: false,
            viewport: { width: 1280, height: 800 },
            provider: playwright({}),
            instances: [{ browser: 'chromium' }],
          },
        },
      },
    ],
  },
});

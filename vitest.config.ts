import { defineConfig } from 'vitest/config';
import { artFiles } from './vite.art';

// Unit tests only; the Playwright specs under tests/e2e run through playwright.config.ts.
export default defineConfig({
  plugins: [artFiles()],
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    testTimeout: 30_000,
  },
});

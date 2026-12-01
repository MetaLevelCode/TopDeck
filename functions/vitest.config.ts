import { defineConfig } from 'vitest/config';

// Tests que no necesitan emuladores. Los que sí, en vitest.emulators.config.ts.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
  },
});

import { defineConfig } from 'vitest/config';

// Tests contra los emuladores de Firebase. Se corren con `npm run test:emulators` desde la raíz,
// que levanta los emuladores, corre el seed y luego estos tests.
export default defineConfig({
  test: {
    include: ['test-emulators/**/*.test.ts'],
    // Comparten los mismos emuladores: uno a la vez.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
});

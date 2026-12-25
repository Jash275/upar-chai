import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // same build works on Vercel and inside an itch.io zip
  server: { port: 5199, strictPort: true, host: true },
  build: { chunkSizeWarningLimit: 1600 },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30000 },
});

import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Fixed fictitious values; config.ts never reads .env.local under NODE_ENV=test.
    env: { TEST_LEAD_PHONE: '+4915112345678', DIALER_ME_NAME: 'Max Mustermann' },
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'src/server/**/*.ts'],
      reporter: ['text-summary'],
      // Just below the measured values so coverage cannot drop; raise them when it grows.
      thresholds: { lines: 63, functions: 54, branches: 54, statements: 60 },
    },
  },
});

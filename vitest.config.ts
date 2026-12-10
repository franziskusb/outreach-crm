import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Fixed fictitious values; config.ts never reads .env.local under NODE_ENV=test.
    env: { TEST_LEAD_PHONE: '+4915112345678', DIALER_ME_NAME: 'Max Mustermann' },
  },
});

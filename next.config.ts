import type { NextConfig } from 'next';

const config: NextConfig = {
  // e2e runs its own dev server next to the one on :4600.
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  serverExternalPackages: ['better-sqlite3', 'twilio'],
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;

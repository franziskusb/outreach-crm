import next from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...next,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
    },
  },
  { ignores: ['.next/**', '.next-e2e/**', '.next-readme/**', '.e2e/**', 'node_modules/**', 'functions/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**', 'screenshots/**'] },
];

export default config;

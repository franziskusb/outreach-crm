import next from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';
import tseslint from 'typescript-eslint';

const config = [
  ...next,
  ...nextTs,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // `onClick={() => setOpen(false)}` is the React idiom; void returns elsewhere are still flagged.
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      // Numbers and booleans in template strings are intended (labels, URLs, log lines).
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true, allowBoolean: true }],
    },
  },
  { files: ['**/*.mjs', '**/*.js'], ...tseslint.configs.disableTypeChecked },
  { ignores: ['.next/**', '.next-*/**', '.e2e/**', 'node_modules/**', 'functions/**', 'next-env.d.ts', 'playwright-report/**', 'test-results/**', 'screenshots/**', 'coverage/**'] },
];

export default config;

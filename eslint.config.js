import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['docs/archive/**', 'scripts/_*', '**/dist/**', '**/node_modules/**', '**/coverage/**', '**/.astro/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', ignoreRestSiblings: true }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['scripts/**/*.{js,mjs}', 'apps/*/*.config.{js,mjs}', 'apps/*/scripts/**/*.{js,mjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['apps/*/public/**/*.js'],
    languageOptions: { globals: globals.browser, sourceType: 'script' },
  },
  {
    files: ['packages/shared/src/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Используйте state.rng — логика детерминирована.' },
        { object: 'Date', property: 'now', message: 'Логика не должна зависеть от времени.' },
        {
          object: 'Math',
          property: 'sin',
          message: 'Тригонометрия не побитово воспроизводима между движками.',
        },
        {
          object: 'Math',
          property: 'cos',
          message: 'Тригонометрия не побитово воспроизводима между движками.',
        },
      ],
      'no-restricted-globals': ['error', 'window', 'document', 'localStorage'],
    },
  },
);

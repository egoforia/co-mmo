// Lint with type information (docs/ci.md, Lint). A small set of rules for
// the bugs type checks miss and that matter most on an authoritative game
// server: a promise nobody awaits loses its error (a save that silently
// fails, an unhandled rejection), and a promise passed where a plain value is
// expected is always truthy. Existing problems are recorded in
// eslint-suppressions.json and may only go down (`npm run lint`).
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'packages/client/public/**'] },
  {
    files: ['packages/*/src/**/*.ts', 'packages/*/test/**/*.ts'],
    languageOptions: {
      parser: tseslint.parser,
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    plugins: { '@typescript-eslint': tseslint.plugin },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/await-thenable': 'error',
      eqeqeq: ['error', 'smart'],
    },
  },
);

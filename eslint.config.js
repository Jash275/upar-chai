import tseslint from 'typescript-eslint';

const nondeterministic = ['random', 'sin', 'cos', 'tan', 'atan2', 'exp', 'log', 'pow', 'hypot'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'shots', 'test-results', 'playwright-report'] },
  ...tseslint.configs.recommended,
  {
    // The simulation must be pure and give the same result in every browser.
    files: ['src/sim/**/*.ts', 'src/bots/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['phaser', '**/view/**', '**/ui/**', '**/input/**', '**/save/**'] }],
      'no-restricted-globals': ['error', 'Date', 'performance', 'window', 'document', 'localStorage'],
      'no-restricted-properties': ['error', ...nondeterministic.map((property) => ({ object: 'Math', property, message: 'Not deterministic across engines.' }))],
      'no-restricted-syntax': ['error', { selector: "BinaryExpression[operator='**']", message: 'Not deterministic across engines.' }],
    },
  },
);

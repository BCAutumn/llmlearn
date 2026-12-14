// @ts-check
import { defineConfig } from 'eslint/config';
import astro from 'eslint-plugin-astro';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * 代码检查规则。除了类型安全（禁止 any、禁止不安全断言），还用 no-restricted-imports
 * 把架构上的依赖方向写成规则，而不只是写在文档里：
 *   pages / app → domains → design-system / shared
 *   领域之间只能引用对方的 definitions（公开契约）。
 */

/** @param {string} self */
const OTHER_DOMAIN_INTERNALS = (self) =>
  ['curriculum', 'glossary', 'lab', 'tutor']
    .filter((domain) => domain !== self)
    .flatMap((domain) => [`**/${domain}/features/**`, `**/${domain}/shared/**`]);

/**
 * @param {string[]} patterns
 * @param {string} message
 * @returns {import('eslint').Linter.RulesRecord}
 */
const restrict = (patterns, message) => ({
  'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }],
});

export default defineConfig(
  {
    ignores: [
      'dist/',
      'dist-base/',
      '.astro/',
      'node_modules/',
      'reference/',
      'test-results/',
      'playwright-report/',
    ],
  },
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // 允许 onClick={() => setX(v)} 这种简写：React 事件里返回 void 是惯用法，不会引起误解
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    },
  },
  { files: ['**/*.tsx'], ...reactHooks.configs.flat.recommended },
  ...astro.configs['flat/recommended'],
  {
    files: ['**/*.astro', '**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  // ---------- 架构边界 ----------
  {
    files: ['src/design-system/**'],
    rules: restrict(
      ['**/domains/**', '**/app/**', '**/pages/**'],
      '设计系统不能依赖业务领域或应用层：它只提供与内容无关的界面零件。',
    ),
  },
  {
    files: ['src/shared/**'],
    rules: restrict(
      ['**/domains/**', '**/app/**', '**/pages/**', '**/design-system/**'],
      '全局 shared 只放与业务无关的稳定能力。',
    ),
  },
  ...['curriculum', 'glossary', 'lab', 'tutor'].map((domain) => ({
    files: [`src/domains/${domain}/**`],
    rules: restrict(
      ['**/app/**', '**/pages/**', ...OTHER_DOMAIN_INTERNALS(domain)],
      '领域不能依赖应用层；跨领域协作只能通过对方的 definitions（公开契约）或应用层拼装。',
    ),
  })),
);

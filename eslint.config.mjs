// @ts-check
import angular from 'angular-eslint';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

/**
 * Dependency rules between libraries: each layer lists the only `@cave/*` libraries it may import.
 * Features never import each other; what they share moves down to `state`, `shared` or `crud`.
 */
const LAYERS = {
  domain: [],
  core: ['domain'],
  'data-access': ['domain', 'core'],
  state: ['domain', 'core', 'data-access'],
  shared: ['domain', 'core'],
  charts: ['domain', 'core', 'shared'],
  crud: ['domain', 'core', 'data-access', 'shared'],
  features: ['domain', 'core', 'data-access', 'state', 'shared', 'charts', 'crud'],
  shell: ['domain', 'core', 'data-access', 'state', 'shared', 'shared/confirm'],
};
const UI_FREE = ['domain', 'core', 'data-access', 'state'];

const boundaries = Object.entries(LAYERS).map(([layer, allowed]) => {
  const patterns = [
    {
      regex: `^@cave/(?!(${allowed.join('|') || '-'})$)`,
      message: `libs/${layer} may only import: ${allowed.join(', ') || 'nothing'}.`,
    },
    { regex: '^\\.\\./\\.\\./', message: 'Use the @cave/* alias to reach another library.' },
  ];
  if (layer === 'features') {
    patterns.push({ regex: '^\\.\\./', message: 'A feature must not import another feature.' });
  }
  if (layer === 'domain') {
    patterns.push({ regex: '^(@angular|@ionic|@capacitor|rxjs)', message: 'The domain is framework-free.' });
  } else if (UI_FREE.includes(layer)) {
    patterns.push({
      regex: '^(@angular/material|@angular/cdk|@ionic)',
      message: 'UI libraries belong to the presentation layer.',
    });
  }
  return {
    files: [`libs/${layer}/**/*.ts`],
    ignores: ['**/*.spec.ts'],
    rules: { '@typescript-eslint/no-restricted-imports': ['error', { patterns }] },
  };
});

export default defineConfig([
  {
    ignores: [
      'dist',
      'coverage',
      '.angular',
      'apps/mobile/{android,ios}',
      'playwright-report',
      'test-results',
    ],
  },
  {
    files: ['**/*.ts'],
    extends: [
      tseslint.configs.recommendedTypeChecked,
      tseslint.configs.stylistic,
      angular.configs.tsRecommended,
    ],
    processor: angular.processInlineTemplates,
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'cdv', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'cdv', style: 'camelCase' },
      ],
      '@angular-eslint/component-class-suffix': 'off',
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/unbound-method': ['error', { ignoreStatic: true }],
      'no-console': ['error', { allow: ['error'] }],
      eqeqeq: 'error',
    },
  },
  ...boundaries,
  {
    files: ['**/*.html'],
    ignores: ['apps/*/src/index.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
    rules: {
      '@angular-eslint/template/prefer-control-flow': 'error',
      // Text without `i18n` would stay in English when the application is in French.
      '@angular-eslint/template/i18n': [
        'error',
        { checkId: false, checkText: true, checkAttributes: false, ignoreTags: ['mat-icon'] },
      ],
    },
  },
]);

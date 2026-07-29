/**
 * ESLint Configuration
 *
 * This configuration enforces:
 * - TypeScript best practices
 * - Import organization and sorting
 * - Consistent coding style
 * - Security-conscious patterns
 *
 * @see https://eslint.org/docs/latest/use/configure/
 * @see https://typescript-eslint.io/rules/
 */

import js from '@eslint/js';
import typescript from '@typescript-eslint/eslint-plugin';
import typescriptParser from '@typescript-eslint/parser';
import importPlugin from 'eslint-plugin-import';
import globals from 'globals';

export default [
  // ==========================================================================
  // Global Ignores
  // ==========================================================================
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.vscode/**',
      '**/.opencode/**',
      '**/coverage/**',
      // vitest HTML 测试报告产物（已 gitignore，无需 lint）
      'html/**',
      '**/*.d.ts',
      '**/vite.config.ts',
    ],
  },

  // ==========================================================================
  // TypeScript Files Configuration
  // ==========================================================================
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      parser: typescriptParser,
      parserOptions: {
        ecmaVersion: 'latest',
        sourceType: 'module',
        ecmaFeatures: {
          jsx: true,
        },
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
      globals: {
        ...globals.node,
        ...globals.es2022,
        ...globals.browser,
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
      import: importPlugin,
    },
    settings: {
      'import/resolver': {
        typescript: true,
        node: true,
      },
    },
    rules: {
      // ========================================================================
      // ESLint Core Rules
      // ========================================================================
      ...js.configs.recommended.rules,
      'no-console': ['warn', { allow: ['warn', 'error', 'info'] }],
      'no-debugger': 'error',
      'no-duplicate-imports': 'off', // Handled by @typescript-eslint
      'no-empty': ['error', { allowEmptyCatch: true }],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-return-await': 'error',
      'no-throw-literal': 'error',
      'prefer-const': 'error',
      'prefer-template': 'warn',
      'require-await': 'off', // Handled by @typescript-eslint

      // ========================================================================
      // TypeScript Rules
      // ========================================================================
      ...typescript.configs.recommended.rules,
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-empty-function': ['error', { allow: ['arrowFunctions'] }],
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/prefer-nullish-coalescing': 'off', // Requires type info
      '@typescript-eslint/prefer-optional-chain': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        { prefer: 'type-imports', disallowTypeAnnotations: false },
      ],
      '@typescript-eslint/no-import-type-side-effects': 'error',
      '@typescript-eslint/naming-convention': [
        'warn',
        // Interfaces must use PascalCase
        {
          selector: 'interface',
          format: ['PascalCase'],
        },
        // Type aliases must use PascalCase
        {
          selector: 'typeAlias',
          format: ['PascalCase'],
        },
        // Enums must use PascalCase
        {
          selector: 'enum',
          format: ['PascalCase'],
        },
        // Enum members must use UPPER_CASE or PascalCase
        {
          selector: 'enumMember',
          format: ['UPPER_CASE', 'PascalCase'],
        },
        // Variables can be camelCase, PascalCase (React components), or UPPER_CASE (constants)
        {
          selector: 'variable',
          format: ['camelCase', 'PascalCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        // Functions must use camelCase or PascalCase (React components)
        {
          selector: 'function',
          format: ['camelCase', 'PascalCase'],
        },
        // Parameters must use camelCase
        {
          selector: 'parameter',
          format: ['camelCase'],
          leadingUnderscore: 'allow',
        },
        // Class properties can be camelCase or UPPER_CASE (static constants)
        {
          selector: 'classProperty',
          format: ['camelCase', 'UPPER_CASE'],
          leadingUnderscore: 'allow',
        },
        // Methods must use camelCase
        {
          selector: 'classMethod',
          format: ['camelCase'],
        },
      ],

      // ========================================================================
      // Import Rules - Sorting and Organization
      // ========================================================================
      'import/order': [
        'warn',
        {
          groups: [
            'builtin', // Node.js built-in modules (fs, path, etc.)
            'external', // External packages (react, express, etc.)
            'internal', // Internal aliases (@/, etc.)
            'parent', // Parent imports (../)
            'sibling', // Sibling imports (./)
            'index', // Index imports (./)
            'object', // Object imports
            'type', // Type imports
          ],
          'newlines-between': 'always',
          alphabetize: {
            order: 'asc',
            caseInsensitive: true,
          },
          pathGroups: [
            // React-related imports first
            {
              pattern: 'react',
              group: 'external',
              position: 'before',
            },
            {
              pattern: 'react-*',
              group: 'external',
              position: 'before',
            },
            // Workspace packages
            {
              pattern: '@workspace/opencode-cli-sdk/**',
              group: 'internal',
              position: 'before',
            },
          ],
          pathGroupsExcludedImportTypes: ['react'],
        },
      ],
      'import/no-duplicates': 'error',
      'import/no-cycle': 'warn',
      'import/no-self-import': 'error',
      'import/no-useless-path-segments': 'warn',

      // ========================================================================
      // Security-Conscious Rules
      // ========================================================================
      'no-restricted-globals': [
        'error',
        {
          name: 'eval',
          message: 'eval() is dangerous. Use safer alternatives.',
        },
        {
          name: 'Function',
          message: 'Function constructor is like eval(). Use safer alternatives.',
        },
      ],
    },
  },

  // ==========================================================================
  // JavaScript Files Configuration (less strict)
  // ==========================================================================
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.node,
        ...globals.es2022,
        ...globals.browser,
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-console': 'off',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // ==========================================================================
  // Test Files Configuration (relaxed rules)
  // ==========================================================================
  {
    files: [
      '**/*.test.{ts,tsx}',
      '**/*.spec.{ts,tsx}',
      '**/test/**/*.{ts,tsx}',
      '**/__tests__/**/*.{ts,tsx}',
    ],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/naming-convention': 'off',
      // 脚本式回归测试（tsx 直接运行）合理使用 require() 做懒加载/条件加载
      '@typescript-eslint/no-require-imports': 'off',
      'no-console': 'off',
    },
  },
];

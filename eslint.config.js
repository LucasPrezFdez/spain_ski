import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import ts from 'typescript-eslint';

export default defineConfig(
  {
    // Los datos generados y lo que no es código fuente
    ignores: ['dist/', '.astro/', 'node_modules/', 'data/', 'research/', 'public/', 'tools/3d/*.tmp.mjs'],
  },
  js.configs.recommended,
  ts.configs.recommended,
  astro.configs['flat/recommended'],
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
);

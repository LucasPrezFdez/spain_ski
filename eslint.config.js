import js from '@eslint/js';
import astro from 'eslint-plugin-astro';
import globals from 'globals';
import { defineConfig } from 'eslint/config';
import ts from 'typescript-eslint';

export default defineConfig(
  {
    // La web antigua (hasta la fase 6), los datos generados y lo que no es código fuente
    ignores: [
      'dist/',
      '.astro/',
      'node_modules/',
      'vendor/',
      'js/',
      'css/',
      'maqueta/',
      'data/',
      'research/',
      'public/',
    ],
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

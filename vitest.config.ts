import { defineConfig } from 'vitest/config';

// Pruebas unitarias de la lógica pura (src/lib) y de los datos generados
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});

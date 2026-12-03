import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Testes usam banco em memória; nada de arquivo compartilhado.
    env: { DATABASE_PATH: ':memory:' },
  },
});

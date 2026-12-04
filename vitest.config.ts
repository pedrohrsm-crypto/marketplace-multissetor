import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // O mesmo atalho `@/` do tsconfig: os testes de autorização importam as Server Functions de app/.
  resolve: { alias: { '@/': fileURLToPath(new URL('./', import.meta.url)) } },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // Testes usam banco em memória; nada de arquivo compartilhado.
    env: { DATABASE_PATH: ':memory:' },
  },
});

import { defineConfig, globalIgnores } from 'eslint/config';
import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // node:sqlite é síncrono: tela que lê o banco sem `connection()` é pré-renderizada no build
    // (quebrou o CI do PR #11). Em app/ e components/ o banco vem só de bancoDaRequisicao().
    files: ['app/**/*.{ts,tsx}', 'components/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)lib/db(/index(\\.ts)?)?$',
              importNames: ['obterBanco', 'abrirBanco'],
              message: 'Use bancoDaRequisicao() de @/lib/db/requisicao.ts (aguarda connection()).',
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    '.next/**',
    'out/**',
    'build/**',
    'next-env.d.ts',
    'coverage/**',
    'playwright-report/**',
    'test-results/**',
  ]),
]);

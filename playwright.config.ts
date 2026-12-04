import { defineConfig, devices } from '@playwright/test';
import { BANCO_PROIBIDO_DEMO } from './e2e/demo-constantes.ts';

// Porta fixa por padrão (3100); `PORT` (e `PORT_DEMO`, F8) no ambiente permitem rodar duas suítes em paralelo sem colisão.
const PORTA_DO_AMBIENTE = Number(process.env.PORT);
const PORTA = Number.isInteger(PORTA_DO_AMBIENTE) && PORTA_DO_AMBIENTE > 0 ? PORTA_DO_AMBIENTE : 3100;
const URL_BASE = `http://localhost:${PORTA}`;
// F8: segundo servidor, o MESMO build, com DEMO_SOMENTE_LEITURA=1. Porta em `PORT_DEMO` (padrão: PORT + 100),
// longe da faixa usada para rodar duas suítes lado a lado só trocando `PORT`.
const PORTA_DEMO_DO_AMBIENTE = Number(process.env.PORT_DEMO);
const PORTA_DEMO =
  Number.isInteger(PORTA_DEMO_DO_AMBIENTE) && PORTA_DEMO_DO_AMBIENTE > 0 ? PORTA_DEMO_DO_AMBIENTE : PORTA + 100;
const URL_DEMO = `http://localhost:${PORTA_DEMO}`;

// Ambiente do servidor de e2e: banco próprio (recriado a cada execução) e segredo fictício
// só de teste. Nada aqui é credencial real.
const ambiente = {
  DATABASE_PATH: './data/e2e.db',
  SESSION_SECRET: 'segredo-ficticio-somente-para-e2e-0123456789',
  APP_URL: URL_BASE,
  PAGAMENTOS_MODO: 'simulado',
  EMAIL_MODO: 'dev',
};

// Modo demo: banco em memória; DATABASE_PATH e o modo mercadopago (com token fictício) devem ser ignorados.
const ambienteDemo = {
  DEMO_SOMENTE_LEITURA: '1',
  DATABASE_PATH: BANCO_PROIBIDO_DEMO,
  SESSION_SECRET: 'segredo-ficticio-somente-para-e2e-da-demo-0123456789',
  APP_URL: URL_DEMO,
  PAGAMENTOS_MODO: 'mercadopago',
  MP_ACCESS_TOKEN: 'TEST-0000-ficticio-somente-e2e',
  EMAIL_MODO: 'dev',
};

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: URL_BASE,
    trace: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /demo-somente-leitura\.spec\.ts/ },
    {
      name: 'demo',
      use: { ...devices['Desktop Chrome'], baseURL: URL_DEMO },
      testMatch: /demo-somente-leitura\.spec\.ts/,
    },
  ],
  // Os servidores sobem em ordem: o primeiro gera o build (fora do CI), o segundo reaproveita.
  webServer: [
    {
      // No CI o build já rodou no passo anterior; localmente o e2e gera o build antes.
      command: process.env.CI
        ? `node scripts/reset.ts && next start -p ${PORTA}`
        : `node scripts/reset.ts && next build && next start -p ${PORTA}`,
      url: URL_BASE,
      env: ambiente,
      reuseExistingServer: false,
      timeout: 180_000,
    },
    {
      command: `node -e "require('node:fs').rmSync('${BANCO_PROIBIDO_DEMO}', { force: true })" && next start -p ${PORTA_DEMO}`,
      url: URL_DEMO,
      env: ambienteDemo,
      reuseExistingServer: false,
      timeout: 180_000,
    },
  ],
});

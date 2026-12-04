import { defineConfig, devices } from '@playwright/test';

// Porta fixa por padrão (3100); `PORT` no ambiente permite rodar duas suítes em paralelo sem colisão.
const PORTA_DO_AMBIENTE = Number(process.env.PORT);
const PORTA = Number.isInteger(PORTA_DO_AMBIENTE) && PORTA_DO_AMBIENTE > 0 ? PORTA_DO_AMBIENTE : 3100;
const URL_BASE = `http://localhost:${PORTA}`;

// Ambiente do servidor de e2e: banco próprio (recriado a cada execução) e segredo fictício
// só de teste. Nada aqui é credencial real.
const ambiente = {
  DATABASE_PATH: './data/e2e.db',
  SESSION_SECRET: 'segredo-ficticio-somente-para-e2e-0123456789',
  APP_URL: URL_BASE,
  PAGAMENTOS_MODO: 'simulado',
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
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // No CI o build já rodou no passo anterior; localmente o e2e gera o build antes.
    command: process.env.CI
      ? `node scripts/reset.ts && next start -p ${PORTA}`
      : `node scripts/reset.ts && next build && next start -p ${PORTA}`,
    url: URL_BASE,
    env: ambiente,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

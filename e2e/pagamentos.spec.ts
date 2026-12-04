import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Page } from '@playwright/test';

// Roda depois de fundacao.spec.ts (ordem alfabética, 1 worker): aquele conta os e-mails do seed.

function idDoAnuncio(titulo: string): number {
  const db = new DatabaseSync('./data/e2e.db', { readOnly: true });
  try {
    return Number(db.prepare('SELECT id FROM anuncios WHERE titulo = ?').get(titulo)?.id);
  } finally {
    db.close();
  }
}

async function entrarComo(page: Page, nome: string) {
  await page.goto('/entrar');
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText(nome);
}

async function comprar(page: Page, titulo: string, metodo: 'Pix' | 'Cartão de crédito', quantidade: number): Promise<number> {
  // Entra pelo botão da página do anúncio (F2), como o cliente faria.
  await page.goto(`/anuncio/${idDoAnuncio(titulo)}`);
  await page.getByRole('link', { name: /^(Comprar|Contratar)$/ }).click();
  await expect(page).toHaveURL(`/checkout/${idDoAnuncio(titulo)}`);
  await expect(page.getByRole('heading', { level: 2, name: titulo })).toBeVisible();
  await page.getByRole('spinbutton').fill(String(quantidade));
  await page.getByRole('radio', { name: metodo }).check();
  await page.getByRole('button', { name: 'Ir para o pagamento' }).click();
  await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
  await expect(page.getByRole('heading', { level: 1, name: 'Pagamento simulado' })).toBeVisible();
  const cabecalho = await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent();
  return Number(/nº (\d+)/.exec(cabecalho ?? '')?.[1]);
}

test.describe('checkout no modo simulado', () => {
  test('comida com Pix chega a pago e gera os dois e-mails', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    const pedido = await comprar(page, 'Marmita de frango com legumes', 'Pix', 2);
    await expect(page.getByTestId('total-simulado')).toContainText('57,80');
    await expect(page.getByRole('img', { name: /QR Code fictício/ })).toBeVisible();
    await expect(page.getByLabel('Pix copia e cola (fictício)')).toHaveValue(/^PIX-SIMULADO-/);
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();

    await expect(page).toHaveURL(`/pedidos?pedido=${pedido}`);
    await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Pago');

    await page.goto('/dev/emails');
    await expect(page.getByRole('link', { name: `Pedido nº ${pedido} confirmado` })).toBeVisible();
    await expect(page.getByRole('link', { name: `Nova venda: pedido nº ${pedido}` })).toBeVisible();
    await page.getByRole('link', { name: `Nova venda: pedido nº ${pedido}` }).click();
    await expect(page.getByRole('heading', { level: 1, name: `Nova venda: pedido nº ${pedido}` })).toBeVisible();
    await expect(page.getByText('bruno.comida@exemplo.test')).toBeVisible();
  });

  test('serviço com cartão chega a pago', async ({ page }) => {
    await entrarComo(page, 'Fábio Cliente');
    const pedido = await comprar(page, 'Montagem de móveis', 'Cartão de crédito', 3);
    await expect(page.getByTestId('total-simulado')).toContainText('240,00');
    await expect(page.getByRole('definition').filter({ hasText: 'cartão de teste' })).toBeVisible();
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Pago');

    await page.goto('/dev/emails');
    await expect(page.getByRole('link', { name: `Pedido nº ${pedido} confirmado` })).toBeVisible();
    await expect(page.getByRole('link', { name: `Nova venda: pedido nº ${pedido}` })).toBeVisible();
  });

  test('pagamento recusado mantém o pedido aguardando; pagar de novo e aprovar conclui', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    const pedido = await comprar(page, 'Lasanha de berinjela', 'Pix', 1);
    await page.getByRole('button', { name: 'Recusar pagamento' }).click();
    const cartao = page.getByTestId(`pedido-${pedido}`);
    await expect(cartao.getByTestId('status-pedido')).toHaveText('Aguardando pagamento');
    await cartao.getByRole('button', { name: 'Pagar' }).click();
    await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Pago');
  });

  test('cliente cancela pedido aguardando pagamento', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    const pedido = await comprar(page, 'Bolo de cenoura com cobertura', 'Pix', 1);
    await page.goto('/pedidos');
    const cartao = page.getByTestId(`pedido-${pedido}`);
    await cartao.getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Cancelado');
  });

  test('aba antiga do pagamento simulado não aprova pedido cancelado', async ({ page }) => {
    await entrarComo(page, 'Fábio Cliente');
    const pedido = await comprar(page, 'Aula particular de violão', 'Pix', 1);
    const urlPagamento = page.url();
    await page.goto('/pedidos');
    await page.getByTestId(`pedido-${pedido}`).getByRole('button', { name: 'Cancelar pedido' }).click();
    await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Cancelado');
    await page.goto(urlPagamento);
    await expect(page.getByText('Este pedido não aceita mais pagamento.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Aprovar pagamento' })).toHaveCount(0);
  });

  test('sem sessão o checkout manda para /entrar; anunciante recebe 403', async ({ page }) => {
    const id = idDoAnuncio('Marmita de frango com legumes');
    await page.goto(`/checkout/${id}`);
    await expect(page).toHaveURL('/entrar');
    await entrarComo(page, 'Bruno da Cozinha');
    const resposta = await page.goto(`/checkout/${id}`);
    expect(resposta?.status()).toBe(403);
  });

  test('anúncio pendente não tem checkout (404)', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    const resposta = await page.goto(`/checkout/${idDoAnuncio('Kit sopa da semana')}`);
    expect(resposta?.status()).toBe(404);
  });

  test('outro cliente não abre o pagamento simulado alheio (404)', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    await comprar(page, 'Marmita de frango com legumes', 'Pix', 1);
    const urlPagamento = page.url();
    await entrarComo(page, 'Fábio Cliente');
    const resposta = await page.goto(urlPagamento);
    expect(resposta?.status()).toBe(404);
  });

  test('webhook sem assinatura responde 401', async ({ request }) => {
    const resposta = await request.post('/api/webhooks/pagamentos?data.id=sim_x&type=payment', {
      data: { id: 'ev', type: 'payment', data: { id: 'sim_x' } },
    });
    expect(resposta.status()).toBe(401);
  });
});

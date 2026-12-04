import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Page } from '@playwright/test';

// Roda depois de pagamentos.spec.ts (ordem alfabética, 1 worker). Não depende dos pedidos dele:
// compara o painel antes e depois da própria compra.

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

/** "R$ 1.234,56" → 123456 (centavos inteiros). */
function emCentavos(texto: string | null): number {
  const digitos = (texto ?? '').replace(/\D/g, '');
  if (digitos === '') throw new Error(`Sem valor em "${texto}"`);
  return Number(digitos);
}

async function totais(page: Page) {
  await page.goto('/anunciante');
  return {
    vendas: Number(await page.getByTestId('resumo-vendas').textContent()),
    bruto: emCentavos(await page.getByTestId('resumo-bruto').textContent()),
    taxa: emCentavos(await page.getByTestId('resumo-taxa').textContent()),
    liquido: emCentavos(await page.getByTestId('resumo-liquido').textContent()),
  };
}

async function comprarEPagar(page: Page, titulo: string, quantidade: number): Promise<number> {
  await page.goto(`/anuncio/${idDoAnuncio(titulo)}`);
  await page.getByRole('link', { name: /^(Comprar|Contratar)$/ }).click();
  await page.getByRole('spinbutton').fill(String(quantidade));
  await page.getByRole('radio', { name: 'Pix' }).check();
  await page.getByRole('button', { name: 'Ir para o pagamento' }).click();
  await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
  const cabecalho = await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent();
  const pedido = Number(/nº (\d+)/.exec(cabecalho ?? '')?.[1]);
  await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
  await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Pago');
  return pedido;
}

test.describe('painel do anunciante', () => {
  test('compra paga aparece no painel com os totais corretos e gera o e-mail "nova venda" formatado', async ({ page }) => {
    await entrarComo(page, 'Bruno da Cozinha');
    const antes = await totais(page);

    await entrarComo(page, 'Elisa Cliente');
    // 2 × R$ 28,90 = R$ 57,80 · taxa de 12% = R$ 6,94 (693,6 arredondado) · líquido R$ 50,86
    const pedido = await comprarEPagar(page, 'Marmita de frango com legumes', 2);

    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante');
    const linha = page.getByTestId(`pedido-recebido-${pedido}`);
    await expect(linha).toBeVisible();
    await expect(linha).toContainText('Elisa Cliente');
    await expect(linha).toContainText('R$ 57,80');
    await expect(linha).toContainText('R$ 6,94');
    await expect(linha).toContainText('R$ 50,86');
    await expect(linha.getByTestId('status-pedido-recebido')).toHaveText('Pago');

    const depois = await totais(page);
    expect(depois).toEqual({
      vendas: antes.vendas + 1,
      bruto: antes.bruto + 5780,
      taxa: antes.taxa + 694,
      liquido: antes.liquido + 5086,
    });
    // O que o painel mostra fecha: bruto = taxa + líquido.
    expect(depois.bruto).toBe(depois.taxa + depois.liquido);

    // Filtro por status.
    await page.getByRole('link', { name: 'Pago', exact: true }).click();
    await expect(page).toHaveURL('/anunciante?status=pago');
    await expect(page.getByTestId(`pedido-recebido-${pedido}`)).toBeVisible();
    await page.getByRole('link', { name: 'Cancelado', exact: true }).click();
    await expect(page.getByTestId(`pedido-recebido-${pedido}`)).toHaveCount(0);

    // E-mail "nova venda" em /dev/emails: modelo formatado, em iframe sandbox.
    await page.goto('/dev/emails');
    await page.getByRole('link', { name: `Nova venda: pedido nº ${pedido}` }).click();
    const iframe = page.locator('iframe.previa-email');
    await expect(iframe).toHaveAttribute('sandbox', '');
    const corpo = page.frameLocator('iframe.previa-email');
    await expect(corpo.getByRole('heading', { level: 1, name: 'Você tem uma nova venda' })).toBeVisible();
    await expect(corpo.getByRole('row', { name: /Valor da venda\s+R\$ 57,80/ })).toBeVisible();
    await expect(corpo.getByRole('row', { name: /Líquido para você\s+R\$ 50,86/ })).toBeVisible();
    await expect(corpo.getByText('Marketplace Multissetor').first()).toBeVisible();
  });

  test('cada anunciante vê só os próprios pedidos', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    const pedido = await comprarEPagar(page, 'Lasanha de berinjela', 1);

    await entrarComo(page, 'Carla Serviços');
    await page.goto('/anunciante');
    await expect(page.getByTestId(`pedido-recebido-${pedido}`)).toHaveCount(0);
    await expect(page.getByText('Lasanha de berinjela')).toHaveCount(0);
    // Os anúncios listados são os dela.
    await expect(page.getByTestId(/^painel-anuncio-/).first()).toContainText(/Montagem|reparos|violão|descrição/);
    await expect(page.getByText('Marmita de frango com legumes')).toHaveCount(0);

    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante');
    await expect(page.getByTestId(`pedido-recebido-${pedido}`)).toBeVisible();
  });

  test('estado vazio: anunciante sem pedidos vê a orientação, não uma tabela vazia', async ({ page }) => {
    await entrarComo(page, 'Diego Temporada');
    await page.goto('/anunciante?status=expirado');
    await expect(page.getByTestId('sem-pedidos')).toBeVisible();
    await expect(page.getByTestId('tabela-pedidos')).toHaveCount(0);
  });

  test('filtro desconhecido vira "todos" em vez de quebrar', async ({ page }) => {
    await entrarComo(page, 'Bruno da Cozinha');
    const resposta = await page.goto("/anunciante?status=pago'%20OR%201=1");
    expect(resposta?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Painel do anunciante' })).toBeVisible();
  });

  test('sem sessão vai para /entrar; cliente e administrador recebem 403', async ({ page }) => {
    await page.goto('/anunciante');
    await expect(page).toHaveURL('/entrar');
    await entrarComo(page, 'Elisa Cliente');
    expect((await page.goto('/anunciante'))?.status()).toBe(403);
    await entrarComo(page, 'Ana Admin');
    expect((await page.goto('/anunciante'))?.status()).toBe(403);
  });

  test('o painel não estoura a largura em 360 px nem com zoom de 140%', async ({ page }) => {
    await entrarComo(page, 'Bruno da Cozinha');
    for (const largura of [360, 257]) {
      await page.setViewportSize({ width: largura, height: 800 });
      await page.goto('/anunciante');
      await expect(page.getByTestId('resumo-mes')).toBeVisible();
      const estouro = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(estouro, `rolagem horizontal em ${largura}px`).toBeLessThanOrEqual(0);
    }
  });
});

test.describe('/dev/emails: filtro por destinatário', () => {
  test('filtra a lista pelo destinatário escolhido', async ({ page }) => {
    await page.goto('/dev/emails');
    await page.getByLabel('Destinatário').selectOption('bruno.comida@exemplo.test');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page).toHaveURL(/para=bruno\.comida%40exemplo\.test/);
    const celulas = page.locator('tbody tr td:nth-child(2)');
    expect(await celulas.count()).toBeGreaterThan(0);
    for (const texto of await celulas.allTextContents()) expect(texto).toBe('bruno.comida@exemplo.test');
    await page.getByRole('link', { name: 'Limpar filtro' }).click();
    await expect(page).toHaveURL('/dev/emails');
  });
});

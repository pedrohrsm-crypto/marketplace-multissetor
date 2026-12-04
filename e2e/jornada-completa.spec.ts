import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Page } from '@playwright/test';

// A jornada inteira de ponta a ponta, na ordem que o README conta:
// anunciante cria anúncio → admin aprova e ajusta a taxa → cliente compra comida (Pix) →
// contrata serviço (cartão) → reserva aluguel → webhook confirma → painel do anunciante → /dev/emails.
// Roda depois de fundacao.spec.ts (ordem alfabética, 1 worker): aquele conta os e-mails do seed.
// Usa só dados que as outras suítes não tocam (anúncio novo, "Pequenos reparos elétricos" e
// "Apartamento a 200 m da praia"), e devolve a taxa de Comida ao valor do seed ao final.

const sufixo = Date.now().toString(36);
const TAXA_COMIDA_SEED_BPS = 1200;
const TAXA_COMIDA_JORNADA_BPS = 1300;

type LinhaPedido = { taxa_bps: number; subtotal_centavos: number; taxa_centavos: number; liquido_centavos: number; status: string };

function lerPedido(id: number): LinhaPedido {
  const db = new DatabaseSync('./data/e2e.db', { readOnly: true });
  try {
    const linha = db
      .prepare('SELECT taxa_bps, subtotal_centavos, taxa_centavos, liquido_centavos, status FROM pedidos WHERE id = ?')
      .get(id);
    expect(linha, `pedido ${id} existe`).toBeTruthy();
    return linha as unknown as LinhaPedido;
  } finally {
    db.close();
  }
}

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

async function salvarTaxaComida(page: Page, bps: number) {
  await page.goto('/admin/taxas');
  const item = page.getByTestId('taxa-comida');
  await item.getByLabel('Nova taxa de Comida (bps)').fill(String(bps));
  await item.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByRole('main').getByRole('status')).toContainText('Taxa de Comida atualizada.');
}

/** `AAAA-MM` do mês seguinte ao de hoje (horário de Brasília) e um dia dele, `AAAA-MM-DD`. */
function proximoMes(): { mes: string; dia: (n: number) => string } {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const [ano, mes] = hoje.split('-').map(Number) as [number, number];
  const total = ano * 12 + mes;
  const alvo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  return { mes: alvo, dia: (n) => `${alvo}-${String(n).padStart(2, '0')}` };
}

function numeroDoPedido(cabecalho: string | null): number {
  return Number(/nº (\d+)/.exec(cabecalho ?? '')?.[1]);
}

test('jornada completa: anúncio → aprovação e taxa → comida (Pix) → serviço (cartão) → aluguel → webhook → painel → e-mails', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const titulo = `Torta de morango ${sufixo}`;

  // 1. O anunciante cria o anúncio: entra pendente e fica fora do catálogo.
  await entrarComo(page, 'Bruno da Cozinha');
  await page.goto('/anunciante/anuncios/novo');
  await page.getByLabel('Título').fill(titulo);
  await page.getByLabel('Descrição').fill('Torta de 8 fatias, massa amanteigada e morangos frescos.');
  await page.getByLabel('Preço (R$)').fill('41,90');
  await page.getByRole('button', { name: 'Enviar para aprovação' }).click();
  await expect(page).toHaveURL(/\/anunciante\/anuncios\?criado=\d+$/);
  const idAnuncio = new URL(page.url()).searchParams.get('criado')!;
  await expect(page.getByTestId(`meu-anuncio-${idAnuncio}`)).toContainText('Pendente');

  // 2. O administrador aprova e ajusta a taxa de Comida (de 12% para 13%).
  await entrarComo(page, 'Ana Admin');
  try {
    await page.goto('/admin/aprovacoes');
    await page.getByTestId(`pendente-${idAnuncio}`).getByRole('button', { name: 'Aprovar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(`“${titulo}” aprovado`);
    await salvarTaxaComida(page, TAXA_COMIDA_JORNADA_BPS);

    // 3. A cliente compra 2 unidades com Pix e aprova no pagamento simulado (dispara o webhook).
    await entrarComo(page, 'Elisa Cliente');
    await page.goto(`/anuncio/${idAnuncio}`);
    await page.getByRole('link', { name: 'Comprar' }).click();
    await page.getByRole('spinbutton').fill('2');
    await page.getByRole('radio', { name: 'Pix' }).check();
    await page.getByRole('button', { name: 'Ir para o pagamento' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Pagamento simulado' })).toBeVisible();
    const pedidoComida = numeroDoPedido(await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent());
    await expect(page.getByTestId('total-simulado')).toContainText('83,80');
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page.getByTestId(`pedido-${pedidoComida}`).getByTestId('status-pedido')).toHaveText('Pago');

    // Snapshot da taxa no pedido: 13% de R$ 83,80 = R$ 10,894 → R$ 10,89 (meio para cima no centavo).
    expect(lerPedido(pedidoComida)).toEqual({
      taxa_bps: TAXA_COMIDA_JORNADA_BPS,
      subtotal_centavos: 8380,
      taxa_centavos: 1089,
      liquido_centavos: 7291,
      status: 'pago',
    });

    // 4. Serviço com cartão: 2 horas de reparos elétricos (taxa do seed, 15%).
    await page.goto(`/anuncio/${idDoAnuncio('Pequenos reparos elétricos')}`);
    await page.getByRole('link', { name: 'Contratar' }).click();
    await page.getByRole('spinbutton').fill('2');
    await page.getByRole('radio', { name: 'Cartão de crédito' }).check();
    await page.getByRole('button', { name: 'Ir para o pagamento' }).click();
    const pedidoServico = numeroDoPedido(await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent());
    await expect(page.getByTestId('total-simulado')).toContainText('190,00');
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page.getByTestId(`pedido-${pedidoServico}`).getByTestId('status-pedido')).toHaveText('Pago');
    expect(lerPedido(pedidoServico)).toMatchObject({ taxa_bps: 1500, subtotal_centavos: 19000, taxa_centavos: 2850 });

    // 5. Aluguel: 2 noites no apartamento (R$ 310,00 a noite), do dia 4 ao 6 do mês que vem.
    const { mes, dia } = proximoMes();
    const apartamento = idDoAnuncio('Apartamento a 200 m da praia');
    await page.goto(`/anuncio/${apartamento}`);
    await page.getByRole('link', { name: 'Reservar' }).click();
    await page.getByRole('link', { name: /^Próximo mês/ }).click();
    await page.locator(`[data-dia="${dia(4)}"]`).click();
    await expect(page.getByText(/Agora escolha o dia de saída/)).toBeVisible();
    await page.locator(`[data-dia="${dia(6)}"]`).click();
    await expect(page.getByTestId('noites-reserva')).toHaveText('2');
    await expect(page.getByTestId('total-reserva')).toContainText('620,00');
    await page.getByRole('button', { name: 'Reservar e ir para o pagamento' }).click();
    const pedidoAluguel = numeroDoPedido(await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent());
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page.getByTestId(`pedido-${pedidoAluguel}`).getByTestId('status-pedido')).toHaveText('Pago');
    expect(lerPedido(pedidoAluguel)).toMatchObject({ taxa_bps: 1000, subtotal_centavos: 62000, taxa_centavos: 6200 });
    await page.goto(`/anuncio/${apartamento}/reservar?mes=${mes}`);
    await expect(page.locator(`[data-dia="${dia(4)}"]`)).toHaveAccessibleName(/reservado/);

    // 6. Painel do anunciante: Bruno vê a venda de comida com os valores do snapshot (13%).
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante');
    await expect(page.getByRole('heading', { level: 1, name: 'Painel do anunciante' })).toBeVisible();
    const recebido = page.getByTestId(`pedido-recebido-${pedidoComida}`);
    await expect(recebido.getByTestId('status-pedido-recebido')).toHaveText('Pago');
    await expect(recebido).toContainText('83,80');
    await expect(recebido).toContainText('10,89');
    await expect(recebido).toContainText('72,91');
    await expect(page.getByTestId('resumo-vendas')).not.toHaveText('0');

    // 7. Os três pedidos geraram e-mails (cliente e anunciante) na caixa de saída de desenvolvimento.
    await page.goto('/dev/emails');
    await expect(page.getByRole('link', { name: `Anúncio aprovado: ${titulo}` })).toBeVisible();
    for (const numero of [pedidoComida, pedidoServico]) {
      await expect(page.getByRole('link', { name: `Pedido nº ${numero} confirmado` })).toBeVisible();
      await expect(page.getByRole('link', { name: `Nova venda: pedido nº ${numero}` })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: 'Reserva confirmada: Apartamento a 200 m da praia' })).toBeVisible();
    await expect(page.getByRole('link', { name: `Nova venda: pedido nº ${pedidoAluguel}` })).toBeVisible();
  } finally {
    // Devolve a taxa de Comida ao valor do seed: as outras suítes partem dele.
    await entrarComo(page, 'Ana Admin');
    await salvarTaxaComida(page, TAXA_COMIDA_SEED_BPS);
  }
});

// V3 visual-compra · caminho de compra do cliente: reflow a 257 px (360 px com zoom de 140%) nos dois temas,
// calendário legível sem cor e meus pedidos como cartões em tela estreita.
// Cada teste cria os próprios dados (pedido e reservas); as reservas usam o Chalé na serra, dois meses
// à frente, que as outras suítes não tocam.
import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Page } from '@playwright/test';
import { LARGURA_ZOOM_140, semRolagemHorizontal, semRolagemHorizontalEm, semTextoCortado } from './apoio/reflow.ts';

function idDoAnuncio(titulo: string): number {
  const db = new DatabaseSync('./data/e2e.db', { readOnly: true });
  try {
    return Number(db.prepare('SELECT id FROM anuncios WHERE titulo = ?').get(titulo)?.id);
  } finally {
    db.close();
  }
}

/** `AAAA-MM` de daqui a `meses` meses (horário de Brasília) e um dia dele, `AAAA-MM-DD`. */
function mesAFrente(meses: number): { mes: string; dia: (n: number) => string } {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const [ano, mes] = hoje.split('-').map(Number) as [number, number];
  const total = ano * 12 + mes - 1 + meses;
  const alvo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  return { mes: alvo, dia: (n) => `${alvo}-${String(n).padStart(2, '0')}` };
}

const CHALE = 'Chalé na serra para 4 pessoas';

async function entrarComo(page: Page, nome: string) {
  await page.goto('/entrar');
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText(nome);
}

/** Reserva `entrada`→`saida` no Chalé; com `pagar`, aprova no pagamento simulado (senão fica aguardando). */
async function reservarChale(page: Page, entrada: string, saida: string, pagar: boolean) {
  const { mes } = mesAFrente(2);
  await page.goto(`/anuncio/${idDoAnuncio(CHALE)}/reservar?mes=${mes}&entrada=${entrada}&saida=${saida}`);
  // Na nova tentativa do CI o beforeAll roda de novo: se as datas já foram reservadas, nada a fazer.
  const reservar = page.getByRole('button', { name: 'Reservar e ir para o pagamento' });
  if ((await reservar.count()) === 0) return;
  await reservar.click();
  await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
  if (pagar) {
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page).toHaveURL(/\/pedidos\?pedido=\d+/);
  }
}

/** Cria um pedido de comida com Pix pelo checkout e devolve a URL do pagamento simulado. */
async function criarPedido(page: Page): Promise<string> {
  await page.goto(`/checkout/${idDoAnuncio('Marmita de frango com legumes')}`);
  await page.getByRole('button', { name: 'Ir para o pagamento' }).click();
  await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
  return page.url();
}

for (const esquema of ['light', 'dark'] as const) {
  test.describe(`reflow a 257 px, tema ${esquema}`, () => {
    test.use({ colorScheme: esquema, viewport: { width: LARGURA_ZOOM_140, height: 740 } });

    test('checkout, pagamento simulado, reserva e meus pedidos sem rolagem horizontal', async ({ page }) => {
      const chale = idDoAnuncio(CHALE);
      const { mes, dia } = mesAFrente(2);
      await entrarComo(page, 'Elisa Cliente');

      await page.goto(`/checkout/${idDoAnuncio('Marmita de frango com legumes')}`);
      await semRolagemHorizontal(page);
      await semTextoCortado(page, '.checkout, .checkout *');

      const pagamento = await criarPedido(page);
      await semRolagemHorizontal(page);
      await semTextoCortado(page, '.pagamento-simulado h2, .pagamento-simulado .valores dd');

      // Reserva com entrada e saída escolhidas: calendário, resumo e formulário de pagamento à vista.
      await semRolagemHorizontalEm(page, [
        `/anuncio/${chale}/reservar?mes=${mes}&entrada=${dia(20)}&saida=${dia(22)}`,
        '/pedidos',
        pagamento,
      ]);
      await page.goto('/pedidos');
      // O cabeçalho fica só para leitor de tela em tela estreita; o que se confere é o conteúdo de cada cartão.
      await semTextoCortado(page, '.lista-pedidos tbody th, .lista-pedidos tbody td');
    });
  });
}

test.describe('calendário do aluguel', () => {
  // Reserva paga de 10 a 13 (Elisa) e, colada nela, reserva aguardando pagamento de 13 a 15 (Fábio).
  test.beforeAll(async ({ browser }) => {
    const { dia } = mesAFrente(2);
    const elisa = await browser.newPage();
    await entrarComo(elisa, 'Elisa Cliente');
    await reservarChale(elisa, dia(10), dia(13), true);
    await elisa.close();
    const fabio = await browser.newPage();
    await entrarComo(fabio, 'Fábio Cliente');
    await reservarChale(fabio, dia(13), dia(15), false);
    await fabio.close();
  });

  test('dia ocupado tem fundo listrado e marca visível além da cor, e cada dia tem nome acessível com data e estado', async ({
    page,
  }) => {
    const { mes, dia } = mesAFrente(2);
    await entrarComo(page, 'Elisa Cliente');
    await page.goto(`/anuncio/${idDoAnuncio(CHALE)}/reservar?mes=${mes}`);

    const ocupado = page.locator(`[data-dia="${dia(11)}"]`);
    // Nome por extenso: dia da semana, dia, mês e ano, depois o estado da noite.
    await expect(ocupado).toHaveAccessibleName(new RegExp(`^[\\p{L}-]+, 11 de \\p{L}+ de ${mes.slice(0, 4)}, reservado`, 'u'));
    await expect(ocupado.locator('.calendario__marca')).toHaveText('●');
    const fundo = await ocupado.evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(fundo, 'dia ocupado com fundo listrado').toContain('repeating-linear-gradient');
    // A legenda dá a palavra de cada marca.
    await expect(page.getByRole('list', { name: 'Legenda' })).toContainText('● Reservado');
    const livre = page.locator(`[data-dia="${dia(20)}"]`);
    await expect(livre).toHaveAccessibleName(new RegExp(`^[\\p{L}-]+, 20 de \\p{L}+ de ${mes.slice(0, 4)}, livre`, 'u'));

    // Botões de mês com alvo de 44 px.
    const proximo = page.getByRole('link', { name: /^Próximo mês/ });
    const caixa = await proximo.boundingBox();
    expect(caixa?.height ?? 0).toBeGreaterThanOrEqual(44);
  });

  test('a saída de uma reserva que é entrada de outra aparece dividida ao meio', async ({ page }) => {
    const { mes, dia } = mesAFrente(2);
    await entrarComo(page, 'Elisa Cliente');
    await page.goto(`/anuncio/${idDoAnuncio(CHALE)}/reservar?mes=${mes}`);
    const virada = page.locator(`[data-dia="${dia(13)}"]`);
    await expect(virada).toHaveAttribute('data-meio', 'saida-entrada');
    await expect(virada).toHaveAccessibleName(/saída de uma ocupação e entrada de outra/);
    // Entrada depois de noite livre e saída antes de noite livre também se dividem.
    await expect(page.locator(`[data-dia="${dia(10)}"]`)).toHaveAttribute('data-meio', 'entrada');
    await expect(page.locator(`[data-dia="${dia(15)}"]`)).toHaveAttribute('data-meio', 'saida');
    expect(await page.locator(`[data-dia="${dia(12)}"]`).getAttribute('data-meio')).toBeNull();

    // O desenho, não só o atributo: a metade de cima (triângulo) tem o visual da noite anterior.
    const metade = virada.locator('.calendario__manha');
    await expect(metade).toHaveCount(1);
    await expect(metade).toHaveClass(/calendario__dia--reservado/);
    const desenho = await metade.evaluate((el) => {
      const estilo = getComputedStyle(el);
      const caixa = el.getBoundingClientRect();
      const dia = el.parentElement!.getBoundingClientRect();
      return {
        recorte: estilo.clipPath,
        fundo: estilo.backgroundColor,
        fundoDoDia: getComputedStyle(el.parentElement!).backgroundColor,
        cobre: caixa.width >= dia.width - 2 && caixa.height >= dia.height - 2,
      };
    });
    expect(desenho.recorte, 'metade recortada na diagonal').toContain('polygon');
    expect(desenho.cobre, 'a metade ocupa a caixa do dia antes do recorte').toBe(true);
    expect(desenho.fundo, 'a metade tem a cor da noite anterior, não a do dia').not.toBe(desenho.fundoDoDia);
    await expect(page.locator(`[data-dia="${dia(10)}"] .calendario__manha`)).toHaveClass(/calendario__dia--livre/);
    await expect(page.locator(`[data-dia="${dia(12)}"] .calendario__manha`)).toHaveCount(0);
  });
});

test.describe('meus pedidos', () => {
  test('a 360 px cada linha vira cartão com o rótulo de cada campo; a 1280 px é tabela', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/pedidos');
    const tabela = page.getByRole('table', { name: 'Meus pedidos' });
    await expect(tabela.getByRole('columnheader', { name: 'Total' })).toBeVisible();
    // A tabela cabe na largura do desktop: data, chip e botões não empurram a página para o lado.
    await semRolagemHorizontal(page);

    await page.setViewportSize({ width: 360, height: 740 });
    // Cabeçalho só para leitor de tela (recortado em 1 px); cada linha é um bloco (cartão).
    await expect(tabela.getByRole('columnheader', { name: 'Total' })).toHaveCount(1);
    const cabecalho = await tabela.locator('thead').boundingBox();
    expect(cabecalho?.width ?? 0).toBeLessThanOrEqual(1);
    const linha = tabela.locator('tbody tr').first();
    expect(await linha.evaluate((el) => getComputedStyle(el).display)).toBe('block');
    const celula = tabela.locator('td[data-rotulo="Total"]').first();
    const rotulo = await celula.evaluate((el) => getComputedStyle(el, '::before').content);
    expect(rotulo).toBe('"Total"');
  });
});

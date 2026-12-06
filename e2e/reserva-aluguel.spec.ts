import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Page } from '@playwright/test';

// Roda depois de fundacao.spec.ts e pagamentos.spec.ts (ordem alfabética, 1 worker): aqueles contam os
// e-mails e os pedidos do seed. As datas são do mês que vem (relativas ao dia da execução).

function idDoAnuncio(titulo: string): number {
  const db = new DatabaseSync('./data/e2e.db', { readOnly: true });
  try {
    return Number(db.prepare('SELECT id FROM anuncios WHERE titulo = ?').get(titulo)?.id);
  } finally {
    db.close();
  }
}

/** `AAAA-MM` do mês seguinte ao de hoje (horário de Brasília) e um dia dele, `AAAA-MM-DD`. */
function proximoMes(): { mes: string; dia: (n: number) => string } {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const [ano, mes] = hoje.split('-').map(Number) as [number, number];
  const total = ano * 12 + mes;
  const alvo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  return { mes: alvo, dia: (n) => `${alvo}-${String(n).padStart(2, '0')}` };
}

async function entrarComo(page: Page, nome: string) {
  await page.goto('/entrar');
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText(nome);
}

function diaDoCalendario(page: Page, data: string) {
  return page.locator(`[data-dia="${data}"]`);
}

test.describe('reserva de aluguel com calendário', () => {
  test('cliente reserva 3 noites, paga no modo simulado e as datas ficam ocupadas; outra tentativa é recusada', async ({
    browser,
    page,
  }) => {
    const casa = idDoAnuncio('Casa de campo com piscina');
    const { mes, dia } = proximoMes();

    // Fábio abre o calendário e escolhe as MESMAS datas, mas ainda não confirma.
    const contextoFabio = await browser.newContext();
    const fabio = await contextoFabio.newPage();
    await entrarComo(fabio, 'Fábio Cliente');
    await fabio.goto(`/anuncio/${casa}/reservar?mes=${mes}&entrada=${dia(10)}&saida=${dia(13)}`);
    await expect(fabio.getByTestId('noites-reserva')).toHaveText('3');

    // Elisa reserva 3 noites (10 a 13) pelo caminho do cliente: página do anúncio → Reservar → calendário.
    await entrarComo(page, 'Elisa Cliente');
    await page.goto(`/anuncio/${casa}`);
    await page.getByRole('link', { name: 'Reservar' }).click();
    await expect(page).toHaveURL(`/anuncio/${casa}/reservar`);
    await expect(page.getByRole('heading', { level: 1, name: 'Reservar datas' })).toBeVisible();
    await page.getByRole('link', { name: /^Próximo mês/ }).click();
    await expect(page).toHaveURL(new RegExp(`mes=${mes}`));
    await diaDoCalendario(page, dia(10)).click();
    await expect(page.getByText(/Agora escolha o dia de saída/)).toBeVisible();
    await diaDoCalendario(page, dia(13)).click();
    await expect(page.getByTestId('noites-reserva')).toHaveText('3');
    await expect(page.getByTestId('total-reserva')).toContainText('2.040,00'); // 3 × R$ 680,00
    await expect(page.getByText(/Taxa da plataforma: .*10%/)).toBeVisible(); // só informação
    await page.getByRole('button', { name: 'Reservar e ir para o pagamento' }).click();

    await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
    await expect(page.getByTestId('total-simulado')).toContainText('2.040,00');
    const cabecalho = await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent();
    const pedido = Number(/nº (\d+)/.exec(cabecalho ?? '')?.[1]);

    // Enquanto aguarda o pagamento, as datas já aparecem como reserva em andamento.
    await page.goto(`/anuncio/${casa}/reservar?mes=${mes}`);
    await expect(diaDoCalendario(page, dia(11))).toHaveAccessibleName(/reserva aguardando pagamento/);

    await page.goto('/pedidos');
    await page.getByTestId(`pedido-${pedido}`).getByRole('button', { name: 'Pagar' }).click();
    await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
    await expect(page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido')).toHaveText('Pago');
    await expect(page.getByTestId(`pedido-${pedido}`)).toContainText(`10/${mes.slice(5)}/${mes.slice(0, 4)}`);

    // Datas pagas: ocupadas no calendário (a noite da saída segue livre).
    await page.goto(`/anuncio/${casa}/reservar?mes=${mes}`);
    for (const n of [10, 11, 12]) {
      await expect(diaDoCalendario(page, dia(n))).toHaveAccessibleName(/, reservado/);
      await expect(diaDoCalendario(page, dia(n)).locator('a')).toHaveCount(0);
    }
    await expect(diaDoCalendario(page, dia(14))).toHaveAccessibleName(/, livre/);

    // E-mail de reserva confirmada (modelo genérico) para o cliente.
    await page.goto('/dev/emails');
    await expect(page.getByRole('link', { name: /^Reserva confirmada: Casa de campo/ })).toBeVisible();

    // Fábio confirma as mesmas datas: o servidor recusa com mensagem clara e nada é criado.
    await fabio.getByRole('button', { name: 'Reservar e ir para o pagamento' }).click();
    await expect(fabio).toHaveURL(new RegExp(`/anuncio/${casa}/reservar\\?erro=indisponivel`));
    await expect(fabio.getByRole('main').getByRole('alert')).toContainText('já foi reservada ou está bloqueada');
    await fabio.goto('/pedidos');
    // Nenhum pedido da casa foi criado (V3: cada pedido é uma linha da tabela, não mais um cartão com título).
    await expect(fabio.getByTestId(/^pedido-\d+$/)).not.toHaveCount(0);
    await expect(fabio.getByTestId(/^pedido-\d+$/).filter({ hasText: 'Casa de campo' })).toHaveCount(0);

    // A saída de uma reserva pode ser a entrada de outra: Fábio reserva 13 a 15 sem erro.
    await fabio.goto(`/anuncio/${casa}/reservar?mes=${mes}&entrada=${dia(13)}&saida=${dia(15)}`);
    await fabio.getByRole('button', { name: 'Reservar e ir para o pagamento' }).click();
    await expect(fabio).toHaveURL(/\/pagamento\/simulado\/sim_/);
    await contextoFabio.close();
  });

  test('anunciante bloqueia datas e o cliente não consegue selecioná-las; reserva paga não é desbloqueada', async ({
    browser,
    page,
  }) => {
    const apartamento = idDoAnuncio('Apartamento a 200 m da praia');
    const casa = idDoAnuncio('Casa de campo com piscina');
    const { mes, dia } = proximoMes();

    await entrarComo(page, 'Diego Temporada');
    await page.getByRole('link', { name: 'Calendário' }).click();
    await expect(page).toHaveURL(/\/anunciante\/calendario/);
    await page.getByRole('link', { name: 'Apartamento a 200 m da praia' }).click();
    await page.getByLabel('Primeira noite').fill(dia(20));
    await page.getByLabel('Dia da saída').fill(dia(23));
    await page.getByRole('button', { name: 'Bloquear datas', exact: true }).click();
    await expect(page.getByRole('status')).toContainText('Datas bloqueadas.');
    await page.goto(`/anunciante/calendario?anuncio=${apartamento}&mes=${mes}`);
    await expect(diaDoCalendario(page, dia(21))).toHaveAccessibleName(/bloqueado pelo anunciante/);
    await expect(page.getByTestId('ocupacoes')).toContainText('Bloqueio seu');

    // O cliente não consegue selecionar os dias bloqueados (não são links)...
    const contextoCliente = await browser.newContext();
    const cliente = await contextoCliente.newPage();
    await entrarComo(cliente, 'Elisa Cliente');
    await cliente.goto(`/anuncio/${apartamento}/reservar?mes=${mes}`);
    for (const n of [20, 21, 22]) {
      await expect(diaDoCalendario(cliente, dia(n))).toHaveAccessibleName(/bloqueado pelo anunciante/);
      await expect(diaDoCalendario(cliente, dia(n)).locator('a')).toHaveCount(0);
      expect(await diaDoCalendario(cliente, dia(n)).evaluate((el) => el.tagName)).toBe('SPAN');
    }
    // ...nem pela URL: período com noite bloqueada não mostra o formulário de pagamento.
    await cliente.goto(`/anuncio/${apartamento}/reservar?mes=${mes}&entrada=${dia(19)}&saida=${dia(21)}`);
    await expect(cliente.getByRole('main').getByRole('alert')).toContainText('já foi reservada ou está bloqueada');
    await expect(cliente.getByRole('button', { name: 'Reservar e ir para o pagamento' })).toHaveCount(0);
    // A saída no primeiro dia bloqueado é permitida (a noite da saída não conta): 18 → 20.
    await cliente.goto(`/anuncio/${apartamento}/reservar?mes=${mes}&entrada=${dia(18)}`);
    await expect(diaDoCalendario(cliente, dia(20))).toHaveAccessibleName(/pode ser a data de saída/);
    await diaDoCalendario(cliente, dia(20)).click();
    await expect(cliente.getByTestId('noites-reserva')).toHaveText('2');
    await contextoCliente.close();

    // Desbloquear libera as datas.
    await page.goto(`/anunciante/calendario?anuncio=${apartamento}&mes=${mes}`);
    await page.getByLabel('Primeira noite').fill(dia(20));
    await page.getByLabel('Dia da saída').fill(dia(23));
    await page.getByRole('button', { name: 'Desbloquear datas' }).click();
    await expect(page.getByRole('status')).toContainText('Datas desbloqueadas.');
    await expect(diaDoCalendario(page, dia(21))).toHaveAccessibleName(/, livre/);

    // Reserva paga (do teste anterior, Casa de campo 10→13) não pode ser desbloqueada.
    await page.goto(`/anunciante/calendario?anuncio=${casa}&mes=${mes}`);
    await expect(page.getByTestId('ocupacoes')).toContainText('Reserva paga');
    await page.getByLabel('Primeira noite').fill(dia(11));
    await page.getByLabel('Dia da saída').fill(dia(12));
    await page.getByRole('button', { name: 'Desbloquear datas' }).click();
    await expect(page.locator('p[role="alert"]')).toContainText('reserva paga');
    await expect(diaDoCalendario(page, dia(11))).toHaveAccessibleName(/, reservado/);
  });

  test('só anunciante abre o calendário do anunciante e só cliente reserva', async ({ page }) => {
    const casa = idDoAnuncio('Casa de campo com piscina');
    await entrarComo(page, 'Elisa Cliente');
    expect((await page.goto('/anunciante/calendario'))?.status()).toBe(403);
    await entrarComo(page, 'Diego Temporada');
    expect((await page.goto(`/anuncio/${casa}/reservar`))?.status()).toBe(403);
    expect((await page.goto('/anuncio/999999/reservar'))?.status()).toBeGreaterThanOrEqual(400);
  });
});

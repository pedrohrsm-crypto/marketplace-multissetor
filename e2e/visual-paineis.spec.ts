// V4 visual-paineis · painéis do anunciante e do administrador e caixa de saída de e-mails:
// reflow a 257 px (360 px com zoom de 140%) nos dois temas, casca com item ativo e gaveta, motivo com contador,
// taxa mostrada vinda do banco e um só mapa de rótulos de status.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { LARGURA_ZOOM_140, semRolagemHorizontal, semTextoCortado } from './apoio/reflow.ts';

async function entrarComo(page: Page, nome: string) {
  await page.goto('/entrar');
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText(nome);
}

function consultarBanco<T>(sql: string): T[] {
  const db = new DatabaseSync('./data/e2e.db', { readOnly: true });
  try {
    return db.prepare(sql).all() as T[];
  } finally {
    db.close();
  }
}

/** Garante ao menos uma venda paga do Bruno (a suíte roda sozinha ou depois das outras): Elisa compra uma marmita. */
async function garantirVendaDoBruno(browser: Browser) {
  const [anuncio] = consultarBanco<{ id: number }>("SELECT id FROM anuncios WHERE titulo = 'Marmita de frango com legumes'");
  const contexto = await browser.newContext();
  const page = await contexto.newPage();
  await entrarComo(page, 'Elisa Cliente');
  await page.goto(`/checkout/${Number(anuncio?.id)}`);
  await page.getByRole('button', { name: 'Ir para o pagamento' }).click();
  await expect(page).toHaveURL(/\/pagamento\/simulado\/sim_/);
  await page.getByRole('button', { name: 'Aprovar pagamento' }).click();
  await expect(page).toHaveURL(/\/pedidos\?pedido=\d+/);
  await contexto.close();
}

/** Primeiro e-mail da caixa de saída (a prévia é uma das telas da frente). */
function idDeUmEmail(): number {
  const [linha] = consultarBanco<{ id: number }>('SELECT id FROM emails ORDER BY id LIMIT 1');
  if (!linha) throw new Error('Caixa de e-mails vazia: as suítes anteriores deveriam ter gravado e-mails.');
  return Number(linha.id);
}

/** Cada perfil e as telas que a frente reformou. */
const TELAS = [
  { perfil: 'Bruno da Cozinha', caminhos: ['/anunciante', '/anunciante?status=pago', '/anunciante/anuncios', '/anunciante/anuncios/novo'] },
  { perfil: 'Diego Temporada', caminhos: ['/anunciante', '/anunciante/anuncios', '/anunciante/calendario'] },
  { perfil: 'Ana Admin', caminhos: ['/admin/aprovacoes', '/admin/taxas'] },
] as const;

for (const esquema of ['light', 'dark'] as const) {
  test.describe(`reflow a 257 px, tema ${esquema}`, () => {
    test.use({ colorScheme: esquema, viewport: { width: LARGURA_ZOOM_140, height: 740 } });
    test.beforeAll(async ({ browser }) => {
      await garantirVendaDoBruno(browser);
    });

    for (const { perfil, caminhos } of TELAS) {
      test(`painéis de ${perfil} sem rolagem horizontal`, async ({ page }) => {
        await entrarComo(page, perfil);
        for (const caminho of caminhos) {
          await page.goto(caminho);
          await semRolagemHorizontal(page);
          await semTextoCortado(page, '.painel__lateral *, .painel-liquido *, .item-anuncio *, .tabela-painel tbody *');
        }
        // Com a gaveta do painel aberta o reflow continua.
        await page.getByRole('button', { name: 'Seções do painel' }).click();
        await semRolagemHorizontal(page);
      });
    }

    test('caixa de saída de e-mails e prévia sem rolagem horizontal', async ({ page }) => {
      for (const caminho of ['/dev/emails', `/dev/emails/${idDeUmEmail()}`]) {
        await page.goto(caminho);
        await semRolagemHorizontal(page);
        await semTextoCortado(page, 'tbody *, .dados--cartao *, .selo-previa, .filtro *');
      }
    });
  });
}

test.describe('casca do painel', () => {
  test('desktop: barra lateral com o item da rota em aria-current e alvos de 44 px', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante/anuncios/novo');
    const nav = page.getByRole('navigation', { name: 'Menu do painel' });
    await expect(nav).toBeVisible();
    await expect(page.getByRole('button', { name: 'Seções do painel' })).toBeHidden();
    // A rota filha ainda marca "Meus anúncios"; o "Painel" (raiz) não fica marcado junto.
    await expect(nav.getByRole('link', { name: 'Meus anúncios' })).toHaveAttribute('aria-current', 'page');
    await expect(nav.getByRole('link', { name: 'Painel' })).not.toHaveAttribute('aria-current', 'page');
    for (const link of await nav.getByRole('link').all()) {
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/taxas');
    const navAdmin = page.getByRole('navigation', { name: 'Menu do painel' });
    await expect(navAdmin.getByRole('link', { name: 'Taxas' })).toHaveAttribute('aria-current', 'page');
    await expect(navAdmin.getByRole('link', { name: 'Aprovações' })).not.toHaveAttribute('aria-current', 'page');
  });

  test('celular: vira gaveta; abre com foco no primeiro item, Esc fecha e devolve o foco', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await entrarComo(page, 'Diego Temporada');
    await page.goto('/anunciante/calendario');
    const botao = page.getByRole('button', { name: 'Seções do painel' });
    const nav = page.getByRole('navigation', { name: 'Menu do painel' });
    await expect(botao).toHaveAttribute('aria-expanded', 'false');
    await expect(nav).toBeHidden();

    await botao.click();
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await expect(nav.getByRole('link', { name: 'Painel' })).toBeFocused();
    await expect(nav.getByRole('link', { name: 'Calendário' })).toHaveAttribute('aria-current', 'page');
    for (const link of await nav.getByRole('link').all()) {
      expect((await link.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }

    await page.keyboard.press('Escape');
    await expect(botao).toBeFocused();
    await expect(nav).toBeHidden();

    await botao.click();
    await nav.getByRole('link', { name: 'Meus anúncios' }).click();
    await expect(page).toHaveURL('/anunciante/anuncios');
    await expect(nav).toBeHidden();
  });

  test('quem não é do papel não vê a casca (a página responde 403)', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    expect((await page.goto('/anunciante'))?.status()).toBe(403);
    await expect(page.getByRole('navigation', { name: 'Menu do painel' })).toHaveCount(0);
  });
});

test.describe('painel do anunciante', () => {
  test.beforeAll(async ({ browser }) => {
    await garantirVendaDoBruno(browser);
  });

  test('tabela de pedidos em cartões a 360 px, cada campo com o seu rótulo', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante');
    const linha = page.getByTestId(/^pedido-recebido-/).first();
    await expect(linha).toBeVisible();
    for (const rotulo of ['Cliente', 'Status', 'Bruto', 'Taxa', 'Líquido']) {
      const rotuloDaCelula = await linha.locator(`td[data-rotulo="${rotulo}"]`).evaluate((el) =>
        getComputedStyle(el, '::before').content,
      );
      expect(rotuloDaCelula).toBe(`"${rotulo}"`);
    }
  });

  test('a taxa de cada pedido vem do banco e a conta fecha: bruto = taxa + líquido', async ({ page }) => {
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante');
    const linhas = page.getByTestId(/^pedido-recebido-/);
    expect(await linhas.count()).toBeGreaterThan(0);
    const primeira = linhas.first();
    const id = Number((await primeira.getAttribute('data-testid'))?.replace('pedido-recebido-', ''));
    const [pedido] = consultarBanco<{ taxa_bps: number }>(`SELECT taxa_bps FROM pedidos WHERE id = ${id}`);
    const esperado = `(${(Number(pedido?.taxa_bps) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%)`;
    await expect(primeira.locator('td[data-rotulo="Taxa"]')).toContainText(esperado);
    await expect(page.getByText('taxa congelada no pedido')).toBeVisible();

    // A conta fecha em centavos inteiros em todas as linhas: bruto = taxa + líquido.
    const emCentavos = async (linha: Locator, rotulo: string) =>
      Number(((await linha.locator(`td[data-rotulo="${rotulo}"] .dinheiro`).textContent()) ?? '').replace(/\D/g, ''));
    for (const linha of await linhas.all()) {
      const [bruto, taxa, liquido] = [await emCentavos(linha, 'Bruto'), await emCentavos(linha, 'Taxa'), await emCentavos(linha, 'Líquido')];
      expect(bruto, `linha ${await linha.getAttribute('data-testid')}`).toBe(taxa + liquido);
    }
  });

  test('pendente em chip neutro com relógio; rejeitado em chip de erro com o motivo à vista', async ({ page }) => {
    await entrarComo(page, 'Carla Serviços');
    await page.goto('/anunciante/anuncios');
    const rejeitado = page.getByTestId(/^meu-anuncio-/).filter({ hasText: 'Serviço sem descrição clara' });
    await expect(rejeitado.locator('.etiqueta--rejeitado')).toContainText('Rejeitado');
    await expect(rejeitado).toContainText('Descrição insuficiente');

    // O seed tem "Kit sopa da semana", pendente, do Bruno.
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante/anuncios');
    const pendente = page.getByTestId(/^meu-anuncio-/).filter({ hasText: 'Kit sopa da semana' }).locator('.etiqueta--pendente');
    await expect(pendente).toContainText('Pendente de aprovação');
    await expect(pendente.locator('svg')).toHaveCount(1);
  });
});

test.describe('administração', () => {
  test('motivo da rejeição: textarea obrigatória com contador e descrição acessível', async ({ page }) => {
    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/aprovacoes');
    const item = page.getByTestId(/^pendente-/).first();
    await expect(item).toBeVisible();
    const motivo = item.getByLabel('Motivo da rejeição');
    await expect(motivo).toHaveAttribute('required', '');
    const ids = (await motivo.getAttribute('aria-describedby'))?.split(' ') ?? [];
    expect(ids.length).toBeGreaterThanOrEqual(2);
    for (const id of ids) await expect(page.locator(`[id="${id}"]`)).toBeVisible();
    const max = Number(await motivo.getAttribute('maxlength'));
    const contador = item.getByTestId(/^contador-motivo-/);
    await expect(contador).toHaveText(`0/${max}`);
    await motivo.fill('Faltam fotos e detalhes.');
    await expect(contador).toHaveText(`${'Faltam fotos e detalhes.'.length}/${max}`);
  });

  test('taxa atual em mono vem do banco; campo e botão de 44 px', async ({ page }) => {
    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/taxas');
    const taxas = consultarBanco<{ slug: string; taxa_bps: number }>('SELECT slug, taxa_bps FROM setores');
    expect(taxas.length).toBe(3);
    for (const { slug, taxa_bps } of taxas) {
      const linha = page.getByTestId(`taxa-${slug}`);
      const esperado = `${(Number(taxa_bps) / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
      await expect(linha.locator('.taxa-atual')).toHaveText(esperado);
      expect(await linha.locator('.taxa-atual').evaluate((el) => getComputedStyle(el).fontFamily)).toMatch(/mono/i);
      expect((await linha.locator('input[name="taxa_bps"]').boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect((await linha.getByRole('button', { name: 'Salvar' }).boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
  });
});

test.describe('um só mapa de rótulos de status', () => {
  test('"Aguardando pagamento" só aparece em components/ChipStatus.tsx (app/ e components/)', () => {
    const achados: string[] = [];
    const varrer = (pasta: string) => {
      for (const nome of readdirSync(pasta)) {
        const caminho = join(pasta, nome);
        if (statSync(caminho).isDirectory()) varrer(caminho);
        else if (/\.tsx?$/.test(nome) && readFileSync(caminho, 'utf8').includes('Aguardando pagamento')) achados.push(caminho);
      }
    };
    for (const pasta of ['app', 'components']) varrer(pasta);
    expect(achados).toEqual([join('components', 'ChipStatus.tsx')]);
  });
});

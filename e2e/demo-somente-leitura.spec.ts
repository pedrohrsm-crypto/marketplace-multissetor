// F8 · App rodando com DEMO_SOMENTE_LEITURA=1 (projeto "demo" do playwright.config.ts, porta própria).
// As telas de cada papel abrem com o seed; toda tentativa de gravar vai para a página de aviso;
// nada é escrito em disco.
import { existsSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { LARGURA_ZOOM_140, semRolagemHorizontal, semTextoCortado } from './apoio/reflow.ts';
import { BANCO_PROIBIDO_DEMO } from './demo-constantes.ts';

const MENSAGEM = 'Demonstração somente leitura — rode localmente para testar o fluxo completo';

async function entrarComo(page: Page, nome: string) {
  await page.goto('/entrar');
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText(nome);
}

async function conferirFaixa(page: Page) {
  await expect(page.getByTestId('faixa-demo')).toContainText('Demonstração somente leitura · dados fictícios');
}

test.describe('demonstração somente leitura', () => {
  test('home e catálogo abrem com o seed e a faixa', async ({ page }) => {
    await page.goto('/');
    await conferirFaixa(page);
    await expect(page.getByText('Marmita de frango com legumes').first()).toBeVisible();
    await page.goto('/setor/aluguel');
    await conferirFaixa(page);
    await expect(page.getByText('Chalé na serra para 4 pessoas')).toBeVisible();
  });

  // A demo nasce com Comida em 13% (como depois do ajuste da jornada); fora dela a Comida segue em 12%.
  test('/setor/comida mostra a taxa vigente de 13%', async ({ page }) => {
    await page.goto('/setor/comida');
    await expect(page.getByText('Taxa vigente da plataforma: 13%')).toBeVisible();
  });

  test('anunciante e administrador veem os próprios painéis', async ({ page }) => {
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante');
    await conferirFaixa(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goto('/anunciante/anuncios');
    await expect(page.getByText('Kit sopa da semana')).toBeVisible();

    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/aprovacoes');
    await conferirFaixa(page);
    await expect(page.getByText('Kit sopa da semana')).toBeVisible();
    await page.goto('/admin/taxas');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  });

  test('/dev/emails mostra a caixa de saída do seed', async ({ page }) => {
    await page.goto('/dev/emails');
    await conferirFaixa(page);
    await expect(page.getByRole('link', { name: 'Boas-vindas, Elisa Cliente' })).toBeVisible();
  });

  test('comprar leva à mensagem de somente leitura e nada é gravado', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    await page.goto('/setor/comida');
    await page.getByRole('link', { name: 'Marmita de frango com legumes' }).first().click();
    await page.getByRole('link', { name: 'Comprar' }).click();
    await page.getByRole('spinbutton').fill('2');
    await page.getByRole('radio', { name: 'Pix' }).check();
    await page.getByRole('button', { name: 'Ir para o pagamento' }).click();

    await expect(page).toHaveURL('/demo-somente-leitura');
    await expect(page.getByText(MENSAGEM)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Como rodar localmente (README)' })).toHaveAttribute(
      'href',
      /github\.com\/pedrohrsm-crypto\/marketplace-multissetor#como-rodar$/,
    );

    await page.goto('/pedidos');
    await expect(page.getByText('Você ainda não fez pedidos.')).toBeVisible();
  });

  test('administrador não muda a taxa', async ({ page }) => {
    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/taxas');
    const campo = page.getByRole('spinbutton').first();
    const antes = await campo.inputValue();
    await campo.fill('2000');
    await page.getByRole('button', { name: /Salvar/ }).first().click();
    await expect(page).toHaveURL('/demo-somente-leitura');
    await page.goto('/admin/taxas');
    await expect(page.getByRole('spinbutton').first()).toHaveValue(antes);
  });

  test('webhook responde 403', async ({ request }) => {
    const resposta = await request.post('/api/webhooks/pagamentos?data.id=sim_x&type=payment', {
      data: { type: 'payment', data: { id: 'sim_x' } },
    });
    expect(resposta.status()).toBe(403);
  });

  // V1 visual-base: o primitivo Estado não transborda a 257 px (360 px com zoom de 140%) nem a 320 px.
  test('página de aviso sem rolagem horizontal a 257 e 320 px', async ({ page }) => {
    for (const largura of [LARGURA_ZOOM_140, 320]) {
      await page.setViewportSize({ width: largura, height: 740 });
      await page.goto('/demo-somente-leitura');
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await semRolagemHorizontal(page);
      await semTextoCortado(page, '.estado, .estado *');
    }
  });

  // DATABASE_PATH aponta para um arquivo inexistente: as telas acima só abriram porque o banco veio da
  // memória (obterBanco() lançaria "não existe"). Aqui fica provado que ninguém criou o arquivo.
  test('DATABASE_PATH continua inexistente depois de navegar e tentar gravar', () => {
    expect(existsSync(BANCO_PROIBIDO_DEMO)).toBe(false);
  });
});

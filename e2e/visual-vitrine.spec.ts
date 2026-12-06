// V2 visual-vitrine · vitrine do cliente: reflow a 257 px (360 px com zoom de 140%), abas e pílulas com aria-current.
import { expect, test } from '@playwright/test';
import { LARGURA_ZOOM_140, semRolagemHorizontal, semTextoCortado } from './apoio/reflow.ts';

for (const esquema of ['light', 'dark'] as const) {
  test.describe(`reflow a 257 px, tema ${esquema}`, () => {
    test.use({ colorScheme: esquema, viewport: { width: LARGURA_ZOOM_140, height: 740 } });

    test('início, catálogo e anúncio sem rolagem horizontal', async ({ page }) => {
      await page.goto('/');
      await semRolagemHorizontal(page);
      await semTextoCortado(page, '.marca, .cartao, .entrada');

      await page.goto('/setor/comida');
      await semRolagemHorizontal(page);
      await semTextoCortado(page, '.cartao, .abas-setor__lista a');

      await page.goto('/setor/comida');
      await page.getByTestId('catalogo').getByRole('link').first().click();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await semRolagemHorizontal(page);
      await semTextoCortado(page, '.anuncio__cartao, .anuncio__cartao *');
    });
  });
}

test.describe('catálogo por setor', () => {
  test('aba e pílula do cabeçalho do setor atual levem aria-current', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/setor/servicos');
    const abas = page.getByRole('navigation', { name: 'Setores' });
    await expect(abas.getByRole('link', { name: 'Serviços' })).toHaveAttribute('aria-current', 'page');
    await expect(abas.getByRole('link', { name: 'Comida' })).not.toHaveAttribute('aria-current', 'page');
    const cabecalho = page.getByRole('navigation', { name: 'Navegação principal' });
    await expect(cabecalho.getByRole('link', { name: 'Serviços' })).toHaveAttribute('aria-current', 'page');
    await expect(cabecalho.getByRole('link', { name: 'Aluguel por temporada' })).not.toHaveAttribute('aria-current', 'page');
  });

  test('cartão: um só link por anúncio, com alvo no cartão inteiro', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/setor/comida');
    const cartoes = page.getByTestId('catalogo').getByRole('article');
    const primeiro = cartoes.first();
    await expect(primeiro.getByRole('link')).toHaveCount(1);
    // O alvo do link é o cartão inteiro: um clique no canto da área da imagem também abre o anúncio.
    await primeiro.click({ position: { x: 4, y: 4 } });
    await expect(page).toHaveURL(/\/anuncio\/\d+$/);
  });

  test('anúncio a 360 px: a ação principal cabe na primeira tela', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/setor/comida');
    await page.getByTestId('catalogo').getByRole('link', { name: 'Lasanha de berinjela' }).click();
    const acao = page.getByRole('link', { name: 'Comprar' });
    await expect(acao).toBeInViewport({ ratio: 1 });
  });
});

// V1 visual-base · cabeçalho: gaveta acessível no celular e reflow a 257 px (360 px com zoom de 140%).
import { expect, test } from '@playwright/test';
import { LARGURA_ZOOM_140, semRolagemHorizontal, semTextoCortado } from './apoio/reflow.ts';

test.describe('cabeçalho no celular', () => {
  test('gaveta: abre com foco no primeiro item, Esc fecha e devolve o foco, link fecha', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const menu = page.getByRole('button', { name: 'Menu' });
    const navegacao = page.getByRole('navigation', { name: 'Navegação principal' });
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(navegacao).toBeHidden();

    await menu.click();
    await expect(menu).toHaveAttribute('aria-expanded', 'true');
    await expect(navegacao.getByRole('link', { name: 'Comida' })).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
    await expect(menu).toBeFocused();
    await expect(navegacao).toBeHidden();

    await menu.click();
    await navegacao.getByRole('link', { name: 'Serviços' }).click();
    await expect(page).toHaveURL('/setor/servicos');
    await expect(menu).toHaveAttribute('aria-expanded', 'false');
  });

  test('sem sessão: um só "Entrar" à vista, com a gaveta fechada ou aberta', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto('/');
    const entrar = page.getByRole('banner').getByRole('link', { name: 'Entrar' });
    await expect(entrar.filter({ visible: true })).toHaveCount(1);
    await page.getByRole('button', { name: 'Menu' }).click();
    await expect(entrar.filter({ visible: true })).toHaveCount(1);
  });

  test('reflow a 257 px: início sem sessão sem rolagem horizontal e logotipo inteiro', async ({ page }) => {
    await page.setViewportSize({ width: LARGURA_ZOOM_140, height: 740 });
    await page.goto('/');
    await semRolagemHorizontal(page);
    await semTextoCortado(page, '.marca');
  });
});

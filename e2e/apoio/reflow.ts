// V1 visual-base · guarda de reflow (WCAG 1.4.10): 257 px = 360 px com zoom de 140%.
import { expect, type Page } from '@playwright/test';

export const LARGURA_ZOOM_140 = 257;

/** A página não pode rolar na horizontal. */
export async function semRolagemHorizontal(page: Page) {
  const { rolagem, janela } = await page.evaluate(() => ({
    rolagem: document.documentElement.scrollWidth,
    janela: window.innerWidth,
  }));
  expect(rolagem, `scrollWidth ${rolagem} > innerWidth ${janela}`).toBeLessThanOrEqual(janela);
}

/** Nenhum elemento do seletor pode cortar o próprio texto (scrollWidth maior que a caixa). */
export async function semTextoCortado(page: Page, seletor: string) {
  const cortes = await page.$$eval(seletor, (els) =>
    els.filter((el) => el.scrollWidth > el.clientWidth + 1).map((el) => `${el.className}: ${el.scrollWidth}/${el.clientWidth}`),
  );
  expect(cortes, 'texto cortado').toEqual([]);
}

/** V2 visual-vitrine: abre cada caminho e confere que a página não rola na horizontal. */
export async function semRolagemHorizontalEm(page: Page, caminhos: string[]) {
  for (const caminho of caminhos) {
    await page.goto(caminho);
    await semRolagemHorizontal(page);
  }
}

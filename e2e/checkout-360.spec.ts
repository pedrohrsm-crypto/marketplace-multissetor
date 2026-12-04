import { DatabaseSync } from 'node:sqlite';
import { expect, test } from '@playwright/test';

// Roda depois de fundacao.spec.ts (ordem alfabética, 1 worker): aquele conta os e-mails do seed.
// Guarda de #18: a 360 px o círculo do rádio fica à esquerda do rótulo, em linha reta, no checkout.

function idDoAnuncio(titulo: string): number {
  const db = new DatabaseSync('./data/e2e.db', { readOnly: true });
  try {
    return Number(db.prepare('SELECT id FROM anuncios WHERE titulo = ?').get(titulo)?.id);
  } finally {
    db.close();
  }
}

test('checkout a 360 px: círculo dos rádios à esquerda do rótulo, sem quebra de linha', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/entrar');
  await page.getByRole('button', { name: 'Entrar como Elisa Cliente' }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText('Elisa Cliente');
  await page.goto(`/checkout/${idDoAnuncio('Marmita de frango com legumes')}`);

  for (const nome of ['Pix', 'Cartão de crédito']) {
    const radio = page.getByRole('radio', { name: nome });
    const opcao = page.locator('label.opcao').filter({ has: radio });
    const caixaRadio = await radio.boundingBox();
    const caixaOpcao = await opcao.boundingBox();
    expect(caixaRadio, `${nome}: rádio visível`).not.toBeNull();
    expect(caixaOpcao, `${nome}: opção visível`).not.toBeNull();
    // Círculo colado à esquerda da linha, e não esticado até o centro.
    expect(caixaRadio!.x - caixaOpcao!.x, `${nome}: recuo à esquerda`).toBeLessThan(8);
    expect(caixaRadio!.width, `${nome}: largura do círculo`).toBeLessThan(32);
    // Rótulo numa linha só: altura da opção próxima à de uma linha de texto.
    expect(caixaOpcao!.height, `${nome}: altura da opção`).toBeLessThan(40);
  }
});

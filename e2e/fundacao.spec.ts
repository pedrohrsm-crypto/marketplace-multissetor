import { expect, test } from '@playwright/test';

test.describe('home', () => {
  test('mostra os três setores com anúncios aprovados', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    for (const [slug, nome] of [
      ['comida', 'Comida'],
      ['servicos', 'Serviços'],
      ['aluguel', 'Aluguel por temporada'],
    ] as const) {
      const secao = page.getByTestId(`setor-${slug}`);
      await expect(secao.getByRole('heading', { level: 2, name: nome })).toBeVisible();
      await expect(secao.getByRole('article').first()).toBeVisible();
    }
    // Pendentes e rejeitados não aparecem na vitrine.
    await expect(page.getByText('Kit sopa da semana')).toHaveCount(0);
    await expect(page.getByText('Serviço sem descrição clara')).toHaveCount(0);
    await expect(page.getByText('R$ 28,90')).toBeVisible();
  });
});

test.describe('login de demonstração', () => {
  const perfis = [
    { nome: 'Elisa Cliente', papel: 'Cliente' },
    { nome: 'Bruno da Cozinha', papel: 'Anunciante' },
    { nome: 'Ana Admin', papel: 'Administrador' },
  ];

  test('entrar como cada perfil muda o cabeçalho', async ({ page }) => {
    for (const perfil of perfis) {
      await page.goto('/entrar');
      await page.getByRole('button', { name: `Entrar como ${perfil.nome}` }).click();
      await expect(page).toHaveURL('/');
      const cabecalho = page.getByTestId('perfil-ativo');
      await expect(cabecalho).toContainText(perfil.nome);
      await expect(cabecalho).toContainText(perfil.papel);
    }
  });

  test('o cookie é httpOnly e SameSite=Lax', async ({ page, context }) => {
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Entrar como Elisa Cliente' }).click();
    await expect(page.getByTestId('perfil-ativo')).toContainText('Elisa Cliente');
    const cookie = (await context.cookies()).find((c) => c.name === 'sessao_demo');
    expect(cookie?.httpOnly).toBe(true);
    expect(cookie?.sameSite).toBe('Lax');
  });

  test('cookie adulterado é ignorado', async ({ page, context }) => {
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Entrar como Elisa Cliente' }).click();
    await expect(page.getByTestId('perfil-ativo')).toContainText('Elisa Cliente');
    const cookie = (await context.cookies()).find((c) => c.name === 'sessao_demo');
    expect(cookie).toBeDefined();
    const assinatura = cookie!.value.split('.')[1];
    // Troca o usuário (id 1 = admin) mantendo a assinatura original.
    const forjado = Buffer.from(JSON.stringify({ u: 1, t: Math.floor(Date.now() / 1000) })).toString('base64url');
    await context.addCookies([{ ...cookie!, value: `${forjado}.${assinatura}` }]);
    await page.goto('/');
    const cabecalho = page.getByTestId('perfil-ativo');
    await expect(cabecalho).not.toContainText('Ana Admin');
    await expect(cabecalho.getByRole('link', { name: 'Entrar' })).toBeVisible();
  });

  test('sair encerra a sessão', async ({ page }) => {
    await page.goto('/entrar');
    await page.getByRole('button', { name: 'Entrar como Fábio Cliente' }).click();
    await expect(page.getByTestId('perfil-ativo')).toContainText('Fábio Cliente');
    await page.getByRole('button', { name: 'Sair' }).click();
    await expect(page.getByTestId('perfil-ativo').getByRole('link', { name: 'Entrar' })).toBeVisible();
  });
});

test.describe('caixa de saída de desenvolvimento', () => {
  test('lista os e-mails do seed e abre um', async ({ page }) => {
    await page.goto('/dev/emails');
    await expect(page.getByRole('heading', { name: 'Caixa de saída de desenvolvimento' })).toBeVisible();
    // Conta só as boas-vindas do seed: outras suítes do e2e (mesmo banco) gravam e-mails também.
    const boasVindas = page.getByRole('row').filter({ hasText: 'boas_vindas' });
    await expect(boasVindas).toHaveCount(6);
    await page.getByRole('link', { name: 'Boas-vindas, Elisa Cliente' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Boas-vindas, Elisa Cliente' })).toBeVisible();
    await expect(page.getByText('elisa@exemplo.test')).toBeVisible();
    await expect(page.frameLocator('iframe').getByText('Olá, Elisa Cliente!')).toBeVisible();
  });

  test('id inexistente responde 404', async ({ page }) => {
    const resposta = await page.goto('/dev/emails/99999');
    expect(resposta?.status()).toBe(404);
  });
});

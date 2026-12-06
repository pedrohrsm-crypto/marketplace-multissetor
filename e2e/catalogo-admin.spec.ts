import { expect, test, type Page } from '@playwright/test';

// Títulos únicos por execução: o banco do e2e é recriado só na subida do servidor, e o CI
// repete o teste que falha (retries: 1).
const sufixo = Date.now().toString(36);

async function entrarComo(page: Page, nome: string): Promise<void> {
  await page.goto('/entrar');
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click();
  await expect(page.getByTestId('perfil-ativo')).toContainText(nome);
}

async function criarAnuncio(page: Page, titulo: string): Promise<string> {
  await page.goto('/anunciante/anuncios/novo');
  // Bruno já publica em Comida: o setor vem fixo.
  await expect(page.getByText('Você publica no seu setor.')).toBeVisible();
  await page.getByLabel('Título').fill(titulo);
  await page.getByLabel('Descrição').fill('Torta inteira de 8 fatias, massa amanteigada.');
  await page.getByLabel('Preço (R$)').fill('39,90');
  await page.getByRole('button', { name: 'Enviar para aprovação' }).click();
  await expect(page).toHaveURL(/\/anunciante\/anuncios\?criado=\d+$/);
  await expect(page.getByRole('main').getByRole('status')).toContainText(titulo);
  const id = new URL(page.url()).searchParams.get('criado');
  expect(id).toBeTruthy();
  return id!;
}

test.describe('catálogo por setor', () => {
  test('lista só aprovados, busca por título e abre o anúncio', async ({ page }) => {
    await page.goto('/setor/comida');
    await expect(page.getByRole('heading', { level: 1, name: 'Comida' })).toBeVisible();
    const catalogo = page.getByTestId('catalogo');
    await expect(catalogo.getByRole('article')).not.toHaveCount(0);
    await expect(page.getByText('Kit sopa da semana')).toHaveCount(0);

    await page.getByLabel('Buscar por título').fill('lasanha');
    await page.getByRole('button', { name: 'Buscar' }).click();
    await expect(page).toHaveURL('/setor/comida?q=lasanha');
    await expect(catalogo.getByRole('article')).toHaveCount(1);
    await catalogo.getByRole('link', { name: 'Lasanha de berinjela' }).click();

    await expect(page.getByRole('heading', { level: 1, name: 'Lasanha de berinjela' })).toBeVisible();
    await expect(page.getByText('R$ 34,50')).toBeVisible();
    // Comida e serviços levam ao checkout (F3); o aluguel leva ao calendário de datas (F4).
    await expect(page.getByRole('link', { name: 'Comprar' })).toHaveAttribute('href', /^\/checkout\/\d+$/);
  });

  test('botão de ação por setor e busca sem resultado', async ({ page }) => {
    await page.goto('/setor/servicos?q=inexistente');
    await expect(page.getByText('Nenhum anúncio aprovado com esse título.')).toBeVisible();
    await page.goto('/setor/aluguel');
    await page.getByRole('link', { name: 'Chalé na serra para 4 pessoas' }).click();
    await expect(page.getByRole('link', { name: 'Reservar' })).toHaveAttribute('href', /^\/anuncio\/\d+\/reservar$/);
  });

  test('setor inexistente responde 404', async ({ page }) => {
    expect((await page.goto('/setor/jogos'))?.status()).toBe(404);
  });

  test('anúncio pendente ou rejeitado é 404 para visitante e cliente', async ({ page }) => {
    await page.goto('/entrar');
    // Seed: pendente e rejeitado existem; o id sai da lista do próprio anunciante.
    await entrarComo(page, 'Carla Serviços');
    await page.goto('/anunciante/anuncios');
    const rejeitado = page.getByRole('link', { name: 'Serviço sem descrição clara' });
    const href = await rejeitado.getAttribute('href');
    expect(href).toMatch(/^\/anuncio\/\d+$/);
    await rejeitado.click();
    await expect(page.getByText('Descrição insuficiente')).toBeVisible();

    await entrarComo(page, 'Elisa Cliente');
    expect((await page.goto(href!))?.status()).toBe(404);
    await page.getByRole('button', { name: 'Sair' }).click();
    expect((await page.goto(href!))?.status()).toBe(404);
  });
});

test.describe('aprovação de anúncios', () => {
  test('anunciante cria → fora do catálogo → admin aprova → aparece, com e-mail', async ({ page }) => {
    const titulo = `Torta de limão ${sufixo}`;
    await entrarComo(page, 'Bruno da Cozinha');
    const id = await criarAnuncio(page, titulo);
    await expect(page.getByTestId(`meu-anuncio-${id}`)).toContainText('Pendente');

    // Fora do catálogo enquanto pendente.
    await page.goto(`/setor/comida?q=${encodeURIComponent(titulo)}`);
    await expect(page.getByText('Nenhum anúncio aprovado com esse título.')).toBeVisible();

    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/aprovacoes');
    const item = page.getByTestId(`pendente-${id}`);
    await expect(item).toContainText(titulo);
    await item.getByRole('button', { name: 'Aprovar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(`“${titulo}” aprovado`);
    await expect(page.getByTestId(`pendente-${id}`)).toHaveCount(0);

    await page.goto(`/setor/comida?q=${encodeURIComponent(titulo)}`);
    await expect(page.getByTestId('catalogo').getByRole('link', { name: titulo })).toBeVisible();

    await page.goto('/dev/emails');
    await expect(page.getByRole('link', { name: `Anúncio aprovado: ${titulo}` })).toBeVisible();
    await expect(page.getByRole('link', { name: `Anúncio recebido: ${titulo}` })).toBeVisible();
  });

  test('rejeição exige motivo; o anunciante vê o motivo', async ({ page }) => {
    const titulo = `Pudim de leite ${sufixo}`;
    await entrarComo(page, 'Bruno da Cozinha');
    const id = await criarAnuncio(page, titulo);

    await entrarComo(page, 'Ana Admin');
    await page.goto('/admin/aprovacoes');
    const item = page.getByTestId(`pendente-${id}`);
    // Sem motivo: o servidor recusa (validação do navegador desligada para provar a do servidor).
    await item.locator('form').nth(1).evaluate((form) => ((form as HTMLFormElement).noValidate = true));
    await item.getByRole('button', { name: 'Rejeitar' }).click();
    await expect(page.getByRole('main').getByRole('alert')).toContainText('informe o motivo');
    await expect(page.getByTestId(`pendente-${id}`)).toBeVisible();

    await page.getByTestId(`pendente-${id}`).getByLabel('Motivo da rejeição').fill('Faltam os ingredientes e o peso.');
    await page.getByTestId(`pendente-${id}`).getByRole('button', { name: 'Rejeitar' }).click();
    await expect(page.getByRole('main').getByRole('status')).toContainText(`“${titulo}” rejeitado`);

    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante/anuncios');
    const meu = page.getByTestId(`meu-anuncio-${id}`);
    await expect(meu).toContainText('Rejeitado');
    await expect(meu).toContainText('Faltam os ingredientes e o peso.');
  });

  test('formulário de anúncio mostra erros por campo e mantém o que foi digitado', async ({ page }) => {
    await entrarComo(page, 'Bruno da Cozinha');
    await page.goto('/anunciante/anuncios/novo');
    await page.getByLabel('Título').fill('Bolo de fubá');
    await page.getByLabel('Descrição').fill('curta');
    await page.getByLabel('Preço (R$)').fill('abc');
    await page.getByRole('button', { name: 'Enviar para aprovação' }).click();
    await expect(page.getByText('A descrição precisa ter de 10 a 600 caracteres.')).toBeVisible();
    await expect(page.getByText('Informe o preço em reais')).toBeVisible();
    await expect(page.getByLabel('Título')).toHaveValue('Bolo de fubá');
    await expect(page.getByLabel('Descrição')).toHaveAttribute('aria-invalid', 'true');
  });
});

test.describe('taxas por setor', () => {
  test('admin altera a taxa (0–3000 bps) e a vitrine mostra a nova', async ({ page }) => {
    await entrarComo(page, 'Ana Admin');
    const salvar = async (valor: string) => {
      const item = page.getByTestId('taxa-comida');
      await item.getByLabel('Nova taxa de Comida (bps)').fill(valor);
      await item.getByRole('button', { name: 'Salvar' }).click();
    };
    try {
      await page.goto('/admin/taxas');
      await salvar('1250');
      await expect(page.getByRole('main').getByRole('status')).toContainText('Taxa de Comida atualizada.');
      await expect(page.getByTestId('taxa-comida')).toContainText('12,5%');
      await expect(page.getByTestId('taxa-comida')).toContainText('por Ana Admin');
      await page.goto('/');
      await expect(page.getByTestId('setor-comida')).toContainText('Taxa vigente da plataforma: 12,5%');

      // Acima de 3000: o servidor recusa (validação do navegador desligada).
      await page.goto('/admin/taxas');
      await page.getByTestId('taxa-comida').locator('form').evaluate((f) => ((f as HTMLFormElement).noValidate = true));
      await salvar('3001');
      await expect(page.getByRole('main').getByRole('alert')).toContainText('entre 0 e 3000 bps');
      await expect(page.getByTestId('taxa-comida')).toContainText('12,5%');
    } finally {
      // Devolve a taxa do seed para as outras suítes (mesmo banco), inclusive se algo falhar acima.
      await page.goto('/admin/taxas');
      await salvar('1200');
      await expect(page.getByTestId('taxa-comida')).toContainText('12%');
    }
  });
});

test.describe('taxa vigente na vitrine', () => {
  // Guarda: a taxa exibida vem do banco (a vigente), nunca de um valor fixo. O catálogo e a
  // página inicial precisam mostrar o valor que o administrador acabou de salvar.
  test('depois que o administrador muda a taxa de Comida, / e /setor/comida mostram o valor novo', async ({ page }) => {
    await entrarComo(page, 'Ana Admin');
    const salvar = async (bps: string) => {
      await page.goto('/admin/taxas');
      const item = page.getByTestId('taxa-comida');
      await item.getByLabel('Nova taxa de Comida (bps)').fill(bps);
      await item.getByRole('button', { name: 'Salvar' }).click();
      await expect(page.getByRole('main').getByRole('status')).toContainText('Taxa de Comida atualizada.');
    };
    try {
      await salvar('1300');
      await page.goto('/setor/comida');
      await expect(page.getByText(/^Taxa vigente da plataforma:/)).toHaveText('Taxa vigente da plataforma: 13%');
      await page.goto('/');
      await expect(page.getByTestId('setor-comida')).toContainText('Taxa vigente da plataforma: 13%');
      // Outro setor não muda junto.
      await expect(page.getByTestId('setor-servicos')).toContainText('Taxa vigente da plataforma: 15%');
    } finally {
      await salvar('1200'); // devolve a taxa do seed para as outras suítes (mesmo banco)
    }
  });
});

test.describe('autorização das telas de administrador', () => {
  for (const nome of ['Elisa Cliente', 'Bruno da Cozinha']) {
    test(`${nome} recebe 403 em /admin`, async ({ page }) => {
      await entrarComo(page, nome);
      for (const rota of ['/admin/aprovacoes', '/admin/taxas']) {
        const resposta = await page.goto(rota);
        expect(resposta?.status()).toBe(403);
        await expect(page.getByRole('heading', { name: 'Acesso negado' })).toBeVisible();
      }
    });
  }

  test('sem sessão, /admin e /anunciante levam para /entrar', async ({ page }) => {
    for (const rota of ['/admin/taxas', '/anunciante/anuncios/novo']) {
      await page.goto(rota);
      await expect(page).toHaveURL('/entrar');
    }
  });

  test('cliente recebe 403 em /anunciante', async ({ page }) => {
    await entrarComo(page, 'Elisa Cliente');
    expect((await page.goto('/anunciante/anuncios/novo'))?.status()).toBe(403);
  });
});

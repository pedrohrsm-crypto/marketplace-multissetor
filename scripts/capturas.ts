// npm run capturas — gera os prints e o GIF do README em docs/img/.
//
// Percorre a jornada completa (anunciante → admin → compra de comida → serviço → aluguel →
// e-mails) num app de verdade, com banco próprio (data/capturas.db, recriado a cada passada):
//   - 4 passadas de prints: 1280 px e 360 px × tema claro e escuro (o tema vem de
//     `prefers-color-scheme`, igual ao navegador de quem visita);
//   - 1 passada gravada em vídeo (1280×720, tema claro) convertida em GIF com ffmpeg.
// Requisitos: `npm run build` já executado, Chromium do Playwright e `ffmpeg` no PATH.
// Nenhum dado real: perfis e anúncios são os do seed fictício.
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, type Locator, type Page, type Request } from '@playwright/test';

const PORTA = Number(process.env.CAPTURAS_PORT ?? 3200);
const URL_BASE = `http://localhost:${PORTA}`;
const BANCO = './data/capturas.db';
const PASTA_IMG = 'docs/img';
const PASTA_VIDEO = 'data/capturas-video';
const LIMITE_GIF_BYTES = 5 * 1024 * 1024;
const LIMITE_GIF_SEGUNDOS = 30;
// Jornada de referência (README, "Taxa em pontos-base com snapshot"): 2 × R$ 41,90 a 13%.
const TAXA_COMIDA_NOVA_BPS = 1300;
const TAXAS_DO_SEED = ['12%', '15%', '10%'];
const CONTA_REFERENCIA = { bruto: 'R$ 83,80', taxa: 'R$ 10,89', liquido: 'R$ 72,91', percentual: '13%' };

const ambiente = {
  ...process.env,
  DATABASE_PATH: BANCO,
  SESSION_SECRET: 'segredo-ficticio-somente-para-capturas-0123456789',
  APP_URL: URL_BASE,
  PAGAMENTOS_MODO: 'simulado',
  EMAIL_MODO: 'dev',
};

type Tema = 'claro' | 'escuro';
type Largura = 1280 | 360;
type Passada = { tema: Tema; largura: Largura; video: boolean };

function executar(comando: string, argumentos: string[], env = ambiente): void {
  const r = spawnSync(comando, argumentos, { env, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${comando} ${argumentos.join(' ')} saiu com ${r.status}`);
}

async function esperarServidor(): Promise<void> {
  const limite = Date.now() + 60_000;
  while (Date.now() < limite) {
    try {
      if ((await fetch(URL_BASE)).ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error('o servidor não respondeu em 60 s');
}

/** Recria o banco do zero, sobe o app, roda `fn` e derruba o app. */
async function comServidor(fn: () => Promise<void>): Promise<void> {
  const ocupada = await fetch(URL_BASE).then(
    () => true,
    () => false,
  );
  if (ocupada) throw new Error(`a porta ${PORTA} já está em uso; defina CAPTURAS_PORT com outra`);
  executar(process.execPath, ['scripts/reset.ts']);
  const servidor: ChildProcess = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(PORTA)], {
    env: ambiente,
    stdio: 'ignore',
  });
  // Registrados já no spawn: se o app morrer logo (ex.: sem `npm run build`), o erro aparece
  // em vez de a espera da porta seguir até o limite e o encerramento ficar pendurado.
  let falhaDoServidor: Error | null = null;
  const saiu = new Promise<void>((resolver) => {
    servidor.once('exit', (codigo, sinal) => {
      falhaDoServidor ??= new Error(`o servidor saiu (código ${codigo}, sinal ${sinal}); rodou "npm run build"?`);
      resolver();
    });
    servidor.once('error', (erro) => {
      falhaDoServidor = erro;
      resolver();
    });
  });
  try {
    await Promise.race([esperarServidor(), saiu.then(() => Promise.reject(falhaDoServidor))]);
    await fn();
  } finally {
    // Espera o processo sair de verdade: um servidor antigo ainda na porta serviria a próxima
    // passada com o banco da anterior.
    if (servidor.exitCode === null && servidor.signalCode === null) servidor.kill('SIGTERM');
    await saiu;
  }
}

function proximoMes(): (n: number) => string {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const [ano, mes] = hoje.split('-').map(Number) as [number, number];
  const total = ano * 12 + mes;
  const alvo = `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
  return (n) => `${alvo}-${String(n).padStart(2, '0')}`;
}

/**
 * Clica e espera o resultado aparecer. Um clique em formulário logo após a navegação pode ser
 * engolido pela hidratação (visto a 360 px: o primeiro clique não envia, o segundo envia). Só
 * repete o clique se **nenhum POST partiu** desde o clique anterior: se o envio saiu e está
 * lento, apenas espera, para nunca criar pedido, anúncio ou reserva em duplicidade.
 */
async function submeter(botao: Locator, resultado: Locator, estado: 'visible' | 'attached' = 'visible'): Promise<void> {
  const page = botao.page();
  let posts = 0;
  const contar = (r: Request) => {
    if (r.method() === 'POST') posts += 1;
  };
  page.on('request', contar);
  try {
    for (let tentativa = 1; ; tentativa++) {
      const antes = posts;
      await botao.click();
      try {
        await resultado.first().waitFor({ state: estado, timeout: 4000 });
        return;
      } catch (erro) {
        if (posts > antes) {
          await resultado.first().waitFor({ state: estado, timeout: 30_000 }); // enviado: só falta responder
          return;
        }
        if (tentativa >= 4) throw erro;
      }
    }
  } finally {
    page.off('request', contar);
  }
}

async function entrarComo(page: Page, nome: string): Promise<void> {
  await page.goto('/entrar');
  await submeter(
    page.getByRole('button', { name: `Entrar como ${nome}` }),
    // A 360 px o perfil mora na gaveta do cabeçalho (fechada = oculta): basta estar no DOM.
    page.getByTestId('perfil-ativo').filter({ hasText: nome }),
    'attached',
  );
}

function textoLimpo(texto: string | null): string {
  return (texto ?? '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Falha se a tela mostra um percentual fora do conjunto vigente naquele momento da jornada.
 * Já aconteceu num print antigo: "Taxa da plataforma: 12%" ao lado de um título calculado com 13%.
 */
async function conferirPercentuais(page: Page, tela: string, vigentes: Set<string>): Promise<void> {
  // "100 bps = 1%" é a legenda da conversão, não uma taxa.
  const texto = textoLimpo(await page.locator('body').innerText()).replace(/100 bps = 1%/g, '');
  const achados = new Set(texto.match(/\b\d{1,3}(?:,\d+)?%/g) ?? []);
  const fora = [...achados].filter((p) => !vigentes.has(p));
  if (fora.length > 0) {
    throw new Error(`${tela}: percentual ${fora.join(', ')} fora das taxas vigentes (${[...vigentes].join(', ')})`);
  }
}

async function numeroDoPedido(page: Page): Promise<string> {
  const cabecalho = await page.getByRole('heading', { level: 2, name: /Pedido nº \d+/ }).textContent();
  return /nº (\d+)/.exec(cabecalho ?? '')?.[1] ?? '';
}

async function percorrer(page: Page, passada: Passada): Promise<void> {
  try {
    await percorrerJornada(page, passada);
  } catch (erro) {
    // Ajuda a achar o que travou: a tela no momento da falha (fora do Git, em data/).
    await page.screenshot({ path: 'data/capturas-erro.png', fullPage: true }).catch(() => undefined);
    throw erro;
  }
}

async function percorrerJornada(page: Page, passada: Passada): Promise<void> {
  const sufixo = `${passada.largura}-${passada.tema}`;
  // Taxas vigentes neste ponto da jornada: nenhuma tela pode mostrar um percentual que já foi trocado.
  const vigentes = new Set(TAXAS_DO_SEED);
  const tirar = async (nome: string) => {
    // Pausa para o olho ler no vídeo; no print, só deixa a pintura assentar.
    await page.waitForTimeout(passada.video ? 1400 : 150);
    await conferirPercentuais(page, nome, vigentes);
    if (!passada.video) await page.screenshot({ path: join(PASTA_IMG, `${nome}-${sufixo}.png`), fullPage: true });
  };
  const dia = proximoMes();
  const aviso = page.getByRole('main').getByRole('status');
  const pagamentoSimulado = page.getByRole('heading', { level: 1, name: 'Pagamento simulado' });
  const pago = (pedido: string) =>
    page.getByTestId(`pedido-${pedido}`).getByTestId('status-pedido').filter({ hasText: 'Pago' });
  const aprovarPagamento = page.getByRole('button', { name: 'Aprovar pagamento' });

  // 1. Anunciante cria o anúncio.
  await entrarComo(page, 'Bruno da Cozinha');
  await page.goto('/anunciante/anuncios/novo');
  await page.getByLabel('Título').fill('Torta de morango');
  await page.getByLabel('Descrição').fill('Torta de 8 fatias, massa amanteigada e morangos frescos.');
  await page.getByLabel('Preço (R$)').fill('41,90');
  await tirar('novo-anuncio');
  await submeter(page.getByRole('button', { name: 'Enviar para aprovação' }), aviso);
  const idAnuncio = new URL(page.url()).searchParams.get('criado') ?? '';
  await tirar('meus-anuncios');

  // 2. Administrador aprova e ajusta a taxa.
  await entrarComo(page, 'Ana Admin');
  await page.goto('/admin/aprovacoes');
  await tirar('aprovacoes');
  await submeter(page.getByTestId(`pendente-${idAnuncio}`).getByRole('button', { name: 'Aprovar' }), aviso);
  await page.goto('/admin/taxas');
  await page.getByTestId('taxa-comida').getByLabel('Nova taxa de Comida (bps)').fill(String(TAXA_COMIDA_NOVA_BPS));
  await submeter(page.getByTestId('taxa-comida').getByRole('button', { name: 'Salvar' }), aviso);
  vigentes.delete('12%');
  vigentes.add(CONTA_REFERENCIA.percentual);
  // A tela de taxas e o painel (mais abaixo) precisam concordar na mesma rodada.
  const taxaAtual = page.getByTestId('taxa-comida').locator('.taxa-atual').first();
  // Espera a tela reconciliar com o valor salvo antes de comparar (evita falha intermitente).
  await taxaAtual.filter({ hasText: CONTA_REFERENCIA.percentual }).waitFor({ timeout: 5000 }).catch(() => undefined);
  const taxaNaTela = textoLimpo(await taxaAtual.textContent());
  if (taxaNaTela !== CONTA_REFERENCIA.percentual) {
    throw new Error(`taxas: a tela mostra ${taxaNaTela} para Comida, esperado ${CONTA_REFERENCIA.percentual}`);
  }
  await tirar('taxas');

  // A vitrine mostra a taxa vigente: por isso estes dois prints saem depois do ajuste (Comida a 13%), e não no
  // começo da jornada, quando o seed ainda vale (12%). A checagem `vigentes` confere cada percentual da tela.
  await page.goto('/');
  await tirar('inicio');
  await page.goto('/setor/comida');
  await tirar('catalogo-comida');

  // 3. Cliente compra comida com Pix; o pagamento simulado dispara o webhook.
  await entrarComo(page, 'Elisa Cliente');
  await page.goto(`/anuncio/${idAnuncio}`);
  await tirar('anuncio');
  await page.getByRole('link', { name: 'Comprar' }).click();
  await page.getByRole('spinbutton').fill('2');
  await page.getByRole('radio', { name: 'Pix' }).check();
  await tirar('checkout');
  await submeter(page.getByRole('button', { name: 'Ir para o pagamento' }), pagamentoSimulado);
  await tirar('pagamento-simulado');
  const pedidoComida = await numeroDoPedido(page);
  await submeter(aprovarPagamento, pago(pedidoComida));
  await tirar('pedidos');

  // 4. Serviço com cartão.
  await page.goto('/setor/servicos');
  await page.getByRole('link', { name: 'Pequenos reparos elétricos' }).click();
  await page.getByRole('link', { name: 'Contratar' }).click();
  await page.getByRole('spinbutton').fill('2');
  await page.getByRole('radio', { name: 'Cartão de crédito' }).check();
  await submeter(page.getByRole('button', { name: 'Ir para o pagamento' }), pagamentoSimulado);
  const pedidoServico = await numeroDoPedido(page);
  await submeter(aprovarPagamento, pago(pedidoServico));

  // 5. Aluguel: calendário e reserva.
  await page.goto('/setor/aluguel');
  await page.getByRole('link', { name: 'Apartamento a 200 m da praia' }).click();
  await page.getByRole('link', { name: 'Reservar' }).click();
  await page.getByRole('link', { name: /^Próximo mês/ }).click();
  await page.locator(`[data-dia="${dia(4)}"]`).click();
  await page.getByText(/Agora escolha o dia de saída/).waitFor();
  await page.locator(`[data-dia="${dia(6)}"]`).click();
  await page.getByTestId('noites-reserva').filter({ hasText: '2' }).waitFor();
  await tirar('reserva-calendario');
  await submeter(page.getByRole('button', { name: 'Reservar e ir para o pagamento' }), pagamentoSimulado);
  const pedidoAluguel = await numeroDoPedido(page);
  await submeter(aprovarPagamento, pago(pedidoAluguel));

  // 6. Painel do anunciante: a venda de comida aparece com taxa e líquido.
  await entrarComo(page, 'Bruno da Cozinha');
  await page.goto('/anunciante');
  const linhaDaVenda = page.getByTestId(`pedido-recebido-${pedidoComida}`);
  await linhaDaVenda.waitFor();
  // Mesma conta do README, vinda do painel: bruto, taxa congelada (a mesma da tela de taxas) e líquido.
  const textoDaVenda = textoLimpo(await linhaDaVenda.textContent());
  // Compara valores inteiros ("R$ 183,80" ou "113%" não valem como "R$ 83,80" ou "13%").
  const valores: string[] = textoDaVenda.match(/R\$ \d[\d.]*,\d{2}|\d+(?:,\d+)?%/g) ?? [];
  for (const esperado of Object.values(CONTA_REFERENCIA)) {
    if (!valores.includes(esperado)) {
      throw new Error(`painel-anunciante: a venda ${pedidoComida} não mostra "${esperado}" (mostra: ${textoDaVenda})`);
    }
  }
  await tirar('painel-anunciante');

  // 7. Caixa de saída de desenvolvimento.
  await page.goto('/dev/emails');
  await tirar('emails');
}

async function passadaDePrints(passada: Passada): Promise<void> {
  const browser = await chromium.launch();
  try {
    const altura = passada.largura === 1280 ? 800 : 740;
    const context = await browser.newContext({
      baseURL: URL_BASE,
      colorScheme: passada.tema === 'claro' ? 'light' : 'dark',
      viewport: { width: passada.largura, height: altura },
      deviceScaleFactor: 1,
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
    });
    await percorrer(await context.newPage(), passada);
    await context.close();
  } finally {
    await browser.close();
  }
}

async function passadaDeVideo(): Promise<string> {
  rmSync(PASTA_VIDEO, { recursive: true, force: true });
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      baseURL: URL_BASE,
      colorScheme: 'light',
      viewport: { width: 1280, height: 720 },
      recordVideo: { dir: PASTA_VIDEO, size: { width: 1280, height: 720 } },
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
    });
    await percorrer(await context.newPage(), { tema: 'claro', largura: 1280, video: true });
    await context.close(); // fecha e grava o arquivo
  } finally {
    await browser.close();
  }
  const arquivo = readdirSync(PASTA_VIDEO).find((f) => f.endsWith('.webm'));
  if (!arquivo) throw new Error('o Playwright não gravou o vídeo');
  return join(PASTA_VIDEO, arquivo);
}

function converterEmGif(video: string, destino: string): void {
  const filtro =
    'fps=6,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=64:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5';
  executar('ffmpeg', ['-y', '-loglevel', 'error', '-i', video, '-t', String(LIMITE_GIF_SEGUNDOS), '-vf', filtro, '-loop', '0', destino]);
}

function duracaoEmSegundos(arquivo: string): number {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo], { encoding: 'utf8' });
  const valor = Number(r.stdout.trim());
  if (r.status !== 0 || !Number.isFinite(valor) || valor <= 0) throw new Error('o ffprobe não mediu a duração (ele está no PATH?)');
  return valor;
}

async function main(): Promise<void> {
  const rapido = Boolean(process.env.CAPTURAS_RAPIDO);
  if (!rapido) {
    // Falha cedo, antes de apagar qualquer imagem.
    for (const ferramenta of ['ffmpeg', 'ffprobe']) {
      if (spawnSync(ferramenta, ['-version'], { stdio: 'ignore' }).status !== 0) {
        throw new Error(`${ferramenta} não encontrado no PATH`);
      }
    }
    // Recomeça limpo: nenhuma captura velha sobrevive a uma tela que mudou de nome.
    rmSync(PASTA_IMG, { recursive: true, force: true });
  }
  mkdirSync(PASTA_IMG, { recursive: true });
  // CAPTURAS_RAPIDO: iteração de desenvolvimento — uma passada (360 px, claro), sem GIF, sem apagar nada.
  const passadas: Passada[] = rapido
    ? [{ tema: 'claro', largura: 360, video: false }]
    : [
        { tema: 'claro', largura: 1280, video: false },
        { tema: 'escuro', largura: 1280, video: false },
        { tema: 'claro', largura: 360, video: false },
        { tema: 'escuro', largura: 360, video: false },
      ];
  for (const passada of passadas) {
    console.log(`Prints: ${passada.largura} px, tema ${passada.tema}`);
    await comServidor(() => passadaDePrints(passada));
  }
  if (rapido) return;

  console.log('GIF: gravando a jornada');
  let video = '';
  await comServidor(async () => {
    video = await passadaDeVideo();
  });
  // O limite vale para a jornada gravada: medir o vídeo de origem, não o GIF já cortado em 30 s.
  const duracao = duracaoEmSegundos(video);
  const gif = join(PASTA_IMG, 'jornada.gif');
  converterEmGif(video, gif);
  const tamanho = statSync(gif).size;
  console.log(`jornada.gif: ${(tamanho / 1024 / 1024).toFixed(2)} MB, ${duracao.toFixed(1)} s de jornada`);
  rmSync(PASTA_VIDEO, { recursive: true, force: true });
  if (duracao > LIMITE_GIF_SEGUNDOS) throw new Error(`jornada com ${duracao.toFixed(1)} s, acima do limite de ${LIMITE_GIF_SEGUNDOS} s`);
  if (tamanho > LIMITE_GIF_BYTES) throw new Error(`GIF com ${tamanho} bytes, acima do limite de ${LIMITE_GIF_BYTES}`);
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});

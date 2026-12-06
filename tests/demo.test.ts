// F8 · Modo demonstração somente leitura (`DEMO_SOMENTE_LEITURA=1`).
// 1) Guarda: cada Server Function que grava, chamada pelo papel CERTO e com entrada válida (sem a
//    guarda, gravaria), é interrompida com redirect para a página de aviso e o banco não muda.
//    O webhook, com aviso assinado e válido, responde 403.
// 2) Banco da demo: em memória, migrado e semeado, travado em `query_only`, sem tocar em DATABASE_PATH.
// 3) Pagamento: o modo demo força o simulado e ignora PAGAMENTOS_MODO/MP_ACCESS_TOKEN.
// 4) Sessão: o modo demo exige SESSION_SECRET próprio (nunca o de exemplo), mesmo fora de produção.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Banco } from '../lib/db/index.ts';
import { criarPedido } from '../lib/dominio/pedidos.ts';
import { criarProvedorSimulado } from '../lib/pagamentos/simulado.ts';
import { cobrarPedido } from '../lib/pagamentos/cobranca.ts';
import { assinarWebhook } from '../lib/pagamentos/assinatura.ts';
import { montarAvisoSimulado } from '../lib/pagamentos/webhook.ts';
import { assinarSessao, obterSegredoSessao, SEGREDO_DE_EXEMPLO } from '../lib/sessao/assinatura.ts';
import { modoPagamentos, obterProvedor } from '../lib/pagamentos/index.ts';
import { modoDemo, ROTA_AVISO_DEMO } from '../lib/demo.ts';
import { montarBancoDemo, TAXA_COMIDA_DEMO_BPS } from '../lib/db/demo.ts';
import { bancoSemeado } from './ajuda-pedidos.ts';

const estado = vi.hoisted(() => ({ db: null as Banco | null, cookie: undefined as string | undefined }));

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (nome: string) => (nome === 'sessao_demo' && estado.cookie ? { name: nome, value: estado.cookie } : undefined),
  }),
}));

vi.mock('../lib/db/requisicao.ts', () => ({
  bancoDaRequisicao: async () => {
    if (!estado.db) throw new Error('banco do teste não preparado');
    return estado.db;
  },
}));

const SEGREDO = 'segredo-ficticio-de-teste-da-demo-com-mais-de-32-caracteres';
const SEGREDO_WEBHOOK = 'segredo-de-webhook-de-teste-da-demo';

beforeAll(() => {
  vi.stubEnv('SESSION_SECRET', SEGREDO);
  vi.stubEnv('MP_WEBHOOK_SECRET', SEGREDO_WEBHOOK);
  vi.stubEnv('PAGAMENTOS_MODO', 'simulado');
  vi.stubEnv('__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS', 'true');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

function entrarComo(email: string): void {
  const id = Number(estado.db?.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)?.id);
  estado.cookie = assinarSessao({ usuarioId: id, emitidaEm: Math.floor(Date.now() / 1000) }, SEGREDO);
}

function formulario(campos: Record<string, string>): FormData {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  return dados;
}

/** Captura o "erro de controle" do Next (redirect, 403) e devolve o digest. */
async function digestDe(promessa: Promise<unknown>): Promise<string> {
  try {
    await promessa;
  } catch (erro) {
    const digest = (erro as { digest?: unknown }).digest;
    if (typeof digest === 'string') return digest;
    throw erro;
  }
  throw new Error('a ação deveria ter sido interrompida');
}

const TABELAS = [
  'usuarios',
  'setores',
  'anuncios',
  'pedidos',
  'pagamentos',
  'eventos_webhook',
  'bloqueios_calendario',
  'emails',
  'cobrancas_simuladas',
] as const;

/** Conteúdo inteiro das tabelas de negócio: qualquer escrita muda a fotografia. */
function fotografia(db: Banco) {
  return Object.fromEntries(TABELAS.map((tabela) => [tabela, db.prepare(`SELECT * FROM ${tabela} ORDER BY rowid`).all()]));
}

const { aprovarAnuncioAcao, rejeitarAnuncioAcao, salvarTaxaAcao } = await import('../app/admin/acoes.ts');
const { criarAnuncioAcao } = await import('../app/anunciante/anuncios/acoes.ts');
const { alterarBloqueio } = await import('../app/anunciante/calendario/acoes.ts');
const { cancelarMeuPedido, decidirPagamentoSimulado, finalizarCompra, pagarPedido } = await import(
  '../app/checkout/acoes.ts'
);
const { POST: webhookPost } = await import('../app/api/webhooks/pagamentos/route.ts');

describe('modo demo: toda escrita recusa', () => {
  let ids: ReturnType<typeof bancoSemeado>;
  let pedidoId = 0;
  let cobrancaId = '';

  beforeEach(async () => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '1');
    ids = bancoSemeado();
    estado.db = ids.db;
    // Um pedido aguardando pagamento, com cobrança simulada pendente: pagar, cancelar, decidir e o
    // webhook teriam o que gravar sem a guarda.
    const pedido = criarPedido(ids.db, { anuncioId: ids.marmita, clienteId: ids.elisa, metodo: 'pix', quantidade: 1 });
    pedidoId = pedido.id;
    cobrancaId = (await cobrarPedido(criarProvedorSimulado(ids.db), pedido, 'elisa@exemplo.test')).id;
  });

  afterEach(() => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '');
  });

  const anuncioDoDiego = () =>
    Number(estado.db!.prepare("SELECT id FROM anuncios WHERE titulo = 'Apartamento a 200 m da praia'").get()?.id);

  const casos = (): [string, string, () => Promise<unknown>][] => [
    ['salvarTaxaAcao', 'admin@exemplo.test', () => salvarTaxaAcao(formulario({ setor: 'comida', taxa_bps: '1300' }))],
    ['aprovarAnuncioAcao', 'admin@exemplo.test', () => aprovarAnuncioAcao(formulario({ anuncio_id: String(ids.pendente) }))],
    [
      'rejeitarAnuncioAcao',
      'admin@exemplo.test',
      () => rejeitarAnuncioAcao(formulario({ anuncio_id: String(ids.pendente), motivo: 'Motivo de teste válido.' })),
    ],
    [
      'criarAnuncioAcao',
      'bruno.comida@exemplo.test',
      () =>
        criarAnuncioAcao(
          { tentativa: 0, erros: {}, erroGeral: null, valores: { setor: '', titulo: '', descricao: '', preco: '' } },
          formulario({ setor: 'comida', titulo: 'Torta de limão', descricao: 'Torta inteira para 8 fatias.', preco: '39,90' }),
        ),
    ],
    [
      'alterarBloqueio',
      'diego.aluguel@exemplo.test',
      () => alterarBloqueio(anuncioDoDiego(), formulario({ acao: 'bloquear', inicio: '2027-03-01', fim: '2027-03-04' })),
    ],
    [
      'finalizarCompra',
      'elisa@exemplo.test',
      () => finalizarCompra(ids.montagem, formulario({ metodo: 'pix', quantidade: '2' })),
    ],
    ['pagarPedido', 'elisa@exemplo.test', () => pagarPedido(pedidoId)],
    ['cancelarMeuPedido', 'elisa@exemplo.test', () => cancelarMeuPedido(pedidoId)],
    ['decidirPagamentoSimulado', 'elisa@exemplo.test', () => decidirPagamentoSimulado(cobrancaId, 'aprovado')],
  ];

  it.each(casos().map(([nome, email]) => [nome, email]))(
    '%s (como %s) vai para a página de aviso e nada muda',
    async (nome) => {
      const caso = casos().find(([n]) => n === nome);
      if (!caso) throw new Error(`caso ${nome} ausente`);
      const [, email, acao] = caso;
      entrarComo(email);
      const antes = fotografia(estado.db!);
      expect(await digestDe(acao())).toMatch(new RegExp(`^NEXT_REDIRECT;.*;${ROTA_AVISO_DEMO};`));
      expect(fotografia(estado.db!)).toEqual(antes);
    },
  );

  it('webhook com aviso assinado e válido responde 403 e nada muda', async () => {
    const aviso = montarAvisoSimulado({
      pagamentoId: cobrancaId,
      appUrl: 'http://localhost:3000',
      assinar: (dataId, requestId, ts) => assinarWebhook({ dataId, requestId, ts, segredo: SEGREDO_WEBHOOK }),
    });
    const antes = fotografia(estado.db!);
    const resposta = await webhookPost(aviso);
    expect(resposta.status).toBe(403);
    expect(fotografia(estado.db!)).toEqual(antes);
  });

  it('fora do modo demo a guarda não interfere (o administrador grava a taxa)', async () => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '');
    entrarComo('admin@exemplo.test');
    expect(await digestDe(salvarTaxaAcao(formulario({ setor: 'comida', taxa_bps: '1300' })))).toMatch(/resultado=salva/);
    expect(estado.db!.prepare("SELECT taxa_bps FROM setores WHERE slug = 'comida'").get()?.taxa_bps).toBe(1300);
  });
});

describe('modoDemo()', () => {
  afterEach(() => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '');
  });

  it.each([
    ['1', true],
    [' 1 ', true],
    ['', false],
    ['0', false],
    ['true', false],
    ['sim', false],
  ])('DEMO_SOMENTE_LEITURA=%j → %s', (valor, esperado) => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', valor);
    expect(modoDemo()).toBe(esperado);
  });
});

describe('banco da demo', () => {
  it('vem migrado e semeado, em memória, e recusa qualquer escrita (query_only)', () => {
    const db = montarBancoDemo();
    try {
      expect(db.prepare('SELECT count(*) AS n FROM usuarios').get()?.n).toBe(6);
      expect(Number(db.prepare('SELECT count(*) AS n FROM emails').get()?.n)).toBeGreaterThan(0);
      expect(db.prepare('PRAGMA query_only').get()?.query_only).toBe(1);
      expect(() => db.prepare("UPDATE setores SET taxa_bps = 0 WHERE slug = 'comida'").run()).toThrow(/readonly/);
      expect(() => db.prepare("DELETE FROM emails").run()).toThrow(/readonly/);
    } finally {
      db.close();
    }
  });

  it('nasce com Comida em 1300 bps (como depois do ajuste da jornada); Serviços e Aluguel iguais ao seed', () => {
    const db = montarBancoDemo();
    const semeado = bancoSemeado().db;
    try {
      const taxas = (banco: Banco) =>
        Object.fromEntries(banco.prepare('SELECT slug, taxa_bps FROM setores').all().map((l) => [l.slug, l.taxa_bps]));
      expect(TAXA_COMIDA_DEMO_BPS).toBe(1300);
      expect(taxas(db)).toEqual({ comida: 1300, servicos: 1500, aluguel: 1000 });
      // O seed dos testes não mudou: só a demo parte de 1300.
      expect(taxas(semeado)).toEqual({ comida: 1200, servicos: 1500, aluguel: 1000 });
      const admin = db.prepare("SELECT atualizado_por FROM setores WHERE slug = 'comida'").get()?.atualizado_por;
      expect(db.prepare('SELECT papel FROM usuarios WHERE id = ?').get(Number(admin))?.papel).toBe('admin');
    } finally {
      db.close();
      semeado.close();
    }
  });

  it('não cria arquivo em DATABASE_PATH', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'demo-'));
    const caminho = join(pasta, 'nao-deve-existir.db');
    vi.stubEnv('DATABASE_PATH', caminho);
    try {
      montarBancoDemo().close();
      expect(existsSync(caminho)).toBe(false);
    } finally {
      vi.stubEnv('DATABASE_PATH', ':memory:');
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});

describe('pagamento no modo demo', () => {
  afterEach(() => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '');
    vi.stubEnv('PAGAMENTOS_MODO', 'simulado');
    vi.stubEnv('MP_ACCESS_TOKEN', '');
  });

  it('força o simulado e ignora PAGAMENTOS_MODO e MP_ACCESS_TOKEN', () => {
    vi.stubEnv('PAGAMENTOS_MODO', 'mercadopago');
    vi.stubEnv('MP_ACCESS_TOKEN', 'TEST-0000-ficticio');
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '1');
    expect(modoPagamentos()).toBe('simulado');
    const { db } = bancoSemeado();
    expect(obterProvedor(db).nome).toBe('simulado');
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '');
    expect(modoPagamentos()).toBe('mercadopago');
  });
});

describe('SESSION_SECRET no modo demo', () => {
  afterEach(() => {
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '');
    vi.stubEnv('SESSION_SECRET', SEGREDO);
    vi.stubEnv('NODE_ENV', 'test');
  });

  it('exige segredo próprio mesmo fora de produção: recusa ausente e o valor de exemplo', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('DEMO_SOMENTE_LEITURA', '1');
    vi.stubEnv('SESSION_SECRET', '');
    expect(() => obterSegredoSessao()).toThrow(/obrigatório/);
    vi.stubEnv('SESSION_SECRET', SEGREDO_DE_EXEMPLO);
    expect(() => obterSegredoSessao()).toThrow(/valor de exemplo/);
    vi.stubEnv('SESSION_SECRET', SEGREDO);
    expect(obterSegredoSessao()).toBe(SEGREDO);
  });
});

describe('guarda estrutural: escrita nova não escapa do modo demo', () => {
  // Login de demonstração só troca o cookie (permitido na demo, sem tocar no banco).
  const LIBERADAS = new Set(['app/acoes-sessao.ts:entrarComo', 'app/acoes-sessao.ts:sair']);
  const GUARDA = 'recusarEscritaNaDemo();';
  const raiz = fileURLToPath(new URL('../', import.meta.url));
  const arquivos = ['app', 'components', 'lib'].flatMap((pasta) =>
    (readdirSync(join(raiz, pasta), { recursive: true }) as string[])
      .filter((arquivo) => /\.tsx?$/.test(arquivo))
      .map((arquivo) => join(pasta, arquivo).split(sep).join('/')),
  );
  const fonteDe = (arquivo: string) => readFileSync(join(raiz, arquivo), 'utf8');
  /** Diretiva no topo do arquivo, depois de comentários de linha ou de bloco. */
  const DIRETIVA_NO_TOPO = /^(\s*(\/\/[^\n]*|\/\*[\s\S]*?\*\/))*\s*['"]use server['"]/;

  /** Primeira linha não vazia depois da primeira linha (a partir de `inicio`) que termina em `{`. */
  function primeiraInstrucao(fonte: string, inicio: number): string {
    const linhas = fonte.slice(inicio).split('\n');
    const abre = linhas.findIndex((linha) => linha.trimEnd().endsWith('{'));
    return linhas.slice(abre + 1).find((linha) => linha.trim() !== '')?.trim() ?? '';
  }

  it('toda Server Function exportada de arquivo "use server" começa por recusarEscritaNaDemo()', () => {
    const semGuarda: string[] = [];
    let total = 0;
    for (const arquivo of arquivos) {
      const fonte = fonteDe(arquivo);
      if (!DIRETIVA_NO_TOPO.test(fonte)) continue;
      const exportadas = /export\s+(?:async\s+function\s+(\w+)|const\s+(\w+)\s*=\s*async\b)/g;
      for (const casamento of fonte.matchAll(exportadas)) {
        total += 1;
        const chave = `${arquivo}:${casamento[1] ?? casamento[2]}`;
        if (LIBERADAS.has(chave)) continue;
        if (primeiraInstrucao(fonte, casamento.index) !== GUARDA) semGuarda.push(chave);
      }
    }
    expect(total).toBeGreaterThanOrEqual(11);
    expect(semGuarda).toEqual([]);
  });

  it('Server Function inline ("use server" dentro de função) também começa pela guarda', () => {
    const semGuarda: string[] = [];
    for (const arquivo of arquivos) {
      const fonte = fonteDe(arquivo);
      const semTopo = fonte.replace(DIRETIVA_NO_TOPO, '');
      for (const casamento of semTopo.matchAll(/^\s*['"]use server['"];?\s*$/gm)) {
        const seguinte = semTopo
          .slice(casamento.index + casamento[0].length)
          .split('\n')
          .find((linha) => linha.trim() !== '');
        if (seguinte?.trim() !== GUARDA) semGuarda.push(arquivo);
      }
    }
    expect(semGuarda).toEqual([]);
  });

  it('todo Route Handler que aceita POST/PUT/PATCH/DELETE consulta respostaRecusaDemo()', () => {
    const semGuarda = arquivos
      .filter((arquivo) => /(^|\/)route\.ts$/.test(arquivo))
      .filter((arquivo) => {
        const fonte = fonteDe(arquivo);
        return /export (async )?function (POST|PUT|PATCH|DELETE)\b/.test(fonte) && !fonte.includes('respostaRecusaDemo()');
      });
    expect(semGuarda).toEqual([]);
  });
});

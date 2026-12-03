// Autorização no servidor: as Server Functions do administrador recusam cliente e anunciante
// (403 via forbidden()) e quem não tem sessão (redirect para /entrar), sem tocar no banco.
// As Server Functions são alcançáveis por POST direto, por isso o teste chama a função em si,
// não a tela. Só a borda do Next é simulada (cookie e banco da requisição); exigirPapel é o real.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Banco } from '../lib/db/index.ts';
import { semear } from '../lib/db/seed.ts';
import { assinarSessao } from '../lib/sessao/assinatura.ts';
import { bancoMigrado, contar } from './ajuda.ts';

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

const SEGREDO = 'segredo-ficticio-de-teste-com-mais-de-32-caracteres';

beforeAll(() => {
  vi.stubEnv('SESSION_SECRET', SEGREDO);
  // forbidden() só funciona com experimental.authInterrupts (o next.config liga isto no app).
  vi.stubEnv('__NEXT_EXPERIMENTAL_AUTH_INTERRUPTS', 'true');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

function entrarComo(email: string | null): void {
  if (email === null) {
    estado.cookie = undefined;
    return;
  }
  const id = Number(estado.db?.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)?.id);
  estado.cookie = assinarSessao({ usuarioId: id, emitidaEm: Math.floor(Date.now() / 1000) }, SEGREDO);
}

function formulario(campos: Record<string, string>): FormData {
  const dados = new FormData();
  for (const [chave, valor] of Object.entries(campos)) dados.set(chave, valor);
  return dados;
}

/** Captura o "erro de controle" do Next (403, redirect) e devolve o digest. */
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

function fotografia(db: Banco) {
  return {
    taxas: db.prepare('SELECT slug, taxa_bps, atualizado_por FROM setores ORDER BY slug').all(),
    status: db.prepare('SELECT id, status FROM anuncios ORDER BY id').all(),
    emails: contar(db, 'SELECT count(*) AS n FROM emails'),
  };
}

const { aprovarAnuncioAcao, rejeitarAnuncioAcao, salvarTaxaAcao } = await import('../app/admin/acoes.ts');

describe('Server Functions do administrador', () => {
  let pendenteId = 0;

  beforeEach(() => {
    const db = bancoMigrado();
    semear(db);
    estado.db = db;
    pendenteId = Number(db.prepare("SELECT id FROM anuncios WHERE titulo = 'Kit sopa da semana'").get()?.id);
  });

  const acoes = () => [
    ['salvarTaxaAcao', () => salvarTaxaAcao(formulario({ setor: 'comida', taxa_bps: '0' }))],
    ['aprovarAnuncioAcao', () => aprovarAnuncioAcao(formulario({ anuncio_id: String(pendenteId) }))],
    [
      'rejeitarAnuncioAcao',
      () => rejeitarAnuncioAcao(formulario({ anuncio_id: String(pendenteId), motivo: 'Motivo qualquer.' })),
    ],
  ] as const;

  it.each([
    ['cliente', 'elisa@exemplo.test'],
    ['anunciante', 'bruno.comida@exemplo.test'],
  ])('%s recebe 403 e nada muda', async (_papel, email) => {
    entrarComo(email);
    const antes = fotografia(estado.db!);
    for (const [, acao] of acoes()) {
      expect(await digestDe(acao())).toBe('NEXT_HTTP_ERROR_FALLBACK;403');
    }
    expect(fotografia(estado.db!)).toEqual(antes);
  });

  it('sem sessão: redireciona para /entrar e nada muda', async () => {
    entrarComo(null);
    const antes = fotografia(estado.db!);
    for (const [, acao] of acoes()) {
      expect(await digestDe(acao())).toMatch(/^NEXT_REDIRECT;.*;\/entrar;/);
    }
    expect(fotografia(estado.db!)).toEqual(antes);
  });

  it('administrador altera a taxa e aprova', async () => {
    entrarComo('admin@exemplo.test');
    expect(await digestDe(salvarTaxaAcao(formulario({ setor: 'comida', taxa_bps: '1250' })))).toMatch(
      /;\/admin\/taxas\?resultado=salva&setor=comida;/,
    );
    expect(estado.db!.prepare("SELECT taxa_bps FROM setores WHERE slug = 'comida'").get()?.taxa_bps).toBe(1250);

    expect(await digestDe(aprovarAnuncioAcao(formulario({ anuncio_id: String(pendenteId) })))).toMatch(
      /resultado=aprovado/,
    );
    expect(estado.db!.prepare('SELECT status FROM anuncios WHERE id = ?').get(pendenteId)?.status).toBe('aprovado');
  });

  it('administrador: taxa fora do intervalo e rejeição sem motivo não gravam', async () => {
    entrarComo('admin@exemplo.test');
    const antes = fotografia(estado.db!);
    expect(await digestDe(salvarTaxaAcao(formulario({ setor: 'comida', taxa_bps: '3001' })))).toMatch(
      /resultado=invalida/,
    );
    expect(
      await digestDe(rejeitarAnuncioAcao(formulario({ anuncio_id: String(pendenteId), motivo: '   ' }))),
    ).toMatch(/resultado=erro-motivo/);
    expect(fotografia(estado.db!)).toEqual(antes);
  });
});

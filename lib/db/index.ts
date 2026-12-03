// Acesso ao banco SQLite local pelo módulo nativo node:sqlite (sem dependência nativa).
// Usado pelo app (Next), pelos scripts (node scripts/*.ts) e pelos testes (Vitest).
import { existsSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type StatementResultingChanges } from 'node:sqlite';

export type Banco = DatabaseSync;

export const CAMINHO_PADRAO_BANCO = './data/marketplace.db';

/**
 * Versão de schema que este código espera (= número da última migration em db/migrations).
 * Toda migration nova sobe esta constante; tests/migracoes.test.ts confere a igualdade.
 */
export const VERSAO_SCHEMA = 1;

/** Caminho do arquivo do banco: `DATABASE_PATH` ou `./data/marketplace.db`. */
export function caminhoDoBanco(): string {
  const valor = process.env.DATABASE_PATH?.trim();
  return valor ? valor : CAMINHO_PADRAO_BANCO;
}

/** Abre uma conexão nova, com chaves estrangeiras ligadas. `:memory:` serve para testes. */
export function abrirBanco(caminho: string = caminhoDoBanco()): Banco {
  if (caminho !== ':memory:') {
    mkdirSync(dirname(caminho), { recursive: true });
  }
  const db = new DatabaseSync(caminho);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  if (caminho !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  return db;
}

const globalComBanco = globalThis as typeof globalThis & {
  __bancoMarketplace?: { caminho: string; db: Banco };
};

/**
 * Conexão compartilhada do processo. Confere que o arquivo existe e está na `VERSAO_SCHEMA`:
 * o app não migra sozinho — `npm run db:reset` (ou `db:migrar`) prepara o arquivo.
 * Telas e componentes usam `bancoDaRequisicao()` (lib/db/requisicao.ts), que chama esta.
 */
export function obterBanco(): Banco {
  const caminho = caminhoDoBanco();
  const atual = globalComBanco.__bancoMarketplace;
  if (atual && atual.caminho === caminho && atual.db.isOpen) {
    return atual.db;
  }
  if (caminho !== ':memory:' && !existsSync(caminho)) {
    // Não abre (abrir criaria um arquivo vazio que confunde o db:seed depois).
    throw new Error(`Banco "${caminho}" não existe. Rode "npm run db:reset" (migra e semeia).`);
  }
  const db = abrirBanco(caminho);
  const versao = versaoDoSchema(db);
  if (versao !== VERSAO_SCHEMA) {
    db.close();
    throw new Error(
      `Banco "${caminho}" na versão de schema ${versao}, o código espera ${VERSAO_SCHEMA}. ` +
        'Rode "npm run db:migrar" (ou "npm run db:reset" para recriar com o seed).',
    );
  }
  globalComBanco.__bancoMarketplace = { caminho, db };
  return db;
}

/** Maior versão registrada em `migracoes`, ou 0 se a tabela não existe. */
export function versaoDoSchema(db: Banco): number {
  const tabela = db
    .prepare("SELECT 1 AS existe FROM sqlite_master WHERE type = 'table' AND name = 'migracoes'")
    .get();
  if (!tabela) return 0;
  return Number(db.prepare('SELECT coalesce(max(versao), 0) AS v FROM migracoes').get()?.v ?? 0);
}

/**
 * Toda escrita confere as linhas afetadas (regra do CLAUDE.md).
 * Lança se `changes` for diferente do esperado.
 */
export function exigirMudancas(
  resultado: StatementResultingChanges,
  esperado: number,
  contexto: string,
): void {
  const mudancas = Number(resultado.changes);
  if (mudancas !== esperado) {
    throw new Error(`${contexto}: esperava ${esperado} linha(s) afetada(s), obteve ${mudancas}.`);
  }
}

/** Insere uma linha, confere `changes === 1` e devolve o id gerado. */
export function inserir(
  db: Banco,
  sql: string,
  parametros: Record<string, string | number | null>,
  contexto: string,
): number {
  const resultado = db.prepare(sql).run(parametros);
  exigirMudancas(resultado, 1, contexto);
  return Number(resultado.lastInsertRowid);
}

const profundidadeSavepoint = new WeakMap<Banco, number>();

/**
 * Executa `fn` numa transação `BEGIN IMMEDIATE` (já reserva a escrita).
 * Chamada aninhada abre um SAVEPOINT: o erro da interna desfaz só a parte dela, mesmo
 * que a externa capture o erro e siga. Qualquer erro é relançado.
 */
export function emTransacao<T>(db: Banco, fn: () => T): T {
  if (db.isTransaction) {
    const nivel = (profundidadeSavepoint.get(db) ?? 0) + 1;
    profundidadeSavepoint.set(db, nivel);
    const nome = `sp_${nivel}`;
    db.exec(`SAVEPOINT ${nome};`);
    try {
      const resultado = fn();
      db.exec(`RELEASE ${nome};`);
      return resultado;
    } catch (erro) {
      db.exec(`ROLLBACK TO ${nome};`);
      db.exec(`RELEASE ${nome};`);
      throw erro;
    } finally {
      profundidadeSavepoint.set(db, nivel - 1);
    }
  }
  db.exec('BEGIN IMMEDIATE;');
  try {
    const resultado = fn();
    db.exec('COMMIT;');
    return resultado;
  } catch (erro) {
    if (db.isTransaction) {
      db.exec('ROLLBACK;');
    }
    throw erro;
  }
}

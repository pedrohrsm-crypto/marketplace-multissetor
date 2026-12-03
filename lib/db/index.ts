// Acesso ao banco SQLite local pelo módulo nativo node:sqlite (sem dependência nativa).
// Usado pelo app (Next), pelos scripts (node scripts/*.ts) e pelos testes (Vitest).
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync, type StatementResultingChanges } from 'node:sqlite';

export type Banco = DatabaseSync;

export const CAMINHO_PADRAO_BANCO = './data/marketplace.db';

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
 * Conexão compartilhada do processo (o app usa esta). Confere que as migrations já rodaram:
 * o app não migra sozinho — `npm run db:reset` (ou `db:migrar`) prepara o arquivo.
 */
export function obterBanco(): Banco {
  const caminho = caminhoDoBanco();
  const atual = globalComBanco.__bancoMarketplace;
  if (atual && atual.caminho === caminho && atual.db.isOpen) {
    return atual.db;
  }
  const db = abrirBanco(caminho);
  const tabela = db
    .prepare("SELECT 1 AS existe FROM sqlite_master WHERE type = 'table' AND name = 'migracoes'")
    .get();
  if (!tabela) {
    db.close();
    throw new Error(
      `Banco em "${caminho}" sem migrations aplicadas. Rode "npm run db:reset" (migra e semeia).`,
    );
  }
  globalComBanco.__bancoMarketplace = { caminho, db };
  return db;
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

/**
 * Executa `fn` numa transação (`BEGIN IMMEDIATE` por padrão, que já reserva a escrita).
 * Se já houver transação aberta, roda dentro dela. Qualquer erro desfaz tudo e é relançado.
 */
export function emTransacao<T>(db: Banco, fn: () => T): T {
  if (db.isTransaction) {
    return fn();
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

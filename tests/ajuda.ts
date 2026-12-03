import { abrirBanco, type Banco } from '../lib/db/index.ts';
import { aplicarMigracoes } from '../lib/db/migracoes.ts';

/** Banco em memória já migrado (sem seed). */
export function bancoMigrado(): Banco {
  const db = abrirBanco(':memory:');
  aplicarMigracoes(db);
  return db;
}

export function contar(db: Banco, sql: string, ...parametros: (string | number)[]): number {
  return Number(db.prepare(sql).get(...parametros)?.n);
}

// F8 · Banco do modo demo: SQLite EM MEMÓRIA, montado uma vez por processo (instância) a partir das
// migrations versionadas e do seed de demonstração, e travado com `PRAGMA query_only = ON`.
// Nada é escrito em disco (nem em ./data, nem em DATABASE_PATH). O driver é síncrono e a montagem
// inteira roda numa só volta do event loop: duas requisições simultâneas não montam dois bancos.
import { join } from 'node:path';
import { abrirBanco, VERSAO_SCHEMA, versaoDoSchema, type Banco } from './index.ts';
import { aplicarMigracoes } from './migracoes.ts';
import { semear } from './seed.ts';
import { atualizarTaxaSetor } from '../dominio/taxa.ts';

/**
 * Taxa de Comida com que a demo pública nasce: a mesma que a jornada do README deixa depois do ajuste
 * do administrador (1200 → 1300 bps). Mora só aqui; o README ("Demonstração online") e o post citam 13%.
 */
export const TAXA_COMIDA_DEMO_BPS = 1300;

const globalComDemo = globalThis as typeof globalThis & { __bancoDemo?: Banco };

/** Pasta das migrations a partir da raiz do projeto (no host, incluída pelo outputFileTracingIncludes). */
export function pastaMigracoesDemo(): string {
  return join(process.cwd(), 'db', 'migrations');
}

/** Monta um banco novo da demo (exportada para teste; o app usa `obterBancoDemo`). */
export function montarBancoDemo(pasta: string = pastaMigracoesDemo()): Banco {
  const db = abrirBanco(':memory:');
  try {
    aplicarMigracoes(db, pasta);
    const versao = versaoDoSchema(db);
    if (versao !== VERSAO_SCHEMA) {
      throw new Error(`Banco da demo na versão ${versao}, o código espera ${VERSAO_SCHEMA}.`);
    }
    semear(db);
    // Mesmo ajuste da jornada, pela regra de domínio, feito pelo administrador do seed (achado por papel).
    const admin = db.prepare("SELECT id FROM usuarios WHERE papel = 'admin' ORDER BY id LIMIT 1").get();
    if (typeof admin?.id !== 'number') throw new Error('Seed da demo sem administrador.');
    atualizarTaxaSetor(db, { setor: 'comida', taxaBps: TAXA_COMIDA_DEMO_BPS, adminId: admin.id });
    db.exec('PRAGMA query_only = ON;');
  } catch (erro) {
    db.close();
    throw erro;
  }
  return db;
}

/** Banco compartilhado da instância no modo demo (montado na primeira chamada). */
export function obterBancoDemo(): Banco {
  const atual = globalComDemo.__bancoDemo;
  if (atual && atual.isOpen) return atual;
  const db = montarBancoDemo();
  globalComDemo.__bancoDemo = db;
  return db;
}

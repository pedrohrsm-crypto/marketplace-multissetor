// Executor de migrations: aplica, em ordem, os arquivos db/migrations/NNN_nome.sql ainda não aplicados.
// Cada migration roda numa transação própria e fica registrada na tabela `migracoes`.
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { emTransacao, inserir, type Banco } from './index.ts';

// Sem `new URL('…', import.meta.url)`: o bundler do Next trata esse padrão como import de arquivo e
// quebra o build quando o app importa este módulo (modo demo, F8). Scripts e testes usam esta pasta;
// o app passa a sua (lib/db/demo.ts).
export const PASTA_MIGRACOES = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'db', 'migrations');

const PADRAO_ARQUIVO = /^(\d{3})_([a-z0-9_]+)\.sql$/;

export type Migracao = { versao: number; nome: string; arquivo: string };

/** Lista as migrations da pasta, conferindo nome e numeração contínua (001, 002, …). */
export function listarMigracoes(pasta: string = PASTA_MIGRACOES): Migracao[] {
  // turbopackIgnore: sem isso o build rastreia o projeto inteiro; o next.config inclui só db/migrations/*.sql.
  const arquivos = readdirSync(/*turbopackIgnore: true*/ pasta)
    .filter((arquivo) => arquivo.endsWith('.sql'))
    .sort();
  const migracoes = arquivos.map((arquivo) => {
    const casamento = PADRAO_ARQUIVO.exec(arquivo);
    if (!casamento || !casamento[1] || !casamento[2]) {
      throw new Error(`Migration com nome fora do padrão NNN_nome.sql: ${arquivo}`);
    }
    return { versao: Number(casamento[1]), nome: casamento[2], arquivo };
  });
  migracoes.forEach((migracao, indice) => {
    if (migracao.versao !== indice + 1) {
      throw new Error(
        `Numeração de migrations com buraco ou repetição: esperava ${indice + 1}, achou ${migracao.arquivo}`,
      );
    }
  });
  return migracoes;
}

/** Aplica as migrations pendentes e devolve os arquivos aplicados nesta chamada. */
export function aplicarMigracoes(db: Banco, pasta: string = PASTA_MIGRACOES): string[] {
  db.exec(`CREATE TABLE IF NOT EXISTS migracoes (
    versao     INTEGER PRIMARY KEY,
    nome       TEXT NOT NULL,
    aplicada_em TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  ) STRICT;`);

  const aplicadas = new Set(
    db
      .prepare('SELECT versao FROM migracoes')
      .all()
      .map((linha) => Number(linha.versao)),
  );

  const aplicadasAgora: string[] = [];
  for (const migracao of listarMigracoes(pasta)) {
    if (aplicadas.has(migracao.versao)) continue;
    const sql = readFileSync(/*turbopackIgnore: true*/ join(pasta, migracao.arquivo), 'utf8');
    emTransacao(db, () => {
      db.exec(sql);
      inserir(
        db,
        'INSERT INTO migracoes (versao, nome) VALUES (:versao, :nome)',
        { versao: migracao.versao, nome: migracao.nome },
        `registrar migration ${migracao.arquivo}`,
      );
    });
    aplicadasAgora.push(migracao.arquivo);
  }
  return aplicadasAgora;
}

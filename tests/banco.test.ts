import { existsSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { abrirBanco, emTransacao, exigirMudancas, inserir, obterBanco, VERSAO_SCHEMA } from '../lib/db/index.ts';
import { bancoMigrado, contar } from './ajuda.ts';

describe('helpers de banco', () => {
  it('exigirMudancas lança quando o número de linhas afetadas difere', () => {
    const db = bancoMigrado();
    const resultado = db.prepare("UPDATE usuarios SET nome = 'x' WHERE id = 999").run();
    expect(() => exigirMudancas(resultado, 1, 'atualizar usuário')).toThrow(
      'atualizar usuário: esperava 1 linha(s) afetada(s), obteve 0.',
    );
  });

  it('inserir lança quando um INSERT OR IGNORE duplicado não grava nada (changes = 0)', () => {
    const db = bancoMigrado();
    const sql = "INSERT OR IGNORE INTO usuarios (nome, email, papel) VALUES ('U', :email, 'cliente')";
    const id = inserir(db, sql, { email: 'repetido@exemplo.test' }, 'primeiro usuário');
    expect(id).toBeGreaterThan(0);
    expect(() => inserir(db, sql, { email: 'repetido@exemplo.test' }, 'usuário repetido')).toThrow(
      'usuário repetido: esperava 1 linha(s) afetada(s), obteve 0.',
    );
    expect(contar(db, 'SELECT count(*) AS n FROM usuarios')).toBe(1);
  });

  it('emTransacao desfaz tudo quando a função lança', () => {
    const db = bancoMigrado();
    expect(() =>
      emTransacao(db, () => {
        db.prepare("INSERT INTO usuarios (nome, email, papel) VALUES ('A', 'a@exemplo.test', 'cliente')").run();
        throw new Error('falha no meio');
      }),
    ).toThrow('falha no meio');
    expect(contar(db, 'SELECT count(*) AS n FROM usuarios')).toBe(0);
    expect(db.isTransaction).toBe(false);
  });

  it('transação aninhada que falha desfaz só a parte dela, mesmo se a externa capturar', () => {
    const db = bancoMigrado();
    const inserirUsuario = (email: string) =>
      db.prepare("INSERT INTO usuarios (nome, email, papel) VALUES ('U', ?, 'cliente')").run(email);
    emTransacao(db, () => {
      inserirUsuario('externo@exemplo.test');
      try {
        emTransacao(db, () => {
          inserirUsuario('interno@exemplo.test');
          throw new Error('falha interna');
        });
      } catch {
        // a externa segue de propósito
      }
    });
    const emails = db.prepare('SELECT email FROM usuarios').all().map((l) => l.email);
    expect(emails).toEqual(['externo@exemplo.test']);
    expect(db.isTransaction).toBe(false);
  });
});

describe('obterBanco', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('não cria arquivo quando o banco não existe e orienta o db:reset', () => {
    const caminho = join(mkdtempSync(join(tmpdir(), 'banco-')), 'ausente.db');
    vi.stubEnv('DATABASE_PATH', caminho);
    expect(() => obterBanco()).toThrow(/não existe.*db:reset/);
    expect(existsSync(caminho)).toBe(false);
  });

  it('recusa banco com schema atrasado e orienta o db:migrar', () => {
    const caminho = join(mkdtempSync(join(tmpdir(), 'banco-')), 'velho.db');
    abrirBanco(caminho).close(); // arquivo existe, sem migrations
    vi.stubEnv('DATABASE_PATH', caminho);
    expect(() => obterBanco()).toThrow(new RegExp(`versão de schema 0, o código espera ${VERSAO_SCHEMA}.*db:migrar`));
  });
});

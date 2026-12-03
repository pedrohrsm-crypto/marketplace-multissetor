import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { abrirBanco, VERSAO_SCHEMA, versaoDoSchema } from '../lib/db/index.ts';
import { aplicarMigracoes, listarMigracoes } from '../lib/db/migracoes.ts';
import { contar } from './ajuda.ts';

const TABELAS_DO_MVP = [
  'anuncios',
  'bloqueios_calendario',
  'cobrancas_simuladas',
  'emails',
  'eventos_webhook',
  'migracoes',
  'pagamentos',
  'pedidos',
  'setores',
  'usuarios',
];

describe('migrations', () => {
  it('migra do zero e cria todas as tabelas do MVP', () => {
    const db = abrirBanco(':memory:');
    const aplicadas = aplicarMigracoes(db);
    expect(aplicadas).toEqual(listarMigracoes().map((m) => m.arquivo));
    const tabelas = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((linha) => linha.name);
    expect(tabelas).toEqual(TABELAS_DO_MVP);
    expect(contar(db, 'SELECT count(*) AS n FROM migracoes')).toBe(aplicadas.length);
  });

  it('VERSAO_SCHEMA acompanha a última migration da pasta', () => {
    expect(VERSAO_SCHEMA).toBe(listarMigracoes().length);
    const db = abrirBanco(':memory:');
    expect(versaoDoSchema(db)).toBe(0);
    aplicarMigracoes(db);
    expect(versaoDoSchema(db)).toBe(VERSAO_SCHEMA);
  });

  it('é idempotente: rodar de novo não aplica nada', () => {
    const db = abrirBanco(':memory:');
    aplicarMigracoes(db);
    expect(aplicarMigracoes(db)).toEqual([]);
  });

  it('cria os índices por setor+status e por anúncio+datas', () => {
    const db = abrirBanco(':memory:');
    aplicarMigracoes(db);
    const indices = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'index' AND name LIKE 'idx_%'")
      .all()
      .map((linha) => linha.name);
    expect(indices).toContain('idx_anuncios_setor_status');
    expect(indices).toContain('idx_bloqueios_anuncio_datas');
  });

  it('recusa numeração com buraco', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'migr-'));
    writeFileSync(join(pasta, '001_a.sql'), 'CREATE TABLE a (x INTEGER) STRICT;');
    writeFileSync(join(pasta, '003_c.sql'), 'CREATE TABLE c (x INTEGER) STRICT;');
    expect(() => listarMigracoes(pasta)).toThrow(/buraco ou repetição/);
  });

  it('desfaz a migration inteira se uma instrução falha', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'migr-'));
    writeFileSync(join(pasta, '001_quebrada.sql'), 'CREATE TABLE ok (x INTEGER) STRICT; SELECT * FROM nao_existe;');
    const db = abrirBanco(':memory:');
    expect(() => aplicarMigracoes(db, pasta)).toThrow();
    expect(contar(db, "SELECT count(*) AS n FROM sqlite_master WHERE name = 'ok'")).toBe(0);
    expect(contar(db, 'SELECT count(*) AS n FROM migracoes')).toBe(0);
  });
});

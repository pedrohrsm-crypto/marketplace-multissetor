import { describe, expect, it } from 'vitest';
import { semear } from '../lib/db/seed.ts';
import { bancoMigrado, contar } from './ajuda.ts';

describe('seed de demonstração', () => {
  it('roda do zero sem erro e devolve as contagens gravadas', () => {
    const db = bancoMigrado();
    const resumo = semear(db);
    expect(resumo).toEqual({ usuarios: 6, setores: 3, anuncios: 12, bloqueios: 2, emails: 6 });
    expect(contar(db, 'SELECT count(*) AS n FROM usuarios')).toBe(resumo.usuarios);
    expect(contar(db, 'SELECT count(*) AS n FROM anuncios')).toBe(resumo.anuncios);
    expect(contar(db, 'SELECT count(*) AS n FROM bloqueios_calendario')).toBe(resumo.bloqueios);
    expect(contar(db, 'SELECT count(*) AS n FROM emails')).toBe(resumo.emails);
  });

  it('tem 1 admin, 3 anunciantes (um por setor) e 2 clientes', () => {
    const db = bancoMigrado();
    semear(db);
    expect(contar(db, "SELECT count(*) AS n FROM usuarios WHERE papel = 'admin'")).toBe(1);
    expect(contar(db, "SELECT count(*) AS n FROM usuarios WHERE papel = 'anunciante'")).toBe(3);
    expect(contar(db, "SELECT count(*) AS n FROM usuarios WHERE papel = 'cliente'")).toBe(2);
    expect(contar(db, 'SELECT count(DISTINCT setor) AS n FROM anuncios GROUP BY anunciante_id')).toBe(1);
  });

  it('cobre os três status e todos os setores têm anúncio aprovado', () => {
    const db = bancoMigrado();
    semear(db);
    for (const status of ['aprovado', 'pendente']) {
      expect(contar(db, 'SELECT count(*) AS n FROM anuncios WHERE status = ?', status)).toBeGreaterThan(0);
    }
    expect(contar(db, "SELECT count(*) AS n FROM anuncios WHERE status = 'rejeitado'")).toBe(1);
    for (const setor of ['comida', 'servicos', 'aluguel']) {
      expect(
        contar(db, "SELECT count(*) AS n FROM anuncios WHERE setor = ? AND status = 'aprovado'", setor),
      ).toBeGreaterThan(0);
    }
  });

  it('grava as taxas iniciais em bps (comida 12%, serviços 15%, aluguel 10%)', () => {
    const db = bancoMigrado();
    semear(db);
    const taxas = Object.fromEntries(
      db.prepare('SELECT slug, taxa_bps FROM setores').all().map((l) => [l.slug, l.taxa_bps]),
    );
    expect(taxas).toEqual({ comida: 1200, servicos: 1500, aluguel: 1000 });
  });

  it('só usa e-mails fictícios do domínio .test', () => {
    const db = bancoMigrado();
    semear(db);
    expect(contar(db, "SELECT count(*) AS n FROM usuarios WHERE email NOT LIKE '%@exemplo.test'")).toBe(0);
  });

  it('recusa semear um banco que já tem dados', () => {
    const db = bancoMigrado();
    semear(db);
    expect(() => semear(db)).toThrow(/db:reset/);
    expect(contar(db, 'SELECT count(*) AS n FROM usuarios')).toBe(6);
  });
});

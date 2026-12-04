import { describe, expect, it } from 'vitest';
import {
  atualizarTaxaSetor,
  calcularTaxa,
  listarTaxasSetores,
  TAXA_BPS_MAX,
  validarTaxaBps,
} from '../lib/dominio/taxa.ts';
import { semear } from '../lib/db/seed.ts';
import { bancoMigrado } from './ajuda.ts';

describe('calcularTaxa (arredondamento meio para cima, no centavo)', () => {
  it.each([
    // subtotal, bps, taxa esperada (exata entre parênteses)
    [1999, 1250, 250], // 249,875 → 250
    [1000, 1250, 125], // 125 exato
    [2890, 1200, 347], // 346,8 → 347
    [100, 50, 1], // 0,5 → 1 (meio sobe)
    [99, 50, 0], // 0,495 → 0
    [1, 4999, 0], // 0,4999 → 0
    [1, 5000, 1], // 0,5 → 1
    [42000, 1000, 4200],
    [12345, 0, 0],
    [12345, 10000, 12345],
    [0, 1500, 0],
  ])('%i centavos × %i bps → taxa %i', (subtotal, bps, taxa) => {
    const resultado = calcularTaxa(subtotal, bps);
    expect(resultado.taxaCentavos).toBe(taxa);
    expect(resultado.liquidoCentavos).toBe(subtotal - taxa);
  });

  it('taxa + líquido fecha o subtotal em toda a faixa (varredura)', () => {
    for (let subtotal = 1; subtotal <= 3000; subtotal += 7) {
      for (const bps of [1, 333, 1250, 1999, 3000]) {
        const { taxaCentavos, liquidoCentavos } = calcularTaxa(subtotal, bps);
        expect(taxaCentavos + liquidoCentavos).toBe(subtotal);
        // Diferença para o valor exato nunca passa de meio centavo.
        expect(Math.abs(taxaCentavos - (subtotal * bps) / 10000)).toBeLessThanOrEqual(0.5);
      }
    }
  });

  it('é exata em valores grandes (sem ponto flutuante)', () => {
    // 9.007.199.254.740.991 × 1250 passa de 2^53; o BigInt mantém a conta exata.
    const subtotal = Number.MAX_SAFE_INTEGER;
    const { taxaCentavos, liquidoCentavos } = calcularTaxa(subtotal, 1250);
    expect(BigInt(taxaCentavos)).toBe((BigInt(subtotal) * 1250n + 5000n) / 10000n);
    expect(taxaCentavos + liquidoCentavos).toBe(subtotal);
  });

  it.each([
    [-1, 1000],
    [10.5, 1000],
    [Number.NaN, 1000],
    [1000, -1],
    [1000, 10001],
    [1000, 12.5],
  ])('recusa entrada inválida (%s, %s)', (subtotal, bps) => {
    expect(() => calcularTaxa(subtotal, bps)).toThrow();
  });
});

describe('validarTaxaBps', () => {
  it.each(['0', '1250', '3000', ' 900 '])('aceita "%s"', (valor) => {
    expect(validarTaxaBps(valor)).toEqual({ ok: true, taxaBps: Number(valor.trim()) });
  });

  it.each(['3001', '-1', '12,5', '1e3', '', 'abc', '100000', null, 1250])('recusa %s', (valor) => {
    expect(validarTaxaBps(valor).ok).toBe(false);
  });

  it('o limite da tela é 30%', () => {
    expect(TAXA_BPS_MAX).toBe(3000);
  });
});

describe('atualizarTaxaSetor', () => {
  function bancoSemeado() {
    const db = bancoMigrado();
    semear(db);
    return db;
  }
  const idDe = (db: ReturnType<typeof bancoMigrado>, email: string) =>
    Number(db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)?.id);

  it('grava taxa, autor e instante', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    db.prepare("UPDATE setores SET atualizado_em = '2000-01-01T00:00:00.000Z', atualizado_por = NULL").run();
    atualizarTaxaSetor(db, { setor: 'comida', taxaBps: 1250, adminId: admin });
    const comida = listarTaxasSetores(db).find((s) => s.slug === 'comida');
    expect(comida).toMatchObject({ taxaBps: 1250, atualizadoPor: 'Ana Admin' });
    expect((comida?.atualizadoEm ?? '') > '2000-01-01T00:00:00.000Z').toBe(true);
    // Os outros setores não mudam.
    expect(listarTaxasSetores(db).find((s) => s.slug === 'servicos')?.taxaBps).toBe(1500);
  });

  it('recusa quem não é administrador, mesmo chamada direto (segunda barreira)', () => {
    const db = bancoSemeado();
    const anunciante = idDe(db, 'bruno.comida@exemplo.test');
    expect(() => atualizarTaxaSetor(db, { setor: 'comida', taxaBps: 0, adminId: anunciante })).toThrow(
      /esperava 1 linha/,
    );
    expect(listarTaxasSetores(db).find((s) => s.slug === 'comida')?.taxaBps).toBe(1200);
  });

  it('recusa taxa fora de 0–3000', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    expect(() => atualizarTaxaSetor(db, { setor: 'comida', taxaBps: 3001, adminId: admin })).toThrow(/intervalo/);
    expect(() => atualizarTaxaSetor(db, { setor: 'comida', taxaBps: -1, adminId: admin })).toThrow(/intervalo/);
  });
});

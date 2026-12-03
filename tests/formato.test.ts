import { describe, expect, it } from 'vitest';
import { formatarBps, formatarCentavos, formatarDataHora } from '../lib/formato.ts';

describe('formatação', () => {
  it('formata centavos inteiros em reais', () => {
    expect(formatarCentavos(289000).replace(/\s/g, ' ')).toBe('R$ 2.890,00');
    expect(formatarCentavos(5).replace(/\s/g, ' ')).toBe('R$ 0,05');
  });

  it('recusa valor que não é centavo inteiro', () => {
    expect(() => formatarCentavos(10.5)).toThrow(/centavos inválido/);
  });

  it('formata pontos-base como porcentagem', () => {
    expect(formatarBps(1200)).toBe('12%');
    expect(formatarBps(1250)).toBe('12,5%');
  });

  it('formata instante UTC no horário de Brasília', () => {
    expect(formatarDataHora('2026-12-03T21:05:00.000Z')).toBe('03/12/2026, 18:05');
  });
});

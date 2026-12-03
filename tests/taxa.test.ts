import { describe, expect, it } from 'vitest';
import { calcularTaxa } from '../lib/dominio/taxa.ts';

describe('calcularTaxa', () => {
  it('arredonda meia para cima: 1999 × 1250 bps = 249,875 → 250', () => {
    expect(calcularTaxa(1999, 1250)).toEqual({ taxaCentavos: 250, liquidoCentavos: 1749 });
  });

  it('0,5 centavo exato sobe; abaixo de 0,5 desce', () => {
    expect(calcularTaxa(50, 100)).toEqual({ taxaCentavos: 1, liquidoCentavos: 49 }); // 0,5
    expect(calcularTaxa(49, 100)).toEqual({ taxaCentavos: 0, liquidoCentavos: 49 }); // 0,49
  });

  it('taxa + líquido = subtotal nos extremos', () => {
    expect(calcularTaxa(2890, 0)).toEqual({ taxaCentavos: 0, liquidoCentavos: 2890 });
    expect(calcularTaxa(2890, 10_000)).toEqual({ taxaCentavos: 2890, liquidoCentavos: 0 });
    const grande = Number.MAX_SAFE_INTEGER;
    const { taxaCentavos, liquidoCentavos } = calcularTaxa(grande, 1234);
    expect(taxaCentavos + liquidoCentavos).toBe(grande);
  });

  it('recusa valores fora do domínio', () => {
    expect(() => calcularTaxa(-1, 100)).toThrow();
    expect(() => calcularTaxa(10.5, 100)).toThrow();
    expect(() => calcularTaxa(100, 10_001)).toThrow();
  });
});

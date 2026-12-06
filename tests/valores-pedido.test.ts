import { describe, expect, it } from 'vitest';
import { calcularSubtotal, ErroPedido, QUANTIDADE_MAXIMA, quantidadeValida } from '../lib/dominio/valores-pedido.ts';
import * as pedidos from '../lib/dominio/pedidos.ts';

// V3 visual-compra: as regras de valor do pedido moram num módulo puro (sem banco), usado pelo
// servidor e pela exibição do checkout no navegador.
describe('quantidadeValida', () => {
  it.each([
    [0, false],
    [1, true],
    [QUANTIDADE_MAXIMA, true],
    [QUANTIDADE_MAXIMA + 1, false],
    [1.5, false],
    [Number.NaN, false],
    [-1, false],
    [Number.POSITIVE_INFINITY, false],
  ])('%s → %s', (quantidade, esperado) => {
    expect(quantidadeValida(quantidade)).toBe(esperado);
  });
});

describe('calcularSubtotal', () => {
  it('multiplica o preço em centavos pela quantidade', () => {
    expect(calcularSubtotal(4190, 2)).toBe(8380);
  });

  it('recusa total fora do inteiro seguro com ErroPedido quantidade_invalida', () => {
    expect(() => calcularSubtotal(Number.MAX_SAFE_INTEGER, 2)).toThrow(ErroPedido);
    try {
      calcularSubtotal(Number.MAX_SAFE_INTEGER, 2);
    } catch (erro) {
      expect((erro as ErroPedido).codigo).toBe('quantidade_invalida');
    }
  });
});

describe('pedidos.ts reexporta o módulo puro (uma regra, um lugar)', () => {
  it('as mesmas funções, a mesma classe de erro e o mesmo limite', () => {
    expect(pedidos.calcularSubtotal).toBe(calcularSubtotal);
    expect(pedidos.quantidadeValida).toBe(quantidadeValida);
    expect(pedidos.ErroPedido).toBe(ErroPedido);
    expect(pedidos.QUANTIDADE_MAXIMA).toBe(QUANTIDADE_MAXIMA);
  });
});

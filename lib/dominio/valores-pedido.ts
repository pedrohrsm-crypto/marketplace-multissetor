// Valores do pedido: regras puras (sem banco), para o servidor e para a exibição no navegador.
// Lugar ÚNICO do subtotal e da validade da quantidade; `pedidos.ts` reexporta daqui.

export const QUANTIDADE_MAXIMA = 20;

export type CodigoErroPedido =
  | 'anuncio_indisponivel'
  | 'cliente_invalido'
  | 'quantidade_invalida'
  | 'datas_invalidas'
  | 'metodo_invalido'
  | 'pedido_inexistente'
  | 'nao_e_dono'
  | 'transicao_invalida';

export class ErroPedido extends Error {
  readonly codigo: CodigoErroPedido;
  constructor(codigo: CodigoErroPedido, mensagem: string) {
    super(mensagem);
    this.name = 'ErroPedido';
    this.codigo = codigo;
  }
}

/** Quantidade de itens ou horas aceita num pedido: inteiro de 1 a QUANTIDADE_MAXIMA. */
export function quantidadeValida(quantidade: number): boolean {
  return Number.isSafeInteger(quantidade) && quantidade >= 1 && quantidade <= QUANTIDADE_MAXIMA;
}

/** Subtotal = preço × quantidade (itens, horas ou noites), em centavos inteiros. A tela de reserva usa a mesma conta. */
export function calcularSubtotal(precoCentavos: number, quantidade: number): number {
  const subtotal = precoCentavos * quantidade;
  if (!Number.isSafeInteger(subtotal)) {
    throw new ErroPedido('quantidade_invalida', 'Valor do pedido fora do limite.');
  }
  return subtotal;
}

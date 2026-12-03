// Ponte pedido → cobrança no provedor (usada pelo checkout e pelo "pagar de novo").
import type { Pedido } from '../dominio/pedidos.ts';
import type { Cobranca, ProvedorPagamento } from './tipos.ts';

export function cobrarPedido(provedor: ProvedorPagamento, pedido: Pedido, emailCliente: string): Promise<Cobranca> {
  return provedor.criarCobranca(
    {
      id: pedido.id,
      titulo: pedido.anuncioTitulo,
      valorCentavos: pedido.subtotalCentavos,
      emailCliente,
      expiraEm: pedido.expiraEm,
    },
    pedido.metodo,
  );
}

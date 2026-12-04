// E-mails do pedido pago (F3 chama em `marcarPedidoPago`; modelo visual da F5).
import { montarEmail, type EmailRenderizado } from './layout.ts';

export function pedidoConfirmado(dados: {
  nome: string;
  titulo: string;
  pedidoId: number;
  total: string;
}): EmailRenderizado {
  return montarEmail({
    assunto: `Pedido nº ${dados.pedidoId} confirmado`,
    titulo: `Pedido nº ${dados.pedidoId} confirmado`,
    abertura: `Olá, ${dados.nome}. Recebemos o pagamento do pedido nº ${dados.pedidoId}.`,
    destaque: { tom: 'ok', rotulo: 'Situação', texto: 'Pagamento confirmado.' },
    detalhes: [
      ['Pedido', `nº ${dados.pedidoId}`],
      ['Anúncio', dados.titulo],
      ['Total pago', dados.total],
    ],
    fecho: ['Acompanhe seus pedidos na página Meus pedidos.'],
  });
}

export function novaVenda(dados: {
  nome: string;
  titulo: string;
  pedidoId: number;
  total: string;
  liquido: string;
}): EmailRenderizado {
  return montarEmail({
    assunto: `Nova venda: pedido nº ${dados.pedidoId}`,
    titulo: 'Você tem uma nova venda',
    abertura: `Olá, ${dados.nome}. O pedido nº ${dados.pedidoId} de "${dados.titulo}" foi pago.`,
    destaque: { tom: 'ok', texto: `Você recebe ${dados.liquido}, já descontada a taxa da plataforma.` },
    detalhes: [
      ['Pedido', `nº ${dados.pedidoId}`],
      ['Anúncio', dados.titulo],
      ['Valor da venda', dados.total],
      ['Líquido para você', dados.liquido],
    ],
    fecho: ['Veja o pedido e os totais do mês no seu painel de anunciante.'],
  });
}

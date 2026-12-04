// E-mail de reserva de aluguel confirmada. A F4 (calendário) chama `enviarEmail` com o template
// `reserva_confirmada`; o modelo visual é desta frente. Datas já formatadas por quem chama.
import { montarEmail, type EmailRenderizado } from './layout.ts';

export type DadosReservaConfirmada = {
  nome: string;
  titulo: string;
  pedidoId: number;
  /** Entrada, ex.: "24/12/2026". */
  dataInicio: string;
  /** Saída (fim exclusivo), ex.: "27/12/2026". */
  dataFim: string;
  noites: number;
  total: string;
};

export function reservaConfirmada(dados: DadosReservaConfirmada): EmailRenderizado {
  return montarEmail({
    assunto: `Reserva confirmada: ${dados.titulo}`,
    titulo: 'Reserva confirmada',
    abertura: `Olá, ${dados.nome}. Sua reserva de "${dados.titulo}" está confirmada (pedido nº ${dados.pedidoId}).`,
    destaque: { tom: 'ok', rotulo: 'Período reservado', texto: `${dados.dataInicio} a ${dados.dataFim}` },
    detalhes: [
      ['Imóvel', dados.titulo],
      ['Entrada', dados.dataInicio],
      ['Saída', dados.dataFim],
      ['Noites', String(dados.noites)],
      ['Total pago', dados.total],
      ['Pedido', `nº ${dados.pedidoId}`],
    ],
    fecho: ['Guarde este e-mail: ele resume o período da sua reserva.'],
  });
}

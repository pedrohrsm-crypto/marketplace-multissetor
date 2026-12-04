// E-mail de reserva de aluguel confirmada. A F4 (calendário) chama `enviarEmail` com o template
// `reserva_confirmada`; o modelo visual é desta frente. Contrato fixado pelo PM (04-Dez-2026):
// datas `AAAA-MM-DD` (como `data_inicio`/`data_fim`), `totalCentavos` inteiro — o modelo formata.
import { formatarCentavos } from '../../formato.ts';
import { montarEmail, type EmailRenderizado } from './layout.ts';

export type DadosReservaConfirmada = {
  nome: string;
  pedidoId: number;
  tituloAnuncio: string;
  /** Entrada, `AAAA-MM-DD`. */
  dataInicio: string;
  /** Saída, `AAAA-MM-DD` (fim exclusivo). */
  dataFim: string;
  noites: number;
  totalCentavos: number;
};

/** `AAAA-MM-DD` → `DD/MM/AAAA` (data de calendário, sem fuso). */
function dataBrasileira(data: string): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!partes) throw new Error(`Data de calendário inválida: ${data}`);
  return `${partes[3]}/${partes[2]}/${partes[1]}`;
}

export function reservaConfirmada(dados: DadosReservaConfirmada): EmailRenderizado {
  const entrada = dataBrasileira(dados.dataInicio);
  const saida = dataBrasileira(dados.dataFim);
  return montarEmail({
    assunto: `Reserva confirmada: ${dados.tituloAnuncio}`,
    titulo: 'Reserva confirmada',
    abertura: `Olá, ${dados.nome}. Sua reserva de "${dados.tituloAnuncio}" está confirmada (pedido nº ${dados.pedidoId}).`,
    destaque: { tom: 'ok', rotulo: 'Período reservado', texto: `${entrada} a ${saida}` },
    detalhes: [
      ['Imóvel', dados.tituloAnuncio],
      ['Entrada', entrada],
      ['Saída', saida],
      ['Noites', String(dados.noites)],
      ['Total pago', formatarCentavos(dados.totalCentavos)],
      ['Pedido', `nº ${dados.pedidoId}`],
    ],
    fecho: ['Guarde este e-mail: ele resume o período da sua reserva.'],
  });
}

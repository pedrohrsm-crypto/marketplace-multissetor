// Contrato do adaptador de pagamento. Dois modos: `simulado` (padrão, sem chave) e `mercadopago`
// (sandbox). O webhook só confia no status que `consultarPagamento` devolve — nunca no corpo do aviso.
import type { MetodoPagamento } from '../dominio/pedidos.ts';

export const PROVEDORES = ['simulado', 'mercadopago'] as const;
export type NomeProvedor = (typeof PROVEDORES)[number];

/** Status normalizado do pagamento na fonte. */
export type StatusPagamento = 'pendente' | 'aprovado' | 'recusado' | 'cancelado';

/** O mínimo do pedido que o provedor precisa para cobrar. */
export type PedidoParaCobranca = {
  id: number;
  titulo: string;
  valorCentavos: number;
  emailCliente: string;
  expiraEm: string | null;
  /** Uma por tentativa de cobrança: protege o reenvio da MESMA requisição, não bloqueia "pagar de novo". */
  chaveIdempotencia: string;
};

export type Cobranca = {
  /** Id da cobrança no provedor (pagamento Pix, preferência do cartão ou cobrança simulada). */
  id: string;
  /** Para onde o navegador do cliente vai pagar (URL absoluta do provedor ou caminho local). */
  redirecionarPara: string;
};

export type PagamentoConsultado = {
  id: string;
  status: StatusPagamento;
  pedidoId: number;
  valorCentavos: number;
};

export interface ProvedorPagamento {
  readonly nome: NomeProvedor;
  criarCobranca(pedido: PedidoParaCobranca, metodo: MetodoPagamento): Promise<Cobranca>;
  /** `null` quando o provedor não conhece o id. Erro de rede/API lança (o webhook responde 500). */
  consultarPagamento(id: string): Promise<PagamentoConsultado | null>;
}

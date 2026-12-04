// Provedor em modo SANDBOX (PAGAMENTOS_MODO=mercadopago + MP_ACCESS_TOKEN de teste).
// Pix: POST /v1/payments (com X-Idempotency-Key) → página do Pix com QR e copia-e-cola (ticket_url).
// Cartão: POST /checkout/preferences → checkout hospedado do provedor (sandbox_init_point).
// Consulta: GET /v1/payments/{id}. O `fetch` é injetável: os testes rodam sem rede e sem chave.
// Campos conferidos na doc oficial em 03-Dez-2026; os não confirmados estão listados no PR #3.
import type { MetodoPagamento } from '../dominio/pedidos.ts';
import type { Cobranca, PagamentoConsultado, PedidoParaCobranca, ProvedorPagamento, StatusPagamento } from './tipos.ts';

export const URL_API_PADRAO = 'https://api.mercadopago.com';

/** Vencimento mínimo do Pix aceito pelo provedor (doc: de 30 min a 30 dias), com folga de 1 min. */
export const VENCIMENTO_MINIMO_PIX_MS = 31 * 60 * 1000;

/** Pix pedido com menos de 31 min de prazo: o cliente precisa de um pedido novo, não de "tentar de novo". */
export class ErroPrazoPix extends Error {
  constructor(pedidoId: number) {
    super(`Pix do pedido ${pedidoId}: faltam menos de 31 min do prazo; faça um pedido novo.`);
    this.name = 'ErroPrazoPix';
  }
}

export type OpcoesMercadoPago = {
  accessToken: string;
  agora?: () => Date;
  /** URL pública do app (retorno do checkout e `notification_url`). */
  appUrl: string;
  fetch?: typeof fetch;
  urlApi?: string;
};

/** Status do provedor → status normalizado. Desconhecido conta como pendente (não paga nada). */
export function normalizarStatus(status: unknown): StatusPagamento {
  switch (status) {
    case 'approved':
      return 'aprovado';
    case 'rejected':
      return 'recusado';
    case 'cancelled':
    case 'refunded':
    case 'charged_back':
      return 'cancelado';
    default:
      return 'pendente';
  }
}

function reais(centavos: number): number {
  return centavos / 100;
}

function centavos(valor: unknown): number {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) throw new Error('transaction_amount ausente.');
  return Math.round(valor * 100);
}

function objeto(valor: unknown, contexto: string): Record<string, unknown> {
  if (typeof valor !== 'object' || valor === null) throw new Error(`${contexto}: resposta sem objeto.`);
  return valor as Record<string, unknown>;
}

function urlHttps(valor: unknown, contexto: string): string {
  if (typeof valor !== 'string' || !valor.startsWith('https://')) {
    throw new Error(`${contexto}: URL de pagamento ausente ou não https.`);
  }
  return valor;
}

export function criarProvedorMercadoPago(opcoes: OpcoesMercadoPago): ProvedorPagamento {
  const buscar = opcoes.fetch ?? fetch;
  const base = opcoes.urlApi ?? URL_API_PADRAO;
  const appUrl = opcoes.appUrl.replace(/\/+$/, '');
  // O provedor só entrega aviso em URL pública https; em localhost o webhook fica de fora.
  const urlNotificacao = appUrl.startsWith('https://') ? `${appUrl}/api/webhooks/pagamentos` : undefined;

  async function chamar(metodo: 'GET' | 'POST', caminho: string, corpo?: unknown, idempotencia?: string) {
    const cabecalhos: Record<string, string> = { Authorization: `Bearer ${opcoes.accessToken}` };
    if (corpo !== undefined) cabecalhos['Content-Type'] = 'application/json';
    if (idempotencia) cabecalhos['X-Idempotency-Key'] = idempotencia;
    const resposta = await buscar(`${base}${caminho}`, {
      method: metodo,
      headers: cabecalhos,
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
      signal: AbortSignal.timeout(10_000),
    });
    return resposta;
  }

  async function criarPix(pedido: PedidoParaCobranca): Promise<Cobranca> {
    const corpo: Record<string, unknown> = {
      transaction_amount: reais(pedido.valorCentavos),
      description: pedido.titulo,
      payment_method_id: 'pix',
      payer: { email: pedido.emailCliente },
      external_reference: String(pedido.id),
    };
    if (pedido.expiraEm) {
      // O Pix vence junto com o pedido: o provedor não aceita pagamento depois do nosso prazo.
      const restante = Date.parse(pedido.expiraEm) - (opcoes.agora?.() ?? new Date()).getTime();
      if (restante < VENCIMENTO_MINIMO_PIX_MS) {
        throw new ErroPrazoPix(pedido.id);
      }
      corpo.date_of_expiration = pedido.expiraEm;
    }
    if (urlNotificacao) corpo.notification_url = urlNotificacao;
    const resposta = await chamar('POST', '/v1/payments', corpo, pedido.chaveIdempotencia);
    if (!resposta.ok) throw new Error(`Criar Pix do pedido ${pedido.id}: HTTP ${resposta.status}.`);
    const dados = objeto(await resposta.json(), 'Criar Pix');
    const interacao = objeto(dados.point_of_interaction, 'Criar Pix (point_of_interaction)');
    const transacao = objeto(interacao.transaction_data, 'Criar Pix (transaction_data)');
    return { id: String(dados.id), redirecionarPara: urlHttps(transacao.ticket_url, 'Criar Pix') };
  }

  async function criarPreferenciaCartao(pedido: PedidoParaCobranca): Promise<Cobranca> {
    const retorno = `${appUrl}/pedidos?pedido=${pedido.id}`;
    const corpo: Record<string, unknown> = {
      items: [
        { id: String(pedido.id), title: pedido.titulo, quantity: 1, unit_price: reais(pedido.valorCentavos), currency_id: 'BRL' },
      ],
      external_reference: String(pedido.id),
      back_urls: { success: retorno, failure: retorno, pending: retorno },
      payment_methods: { excluded_payment_types: [{ id: 'ticket' }, { id: 'bank_transfer' }] },
    };
    if (appUrl.startsWith('https://')) corpo.auto_return = 'approved';
    if (pedido.expiraEm) {
      // O checkout hospedado deixa de aceitar pagamento quando o pedido vence.
      corpo.expires = true;
      corpo.expiration_date_to = pedido.expiraEm;
    }
    if (urlNotificacao) corpo.notification_url = urlNotificacao;
    const resposta = await chamar('POST', '/checkout/preferences', corpo, pedido.chaveIdempotencia);
    if (!resposta.ok) throw new Error(`Criar preferência do pedido ${pedido.id}: HTTP ${resposta.status}.`);
    const dados = objeto(await resposta.json(), 'Criar preferência');
    return {
      id: String(dados.id),
      redirecionarPara: urlHttps(dados.sandbox_init_point ?? dados.init_point, 'Criar preferência'),
    };
  }

  return {
    nome: 'mercadopago',
    async criarCobranca(pedido: PedidoParaCobranca, metodo: MetodoPagamento) {
      return metodo === 'pix' ? criarPix(pedido) : criarPreferenciaCartao(pedido);
    },
    async consultarPagamento(id: string): Promise<PagamentoConsultado | null> {
      // Id de pagamento do provedor é numérico; qualquer outra coisa nem sai daqui (sem injeção no caminho).
      if (!/^\d{1,20}$/.test(id)) return null;
      const resposta = await chamar('GET', `/v1/payments/${id}`);
      if (resposta.status === 404) return null;
      if (!resposta.ok) throw new Error(`Consultar pagamento ${id}: HTTP ${resposta.status}.`);
      const dados = objeto(await resposta.json(), 'Consultar pagamento');
      const pedidoId = Number(dados.external_reference);
      if (!Number.isSafeInteger(pedidoId) || pedidoId <= 0) return null;
      if (dados.currency_id !== undefined && dados.currency_id !== 'BRL') {
        throw new Error(`Pagamento ${id} em moeda inesperada.`);
      }
      return { id: String(dados.id ?? id), status: normalizarStatus(dados.status), pedidoId, valorCentavos: centavos(dados.transaction_amount) };
    },
  };
}

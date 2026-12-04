// Processamento do aviso de pagamento (framework 05 §5): assinatura conferida, anti-replay por janela,
// idempotência por (provedor, evento_id) com chave única, status consultado NA FONTE antes de mudar o
// pedido, e 500 se o banco falhar (o provedor reenvia). Usado pela rota e pelo modo simulado.
import { exigirMudancas, emTransacao, type Banco } from '../db/index.ts';
import { datasSoDoPedido } from '../dominio/calendario.ts';
import { marcarPedidoPago, obterPedido } from '../dominio/pedidos.ts';
import { verificarAssinatura } from './assinatura.ts';
import type { PagamentoConsultado, ProvedorPagamento } from './tipos.ts';

export const TAMANHO_MAXIMO_CORPO = 64 * 1024;

export type DependenciasWebhook = {
  db: Banco;
  provedor: ProvedorPagamento;
  segredo: string;
  agora?: () => Date;
  janelaMs?: number;
};

type Desfecho =
  | 'processado'
  | 'duplicado'
  | 'ignorado_tipo'
  | 'pedido_desconhecido'
  | 'pedido_divergente'
  | 'valor_divergente'
  | 'ja_pago'
  | 'pedido_encerrado';

function json(status: number, corpo: Record<string, unknown>): Response {
  return Response.json(corpo, { status, headers: { 'Cache-Control': 'no-store' } });
}

function textoOuNumero(valor: unknown): string | null {
  if (typeof valor === 'string' && valor.length > 0 && valor.length <= 128) return valor;
  if (typeof valor === 'number' && Number.isSafeInteger(valor)) return String(valor);
  return null;
}

function eventoJaRegistrado(db: Banco, provedor: string, eventoId: string): boolean {
  return Boolean(
    db.prepare('SELECT 1 AS existe FROM eventos_webhook WHERE provedor = ? AND evento_id = ?').get(provedor, eventoId),
  );
}

/**
 * Registra o evento (chave única). Devolve `false` se outro processamento já o registrou —
 * corrida entre duas entregas do mesmo aviso: só uma passa daqui.
 */
function registrarEvento(db: Banco, provedor: string, eventoId: string, tipo: string, payload: string, agoraIso: string): boolean {
  const resultado = db
    .prepare(
      `INSERT INTO eventos_webhook (provedor, evento_id, tipo, payload, recebido_em, processado_em)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (provedor, evento_id) DO NOTHING`,
    )
    .run(provedor, eventoId, tipo, payload, agoraIso, agoraIso);
  return Number(resultado.changes) === 1;
}

function aplicarPagamento(db: Banco, provedor: string, pagamento: PagamentoConsultado, agora: Date): Desfecho {
  const pedido = obterPedido(db, pagamento.pedidoId);
  if (!pedido) return 'pedido_desconhecido';
  const existente = db
    .prepare('SELECT pedido_id FROM pagamentos WHERE provedor = ? AND provedor_pagamento_id = ?')
    .get(provedor, pagamento.id);
  // Pagamento já ligado a outro pedido: anomalia para conciliação, não erro (500 faria o provedor
  // reenviar para sempre).
  if (existente && Number(existente.pedido_id) !== pedido.id) return 'pedido_divergente';
  const agoraIso = agora.toISOString();
  // Registro do pagamento: um por (provedor, id no provedor); o status acompanha a fonte.
  const gravado = db
    .prepare(
      `INSERT INTO pagamentos (pedido_id, provedor, provedor_pagamento_id, status, valor_centavos, criado_em, atualizado_em)
       VALUES (:pedido, :provedor, :id, :status, :valor, :agora, :agora)
       ON CONFLICT (provedor, provedor_pagamento_id)
       DO UPDATE SET status = excluded.status, atualizado_em = excluded.atualizado_em`,
    )
    .run({ pedido: pedido.id, provedor, id: pagamento.id, status: pagamento.status, valor: pagamento.valorCentavos, agora: agoraIso });
  exigirMudancas(gravado, 1, `gravar pagamento ${provedor}/${pagamento.id}`);

  if (pagamento.status !== 'aprovado') return 'processado';
  if (pagamento.valorCentavos !== pedido.subtotalCentavos) return 'valor_divergente';
  if (pedido.status === 'pago') return 'ja_pago';
  // Cancelado ou expirado e pago na fonte: fica em `pagamentos` como aprovado para conciliação
  // (estorno está fora do escopo do MVP).
  if (pedido.status !== 'aguardando_pagamento') return 'pedido_encerrado';
  // Aluguel (F4): aviso tardio, depois que o prazo liberou as datas e outra pessoa as reservou, não paga
  // uma segunda reserva sobreposta. Fica em `pagamentos` como aprovado para conciliação, como acima.
  if (
    pedido.dataInicio !== null &&
    pedido.dataFim !== null &&
    !datasSoDoPedido(db, { id: pedido.id, anuncioId: pedido.anuncioId, dataInicio: pedido.dataInicio, dataFim: pedido.dataFim }, agora)
  ) {
    return 'pedido_encerrado';
  }
  marcarPedidoPago(db, pedido.id, agora);
  return 'processado';
}

/** Trata `POST /api/webhooks/pagamentos`. Nunca lança: todo erro vira resposta HTTP. */
export async function tratarWebhook(requisicao: Request, deps: DependenciasWebhook): Promise<Response> {
  const agora = deps.agora?.() ?? new Date();
  const provedor = deps.provedor.nome;

  const tamanho = Number(requisicao.headers.get('content-length') ?? 0);
  if (tamanho > TAMANHO_MAXIMO_CORPO) return json(413, { erro: 'corpo grande demais' });
  let bruto: string;
  try {
    bruto = await requisicao.text();
  } catch (erro) {
    console.error('webhook: corpo ilegível', erro);
    return json(400, { erro: 'corpo ilegível' });
  }
  if (bruto.length > TAMANHO_MAXIMO_CORPO) return json(413, { erro: 'corpo grande demais' });

  let corpo: Record<string, unknown>;
  try {
    const lido: unknown = JSON.parse(bruto);
    if (typeof lido !== 'object' || lido === null || Array.isArray(lido)) throw new Error('não é objeto');
    corpo = lido as Record<string, unknown>;
  } catch (erro) {
    console.error('webhook: JSON inválido', erro);
    return json(400, { erro: 'JSON inválido' });
  }

  // `data.id` assinado é o da query string (como o provedor envia); o do corpo é só conferência.
  const url = new URL(requisicao.url);
  const dataId = url.searchParams.get('data.id');
  const dados = typeof corpo.data === 'object' && corpo.data !== null ? (corpo.data as Record<string, unknown>) : {};
  const dataIdCorpo = textoOuNumero(dados.id);

  const assinatura = verificarAssinatura({
    cabecalho: requisicao.headers.get('x-signature'),
    requestId: requisicao.headers.get('x-request-id'),
    dataId,
    segredo: deps.segredo,
    agoraMs: agora.getTime(),
    janelaMs: deps.janelaMs,
  });
  if (assinatura !== 'valida') return json(401, { erro: `assinatura ${assinatura}` });
  if (!dataId || (dataIdCorpo !== null && dataIdCorpo !== dataId)) {
    return json(400, { erro: 'data.id divergente' });
  }

  const eventoId = textoOuNumero(corpo.id);
  const tipo = typeof corpo.type === 'string' ? corpo.type : (url.searchParams.get('type') ?? '');
  if (!eventoId || !tipo) return json(400, { erro: 'evento sem id ou tipo' });

  try {
    if (eventoJaRegistrado(deps.db, provedor, eventoId)) return json(200, { desfecho: 'duplicado' });

    // A consulta à fonte é assíncrona (rede no sandbox): fica fora da transação síncrona do SQLite.
    const pagamento = tipo === 'payment' ? await deps.provedor.consultarPagamento(dataId) : null;
    // A fonte ainda não conhece o pagamento (consistência eventual): não registra o evento e pede
    // reenvio, senão o próximo aviso cairia em "duplicado" e o pagamento se perderia.
    if (tipo === 'payment' && !pagamento) return json(404, { erro: 'pagamento desconhecido na fonte' });

    const desfecho = emTransacao(deps.db, (): Desfecho => {
      if (!registrarEvento(deps.db, provedor, eventoId, tipo, bruto, agora.toISOString())) return 'duplicado';
      if (!pagamento) return 'ignorado_tipo';
      return aplicarPagamento(deps.db, provedor, pagamento, agora);
    });
    if (desfecho === 'valor_divergente' || desfecho === 'pedido_encerrado' || desfecho === 'pedido_divergente' || desfecho === 'pedido_desconhecido') {
      console.error(`webhook ${provedor}/${eventoId}: ${desfecho} (pagamento ${dataId})`);
    }
    return json(200, { desfecho });
  } catch (erro) {
    // Falha de banco ou da consulta: 500 para o provedor reenviar. A transação já foi desfeita,
    // então o evento não fica marcado e o reenvio é processado de novo.
    console.error(`webhook ${provedor}/${eventoId}: falha`, erro);
    return json(500, { erro: 'falha ao processar' });
  }
}

/** Monta o aviso que o modo simulado dispara: mesmo corpo, query e assinatura do provedor. */
export function montarAvisoSimulado(dados: {
  pagamentoId: string;
  appUrl: string;
  assinar: (dataId: string, requestId: string, ts: string) => string;
  agora?: Date;
}): Request {
  const agora = dados.agora ?? new Date();
  const requestId = crypto.randomUUID();
  const ts = String(Math.floor(agora.getTime() / 1000));
  const corpo = {
    id: crypto.randomUUID(),
    type: 'payment',
    action: 'payment.updated',
    api_version: 'v1',
    live_mode: false,
    date_created: agora.toISOString(),
    data: { id: dados.pagamentoId },
  };
  const url = `${dados.appUrl}/api/webhooks/pagamentos?data.id=${encodeURIComponent(dados.pagamentoId)}&type=payment`;
  return new Request(url, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-request-id': requestId,
      'x-signature': dados.assinar(dados.pagamentoId, requestId, ts),
    },
    body: JSON.stringify(corpo),
  });
}

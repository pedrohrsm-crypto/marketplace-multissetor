'use server';
// Server Functions do checkout e da lista de pedidos. Autorização no servidor: só cliente,
// e só sobre os próprios pedidos.
import { redirect } from 'next/navigation';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import {
  cancelarPedido,
  criarPedido,
  ErroPedido,
  exigirPedidoPagavel,
  METODOS_PAGAMENTO,
  type MetodoPagamento,
} from '@/lib/dominio/pedidos.ts';
import { cobrarPedido } from '@/lib/pagamentos/cobranca.ts';
import { obterProvedor, segredoWebhook, urlDoApp } from '@/lib/pagamentos/index.ts';
import { decidirCobrancaSimulada, obterCobrancaSimulada } from '@/lib/pagamentos/simulado.ts';
import { assinarWebhook } from '@/lib/pagamentos/assinatura.ts';
import { montarAvisoSimulado, tratarWebhook } from '@/lib/pagamentos/webhook.ts';
import { obterPedido } from '@/lib/dominio/pedidos.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';

function idPositivo(valor: unknown): number | null {
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
}

/** Cria o pedido e manda o cliente para a cobrança do provedor (ou para a página simulada). */
export async function finalizarCompra(anuncioId: number, formulario: FormData): Promise<void> {
  const sessao = await exigirPapel('cliente');
  const db = await bancoDaRequisicao();
  const metodo = String(formulario.get('metodo') ?? '');
  const quantidade = idPositivo(formulario.get('quantidade'));
  if (!(METODOS_PAGAMENTO as readonly string[]).includes(metodo)) redirect(`/checkout/${anuncioId}?erro=metodo_invalido`);
  if (quantidade === null) redirect(`/checkout/${anuncioId}?erro=quantidade_invalida`);

  let destino: string;
  try {
    const pedido = criarPedido(db, {
      anuncioId,
      clienteId: sessao.usuario.id,
      metodo: metodo as MetodoPagamento,
      quantidade,
    });
    destino = (await cobrarPedido(obterProvedor(db), pedido, sessao.usuario.email)).redirecionarPara;
  } catch (erro) {
    if (erro instanceof ErroPedido) redirect(`/checkout/${anuncioId}?erro=${erro.codigo}`);
    throw erro;
  }
  redirect(destino);
}

/** Nova cobrança para um pedido que ainda aguarda pagamento (ex.: depois de uma recusa). */
export async function pagarPedido(pedidoId: number): Promise<void> {
  const sessao = await exigirPapel('cliente');
  const db = await bancoDaRequisicao();
  let destino: string;
  try {
    const pedido = exigirPedidoPagavel(db, pedidoId, sessao.usuario.id);
    destino = (await cobrarPedido(obterProvedor(db), pedido, sessao.usuario.email)).redirecionarPara;
  } catch (erro) {
    if (erro instanceof ErroPedido) redirect(`/pedidos?pedido=${pedidoId}&erro=${erro.codigo}`);
    throw erro;
  }
  redirect(destino);
}

export async function cancelarMeuPedido(pedidoId: number): Promise<void> {
  const sessao = await exigirPapel('cliente');
  const db = await bancoDaRequisicao();
  try {
    cancelarPedido(db, pedidoId, sessao.usuario.id);
  } catch (erro) {
    if (erro instanceof ErroPedido) redirect(`/pedidos?pedido=${pedidoId}&erro=${erro.codigo}`);
    throw erro;
  }
  redirect(`/pedidos?pedido=${pedidoId}`);
}

/**
 * Botões "Aprovar"/"Recusar" da página Pagamento simulado: decide a cobrança no "provedor" e
 * dispara o MESMO webhook, assinado no mesmo formato, pelo mesmo código da rota.
 */
export async function decidirPagamentoSimulado(cobrancaId: string, decisao: 'aprovado' | 'recusado'): Promise<void> {
  const sessao = await exigirPapel('cliente');
  if (decisao !== 'aprovado' && decisao !== 'recusado') redirect('/pedidos');
  const db = await bancoDaRequisicao();
  const provedor = obterProvedor(db);
  if (provedor.nome !== 'simulado') redirect('/pedidos');
  const cobranca = obterCobrancaSimulada(db, cobrancaId);
  const pedido = cobranca ? obterPedido(db, cobranca.pedidoId) : null;
  if (!cobranca || !pedido || pedido.clienteId !== sessao.usuario.id) redirect('/pedidos');

  decidirCobrancaSimulada(db, cobranca.id, decisao);
  const segredo = segredoWebhook();
  const aviso = montarAvisoSimulado({
    pagamentoId: cobranca.id,
    appUrl: urlDoApp(),
    assinar: (dataId, requestId, ts) => assinarWebhook({ dataId, requestId, ts, segredo }),
  });
  const resposta = await tratarWebhook(aviso, { db, provedor, segredo });
  if (!resposta.ok) {
    redirect(`/pedidos?pedido=${pedido.id}&erro=webhook`);
  }
  redirect(`/pedidos?pedido=${pedido.id}`);
}

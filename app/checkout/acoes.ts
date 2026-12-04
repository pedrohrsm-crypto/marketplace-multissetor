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
import { ErroCalendario } from '@/lib/dominio/calendario.ts';
import { cobrarPedido } from '@/lib/pagamentos/cobranca.ts';
import { ErroPrazoPix } from '@/lib/pagamentos/mercadopago.ts';
import { obterProvedor, segredoWebhook, urlDoApp } from '@/lib/pagamentos/index.ts';
import { decidirCobrancaSimulada, obterCobrancaSimulada, reabrirCobrancaSimulada } from '@/lib/pagamentos/simulado.ts';
import { assinarWebhook } from '@/lib/pagamentos/assinatura.ts';
import { montarAvisoSimulado, tratarWebhook } from '@/lib/pagamentos/webhook.ts';
import { obterPedido, type Pedido } from '@/lib/dominio/pedidos.ts';
import type { ProvedorPagamento } from '@/lib/pagamentos/tipos.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { recusarEscritaNaDemo } from '@/lib/demo-guarda.ts';

/**
 * Cria a cobrança no provedor. Se o provedor falhar, o pedido continua em /pedidos (pagar de novo
 * ou cancelar) em vez de virar um órfão atrás de uma tela de erro.
 */
async function urlDaCobranca(provedor: ProvedorPagamento, pedido: Pedido, email: string): Promise<string> {
  try {
    return (await cobrarPedido(provedor, pedido, email)).redirecionarPara;
  } catch (erro) {
    if (erro instanceof ErroPrazoPix) return `/pedidos?pedido=${pedido.id}&erro=prazo_pix`;
    console.error(`cobrança do pedido ${pedido.id} falhou`, erro);
    return `/pedidos?pedido=${pedido.id}&erro=cobranca`;
  }
}

function idPositivo(valor: unknown): number | null {
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
}

/**
 * Cria o pedido e manda o cliente para a cobrança do provedor (ou para a página simulada).
 * Aluguel (F4): o formulário do calendário envia `entrada` e `saida` (em vez de `quantidade`); as
 * datas são reservadas dentro do `criarPedido` e um erro volta para a tela de reserva.
 */
export async function finalizarCompra(anuncioId: number, formulario: FormData): Promise<void> {
  recusarEscritaNaDemo();
  const sessao = await exigirPapel('cliente');
  const db = await bancoDaRequisicao();
  const metodo = String(formulario.get('metodo') ?? '');
  const dataInicio = String(formulario.get('entrada') ?? '');
  const dataFim = String(formulario.get('saida') ?? '');
  const comDatas = dataInicio !== '' || dataFim !== '';
  const telaDeErro = (codigo: string) =>
    comDatas ? `/anuncio/${anuncioId}/reservar?erro=${codigo}` : `/checkout/${anuncioId}?erro=${codigo}`;
  const quantidade = comDatas ? null : idPositivo(formulario.get('quantidade'));
  if (!(METODOS_PAGAMENTO as readonly string[]).includes(metodo)) redirect(telaDeErro('metodo_invalido'));
  if (!comDatas && quantidade === null) redirect(telaDeErro('quantidade_invalida'));

  let destino: string;
  try {
    const pedido = criarPedido(db, {
      anuncioId,
      clienteId: sessao.usuario.id,
      metodo: metodo as MetodoPagamento,
      ...(comDatas ? { dataInicio, dataFim } : { quantidade: quantidade ?? undefined }),
    });
    destino = await urlDaCobranca(obterProvedor(db), pedido, sessao.usuario.email);
  } catch (erro) {
    if (erro instanceof ErroPedido || erro instanceof ErroCalendario) redirect(telaDeErro(erro.codigo));
    throw erro;
  }
  redirect(destino);
}

/** Nova cobrança para um pedido que ainda aguarda pagamento (ex.: depois de uma recusa). */
export async function pagarPedido(pedidoId: number): Promise<void> {
  recusarEscritaNaDemo();
  const sessao = await exigirPapel('cliente');
  const db = await bancoDaRequisicao();
  let destino: string;
  try {
    const pedido = exigirPedidoPagavel(db, pedidoId, sessao.usuario.id);
    destino = await urlDaCobranca(obterProvedor(db), pedido, sessao.usuario.email);
  } catch (erro) {
    if (erro instanceof ErroPedido) redirect(`/pedidos?pedido=${pedidoId}&erro=${erro.codigo}`);
    throw erro;
  }
  redirect(destino);
}

export async function cancelarMeuPedido(pedidoId: number): Promise<void> {
  recusarEscritaNaDemo();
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
  recusarEscritaNaDemo();
  const sessao = await exigirPapel('cliente');
  if (decisao !== 'aprovado' && decisao !== 'recusado') redirect('/pedidos');
  const db = await bancoDaRequisicao();
  const provedor = obterProvedor(db);
  if (provedor.nome !== 'simulado') redirect('/pedidos');
  const cobranca = obterCobrancaSimulada(db, cobrancaId);
  const pedido = cobranca ? obterPedido(db, cobranca.pedidoId) : null;
  if (!cobranca || !pedido || pedido.clienteId !== sessao.usuario.id) redirect('/pedidos');
  try {
    // Mesma regra de prazo e status do "Pagar": pedido cancelado, expirado ou pago não é decidido.
    exigirPedidoPagavel(db, pedido.id, sessao.usuario.id);
  } catch (erro) {
    if (erro instanceof ErroPedido) redirect(`/pedidos?pedido=${pedido.id}&erro=${erro.codigo}`);
    throw erro;
  }
  if (!decidirCobrancaSimulada(db, cobranca.id, decisao)) {
    redirect(`/pedidos?pedido=${pedido.id}&erro=ja_decidida`);
  }

  const segredo = segredoWebhook();
  const aviso = montarAvisoSimulado({
    pagamentoId: cobranca.id,
    appUrl: urlDoApp(),
    assinar: (dataId, requestId, ts) => assinarWebhook({ dataId, requestId, ts, segredo }),
  });
  const resposta = await tratarWebhook(aviso, { db, provedor, segredo });
  const desfecho = resposta.ok ? String(((await resposta.json()) as { desfecho?: unknown }).desfecho) : null;
  if (desfecho !== 'processado') {
    if (!resposta.ok) reabrirCobrancaSimulada(db, cobranca.id);
    redirect(`/pedidos?pedido=${pedido.id}&erro=webhook`);
  }
  redirect(`/pedidos?pedido=${pedido.id}`);
}

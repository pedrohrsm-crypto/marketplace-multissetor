import type { Metadata } from 'next';
import Link from 'next/link';
import { cancelarMeuPedido, pagarPedido } from '@/app/checkout/acoes';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { expirarPedidosVencidos, listarPedidosDoCliente, type StatusPedido } from '@/lib/dominio/pedidos.ts';
import { formatarCentavos, formatarDataHora, formatarDataIso } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { modoDemo } from '@/lib/demo.ts';

export const metadata: Metadata = { title: 'Meus pedidos' };

const rotuloStatus: Record<StatusPedido, string> = {
  aguardando_pagamento: 'Aguardando pagamento',
  pago: 'Pago',
  cancelado: 'Cancelado',
  expirado: 'Expirado',
};

const mensagensErro: Record<string, string> = {
  webhook: 'Não foi possível confirmar o pagamento agora. Tente de novo em instantes.',
  cobranca: 'Não foi possível abrir o pagamento agora. O pedido continua aqui: tente Pagar de novo ou cancele.',
  prazo_pix: 'Falta pouco para este pedido vencer e o Pix exige pelo menos 30 minutos. Cancele-o e faça um pedido novo.',
  ja_decidida: 'Esta cobrança já tinha sido decidida.',
  transicao_invalida: 'Este pedido não aceita mais essa ação.',
  nao_e_dono: 'Pedido não encontrado.',
  pedido_inexistente: 'Pedido não encontrado.',
};

export default async function PaginaPedidos({ searchParams }: PageProps<'/pedidos'>) {
  const { pedido: destacado, erro } = await searchParams;
  const sessao = await exigirPapel('cliente');
  const db = await bancoDaRequisicao();
  // F8: no modo demo o banco é só leitura (e o seed não tem pedidos a expirar).
  if (!modoDemo()) expirarPedidosVencidos(db, sessao.usuario.id);
  const pedidos = listarPedidosDoCliente(db, sessao.usuario.id);
  const idDestacado = typeof destacado === 'string' ? Number(destacado) : null;
  const mensagem = typeof erro === 'string' ? mensagensErro[erro] ?? 'Algo deu errado.' : null;

  return (
    <>
      <h1>Meus pedidos</h1>
      {mensagem ? (
        <p role="alert" className="alerta">
          {mensagem}
        </p>
      ) : null}
      {pedidos.length === 0 ? (
        <p>
          Você ainda não fez pedidos. <Link href="/">Ver anúncios</Link>
        </p>
      ) : (
        <ul className="lista-pedidos">
          {pedidos.map((pedido) => (
            <li key={pedido.id}>
              <article
                className="cartao pedido"
                data-testid={`pedido-${pedido.id}`}
                aria-current={pedido.id === idDestacado ? 'true' : undefined}
              >
                <div className="cartao__corpo">
                  <h2>
                    Pedido nº {pedido.id} · {pedido.anuncioTitulo}
                  </h2>
                  <p>
                    <span className={`etiqueta etiqueta--${pedido.status}`} data-testid="status-pedido">
                      {rotuloStatus[pedido.status]}
                    </span>
                  </p>
                  <dl className="dados">
                    <dt>Total</dt>
                    <dd>{formatarCentavos(pedido.subtotalCentavos)}</dd>
                    <dt>{pedido.unidade === 'noite' ? 'Noites' : 'Quantidade'}</dt>
                    <dd>{pedido.quantidade}</dd>
                    {pedido.dataInicio && pedido.dataFim ? (
                      <>
                        <dt>Entrada</dt>
                        <dd>{formatarDataIso(pedido.dataInicio)}</dd>
                        <dt>Saída</dt>
                        <dd>{formatarDataIso(pedido.dataFim)}</dd>
                      </>
                    ) : null}
                    <dt>Forma</dt>
                    <dd>{pedido.metodo === 'pix' ? 'Pix' : 'Cartão de crédito'}</dd>
                    <dt>Feito em</dt>
                    <dd>{formatarDataHora(pedido.criadoEm)}</dd>
                    {pedido.pagoEm ? (
                      <>
                        <dt>Pago em</dt>
                        <dd>{formatarDataHora(pedido.pagoEm)}</dd>
                      </>
                    ) : null}
                  </dl>
                  {pedido.status === 'aguardando_pagamento' ? (
                    <div className="acoes">
                      <form action={pagarPedido.bind(null, pedido.id)}>
                        <button type="submit" className="botao">
                          Pagar
                        </button>
                      </form>
                      <form action={cancelarMeuPedido.bind(null, pedido.id)}>
                        <button type="submit" className="botao botao--secundario">
                          Cancelar pedido
                        </button>
                      </form>
                    </div>
                  ) : null}
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

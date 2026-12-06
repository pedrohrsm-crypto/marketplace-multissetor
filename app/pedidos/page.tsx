import type { Metadata } from 'next';
import Link from 'next/link';
import { cancelarMeuPedido, pagarPedido } from '@/app/checkout/acoes';
import { ChipStatus } from '@/components/ChipStatus';
import { Dinheiro } from '@/components/Dinheiro';
import { Estado } from '@/components/Estado';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { expirarPedidosVencidos, listarPedidosDoCliente } from '@/lib/dominio/pedidos.ts';
import { formatarDataHora, formatarDataIso } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { modoDemo } from '@/lib/demo.ts';

export const metadata: Metadata = { title: 'Meus pedidos' };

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
  const pedidoDoErro = mensagem && idDestacado !== null ? pedidos.find((pedido) => pedido.id === idDestacado) : undefined;

  return (
    <>
      <h1 id="titulo-pedidos">Meus pedidos</h1>
      {mensagem ? (
        <div role="alert" className="compra__estado">
          <Estado
            tipo="erro"
            titulo="Não deu certo"
            acao={
              pedidoDoErro ? (
                <a href={`#pedido-${pedidoDoErro.id}`} className="botao botao--secundario">
                  Ver o pedido nº {pedidoDoErro.id}
                </a>
              ) : undefined
            }
          >
            <p>{mensagem}</p>
          </Estado>
        </div>
      ) : null}
      {pedidos.length === 0 ? (
        <Estado
          titulo="Nenhum pedido ainda"
          acao={
            <Link href="/" className="botao">
              Ver anúncios
            </Link>
          }
        >
          <p>Você ainda não fez pedidos.</p>
        </Estado>
      ) : (
        <div className="lista-pedidos">
          <table className="tabela tabela--empilhada" role="table" aria-labelledby="titulo-pedidos">
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Pedido</th>
                <th scope="col" role="columnheader">Status</th>
                <th scope="col" role="columnheader">Período ou quantidade</th>
                <th scope="col" role="columnheader">Forma</th>
                <th scope="col" role="columnheader" className="num">Feito em</th>
                <th scope="col" role="columnheader" className="num">Total</th>
                <th scope="col" role="columnheader">
                  <span className="so-leitor">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {pedidos.map((pedido) => (
                <tr
                  key={pedido.id}
                  id={`pedido-${pedido.id}`}
                  role="row"
                  className="pedido"
                  data-testid={`pedido-${pedido.id}`}
                  aria-current={pedido.id === idDestacado ? 'true' : undefined}
                >
                  <th scope="row" role="rowheader" data-rotulo="Pedido">
                    <span className="mono">nº {pedido.id}</span>
                    <span className="bloco pedido__titulo">{pedido.anuncioTitulo}</span>
                  </th>
                  <td role="cell" data-rotulo="Status">
                    <ChipStatus status={pedido.status} testId="status-pedido" />
                  </td>
                  <td role="cell" data-rotulo={pedido.dataInicio ? 'Período' : 'Quantidade'}>
                    <div>
                      {pedido.dataInicio && pedido.dataFim ? (
                        <>
                          <span className="mono">
                            {formatarDataIso(pedido.dataInicio)} a {formatarDataIso(pedido.dataFim)}
                          </span>
                          <span className="suave bloco">
                            {pedido.quantidade} {pedido.quantidade === 1 ? 'noite' : 'noites'}
                          </span>
                        </>
                      ) : (
                        <span className="mono">{pedido.quantidade}</span>
                      )}
                    </div>
                  </td>
                  <td role="cell" data-rotulo="Forma">
                    {pedido.metodo === 'pix' ? 'Pix' : 'Cartão de crédito'}
                  </td>
                  <td role="cell" data-rotulo="Feito em" className="num">
                    <div>
                      <span className="mono">{formatarDataHora(pedido.criadoEm)}</span>
                      {pedido.pagoEm ? (
                        <span className="suave bloco">
                          Pago em <span className="mono">{formatarDataHora(pedido.pagoEm)}</span>
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td role="cell" data-rotulo="Total" className="num">
                    <Dinheiro centavos={pedido.subtotalCentavos} />
                  </td>
                  <td role="cell" data-rotulo="Ações" className="pedido__acoes">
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
                    ) : (
                      <span className="suave">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

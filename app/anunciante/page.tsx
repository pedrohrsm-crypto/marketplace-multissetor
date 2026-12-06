import type { Metadata } from 'next';
import Link from 'next/link';
import { listarSetores, type Unidade } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { listarAnunciosDoAnunciante } from '@/lib/dominio/anuncios.ts';
import {
  FILTROS_PEDIDO,
  LIMITE_PEDIDOS_PAINEL,
  lerFiltroPedido,
  listarPedidosRecebidos,
  resumoMensal,
  type FiltroPedido,
} from '@/lib/dominio/relatorios.ts';
import { formatarBps, formatarDataHora, formatarDataIso, formatarMes } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { ChipStatus, ROTULO_STATUS } from '@/components/ChipStatus';
import { Dinheiro } from '@/components/Dinheiro';
import { ListaMeusAnuncios } from '@/components/ListaMeusAnuncios';

export const metadata: Metadata = { title: 'Painel do anunciante' };

const ROTULO_A_CONCILIAR = 'Pagamento a conciliar';

/** Rótulo do filtro: os status vêm do mapa único do ChipStatus; só "a conciliar" não é um status. */
function rotuloDoFiltro(filtro: FiltroPedido): string {
  return filtro === 'a_conciliar' ? ROTULO_A_CONCILIAR : ROTULO_STATUS[filtro];
}

const ANUNCIOS_NO_PAINEL = 5;

const NOME_UNIDADE = { item: ['item', 'itens'], hora: ['hora', 'horas'], noite: ['noite', 'noites'] } as const;

function quantidadePorExtenso(unidade: Unidade, quantidade: number): string {
  return NOME_UNIDADE[unidade][quantidade === 1 ? 0 : 1];
}

export default async function PainelAnunciante({ searchParams }: PageProps<'/anunciante'>) {
  const { usuario } = await exigirPapel('anunciante');
  const { status } = await searchParams;
  const filtro = lerFiltroPedido(status);
  const db = await bancoDaRequisicao();
  const resumo = resumoMensal(db, usuario.id);
  const { pedidos, truncado } = listarPedidosRecebidos(db, usuario.id, filtro);
  const anuncios = listarAnunciosDoAnunciante(db, usuario.id);
  const nomeSetor = new Map(listarSetores(db).map((setor) => [setor.slug, setor.nome]));

  return (
    <>
      <div className="titulo-acao">
        <h1>Painel do anunciante</h1>
        <Link href="/anunciante/anuncios/novo" className="botao">
          Novo anúncio
        </Link>
      </div>

      <section aria-labelledby="titulo-resumo">
        <h2 id="titulo-resumo">Vendas pagas em {formatarMes(resumo.mes)}</h2>
        <div className="painel-liquido">
          <p className="painel-liquido__rotulo">Líquido para você</p>
          <p className="painel-liquido__valor" data-testid="resumo-liquido">
            <Dinheiro centavos={resumo.liquidoCentavos} tamanho="display" />
          </p>
          <dl className="resumo" data-testid="resumo-mes">
            <div className="resumo__item">
              <dt>Vendas pagas</dt>
              <dd className="mono" data-testid="resumo-vendas">{resumo.vendasPagas}</dd>
            </div>
            <div className="resumo__item">
              <dt>Valor bruto</dt>
              <dd data-testid="resumo-bruto">
                <Dinheiro centavos={resumo.brutoCentavos} />
              </dd>
            </div>
            <div className="resumo__item">
              <dt>Taxa da plataforma</dt>
              <dd data-testid="resumo-taxa">
                <Dinheiro centavos={resumo.taxaCentavos} />
              </dd>
            </div>
          </dl>
        </div>
        <p className="suave">
          Somas dos valores gravados em cada pedido pago no mês: mudar a taxa de um setor depois não altera
          pedidos antigos.
        </p>
        {resumo.aConciliar > 0 ? (
          <p role="status" className="alerta" data-testid="aviso-conciliar">
            {resumo.aConciliar === 1
              ? '1 pedido encerrado tem pagamento aprovado'
              : `${resumo.aConciliar} pedidos encerrados têm pagamento aprovado`}{' '}
            no provedor e não entra nos totais.{' '}
            <Link href="/anunciante?status=a_conciliar">Ver pagamentos a conciliar</Link>
          </p>
        ) : null}
      </section>

      <section aria-labelledby="titulo-pedidos" className="secao-painel">
        <h2 id="titulo-pedidos">Pedidos recebidos</h2>
        <nav aria-label="Filtrar pedidos por status">
          <ul className="filtros-pedido">
            <li>
              <Link href="/anunciante" aria-current={filtro === null ? 'true' : undefined}>
                Todos
              </Link>
            </li>
            {FILTROS_PEDIDO.map((opcao) => (
              <li key={opcao}>
                <Link href={`/anunciante?status=${opcao}`} aria-current={filtro === opcao ? 'true' : undefined}>
                  {rotuloDoFiltro(opcao)}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {pedidos.length === 0 ? (
          <p className="suave" data-testid="sem-pedidos">
            {filtro === null
              ? 'Nenhum pedido recebido ainda. Quando um cliente comprar um dos seus anúncios, ele aparece aqui.'
              : `Nenhum pedido com o filtro “${rotuloDoFiltro(filtro)}”.`}
          </p>
        ) : (
          <>
            <p className="suave">
              Bruto → taxa → líquido. A taxa de cada linha é a do momento da compra: taxa congelada no pedido.
            </p>
            <div className="lista-pedidos">
              <table className="tabela tabela--empilhada" data-testid="tabela-pedidos" role="table">
                <caption className="so-leitor">Pedidos recebidos nos seus anúncios</caption>
                <thead role="rowgroup">
                  <tr role="row">
                    <th scope="col" role="columnheader">Pedido</th>
                    <th scope="col" role="columnheader">Cliente</th>
                    <th scope="col" role="columnheader">Período</th>
                    <th scope="col" role="columnheader">Status</th>
                    <th scope="col" role="columnheader" className="num">Bruto</th>
                    <th scope="col" role="columnheader" className="num">Taxa</th>
                    <th scope="col" role="columnheader" className="num">Líquido</th>
                  </tr>
                </thead>
                <tbody role="rowgroup">
                  {pedidos.map((pedido) => (
                    <tr key={pedido.id} role="row" data-testid={`pedido-recebido-${pedido.id}`}>
                      <th scope="row" role="rowheader" data-rotulo="Pedido">
                        <span className="mono">nº {pedido.id}</span>
                        <span className="suave bloco">{pedido.anuncioTitulo}</span>
                      </th>
                      <td role="cell" data-rotulo="Cliente"><div>{pedido.clienteNome}</div></td>
                      <td role="cell" data-rotulo="Período"><div>
                        {pedido.dataInicio && pedido.dataFim ? (
                          <>
                            <span className="mono">
                              {formatarDataIso(pedido.dataInicio)} a {formatarDataIso(pedido.dataFim)}
                            </span>
                            <span className="suave bloco">
                              {pedido.quantidade} {quantidadePorExtenso('noite', pedido.quantidade)}
                            </span>
                          </>
                        ) : (
                          <>
                            {pedido.quantidade} {quantidadePorExtenso(pedido.unidade, pedido.quantidade)}
                            <span className="suave bloco mono">{formatarDataHora(pedido.pagoEm ?? pedido.criadoEm)}</span>
                          </>
                        )}
                      </div></td>
                      <td role="cell" data-rotulo="Status"><div className="pilha-chips">
                        <ChipStatus status={pedido.status} testId="status-pedido-recebido" />
                        {pedido.aConciliar ? (
                          <ChipStatus status="pendente" rotulo={ROTULO_A_CONCILIAR} testId="etiqueta-conciliar" />
                        ) : null}
                      </div></td>
                      <td role="cell" data-rotulo="Bruto" className="num"><Dinheiro centavos={pedido.subtotalCentavos} /></td>
                      <td role="cell" data-rotulo="Taxa" className="num"><div>
                        <Dinheiro centavos={pedido.taxaCentavos} />
                        <span className="suave bloco mono">({formatarBps(pedido.taxaBps)})</span>
                      </div></td>
                      <td role="cell" data-rotulo="Líquido" className="num"><Dinheiro centavos={pedido.liquidoCentavos} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {truncado ? (
              <p className="suave">Mostrando os {LIMITE_PEDIDOS_PAINEL} pedidos mais recentes.</p>
            ) : null}
          </>
        )}
      </section>

      <section aria-labelledby="titulo-anuncios" className="secao-painel">
        <div className="titulo-acao">
          <h2 id="titulo-anuncios">Meus anúncios</h2>
          <Link href="/anunciante/anuncios">Ver todos ({anuncios.length})</Link>
        </div>
        {anuncios.length === 0 ? (
          <p className="suave">
            Você ainda não tem anúncios. <Link href="/anunciante/anuncios/novo">Criar o primeiro anúncio</Link>
          </p>
        ) : (
          <ListaMeusAnuncios
            anuncios={anuncios.slice(0, ANUNCIOS_NO_PAINEL)}
            nomeSetor={nomeSetor}
            prefixoTestId="painel-anuncio"
          />
        )}
      </section>
    </>
  );
}

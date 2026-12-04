import type { Metadata } from 'next';
import Link from 'next/link';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { listarAnunciosDoAnunciante } from '@/lib/dominio/anuncios.ts';
import type { Unidade } from '@/lib/db/consultas.ts';
import type { StatusPedido } from '@/lib/dominio/pedidos.ts';
import {
  FILTROS_PEDIDO,
  LIMITE_PEDIDOS_PAINEL,
  lerFiltroPedido,
  listarPedidosRecebidos,
  resumoMensal,
  type FiltroPedido,
} from '@/lib/dominio/relatorios.ts';
import { formatarBps, formatarCentavos, formatarDataHora, rotuloUnidade } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { EtiquetaStatus } from '@/components/EtiquetaStatus';

export const metadata: Metadata = { title: 'Painel do anunciante' };

const rotuloStatus: Record<StatusPedido, string> = {
  aguardando_pagamento: 'Aguardando pagamento',
  pago: 'Pago',
  cancelado: 'Cancelado',
  expirado: 'Expirado',
};

const rotuloFiltro: Record<FiltroPedido, string> = {
  ...rotuloStatus,
  a_conciliar: 'Pagamento a conciliar',
};

const ANUNCIOS_NO_PAINEL = 5;

const NOME_UNIDADE = { item: ['item', 'itens'], hora: ['hora', 'horas'], noite: ['noite', 'noites'] } as const;

function quantidadePorExtenso(unidade: Unidade, quantidade: number): string {
  return NOME_UNIDADE[unidade][quantidade === 1 ? 0 : 1];
}

/** `AAAA-MM-DD` → `DD/MM/AAAA` (data de calendário, sem fuso). */
function dataCurta(data: string): string {
  const [ano, mes, dia] = data.split('-');
  return `${dia}/${mes}/${ano}`;
}

function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split('-').map(Number);
  if (ano === undefined || numero === undefined) throw new Error(`Mês inválido: ${mes}`);
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(Date.UTC(ano, numero - 1, 1)),
  );
}

export default async function PainelAnunciante({ searchParams }: PageProps<'/anunciante'>) {
  const { usuario } = await exigirPapel('anunciante');
  const { status } = await searchParams;
  const filtro = lerFiltroPedido(status);
  const db = await bancoDaRequisicao();
  const resumo = resumoMensal(db, usuario.id);
  const { pedidos, truncado } = listarPedidosRecebidos(db, usuario.id, filtro);
  const anuncios = listarAnunciosDoAnunciante(db, usuario.id);

  return (
    <>
      <div className="titulo-acao">
        <h1>Painel do anunciante</h1>
        <Link href="/anunciante/anuncios/novo" className="botao">
          Novo anúncio
        </Link>
      </div>

      <section aria-labelledby="titulo-resumo">
        <h2 id="titulo-resumo">Vendas pagas em {nomeDoMes(resumo.mes)}</h2>
        <dl className="resumo" data-testid="resumo-mes">
          <div className="resumo__item">
            <dt>Vendas pagas</dt>
            <dd data-testid="resumo-vendas">{resumo.vendasPagas}</dd>
          </div>
          <div className="resumo__item">
            <dt>Valor bruto</dt>
            <dd data-testid="resumo-bruto">{formatarCentavos(resumo.brutoCentavos)}</dd>
          </div>
          <div className="resumo__item">
            <dt>Taxa da plataforma</dt>
            <dd data-testid="resumo-taxa">{formatarCentavos(resumo.taxaCentavos)}</dd>
          </div>
          <div className="resumo__item resumo__item--destaque">
            <dt>Líquido para você</dt>
            <dd data-testid="resumo-liquido">{formatarCentavos(resumo.liquidoCentavos)}</dd>
          </div>
        </dl>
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

      <section aria-labelledby="titulo-pedidos">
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
                  {rotuloFiltro[opcao]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {pedidos.length === 0 ? (
          <p className="suave" data-testid="sem-pedidos">
            {filtro === null
              ? 'Nenhum pedido recebido ainda. Quando um cliente comprar um dos seus anúncios, ele aparece aqui.'
              : `Nenhum pedido com o filtro “${rotuloFiltro[filtro]}”.`}
          </p>
        ) : (
          <>
            <table className="tabela tabela--empilhada" data-testid="tabela-pedidos" role="table">
              <caption className="so-leitor">Pedidos recebidos nos seus anúncios</caption>
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Pedido</th>
                  <th scope="col" role="columnheader">Cliente</th>
                  <th scope="col" role="columnheader">Período</th>
                  <th scope="col" role="columnheader">Status</th>
                  <th scope="col" role="columnheader">Bruto</th>
                  <th scope="col" role="columnheader">Taxa</th>
                  <th scope="col" role="columnheader">Líquido</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {pedidos.map((pedido) => (
                  <tr key={pedido.id} role="row" data-testid={`pedido-recebido-${pedido.id}`}>
                    <th scope="row" role="rowheader" data-rotulo="Pedido">
                      nº {pedido.id}
                      <span className="suave bloco">{pedido.anuncioTitulo}</span>
                    </th>
                    <td role="cell" data-rotulo="Cliente"><div>{pedido.clienteNome}</div></td>
                    <td role="cell" data-rotulo="Período"><div>
                      {pedido.dataInicio && pedido.dataFim ? (
                        <>
                          {dataCurta(pedido.dataInicio)} a {dataCurta(pedido.dataFim)}
                          <span className="suave bloco">
                            {pedido.quantidade} {quantidadePorExtenso('noite', pedido.quantidade)}
                          </span>
                        </>
                      ) : (
                        <>
                          {pedido.quantidade} {quantidadePorExtenso(pedido.unidade, pedido.quantidade)}
                          <span className="suave bloco">{formatarDataHora(pedido.pagoEm ?? pedido.criadoEm)}</span>
                        </>
                      )}
                    </div></td>
                    <td role="cell" data-rotulo="Status"><div>
                      <span className={`etiqueta etiqueta--${pedido.status}`} data-testid="status-pedido-recebido">
                        {rotuloStatus[pedido.status]}
                      </span>
                      {pedido.aConciliar ? (
                        <span className="etiqueta etiqueta--pendente bloco" data-testid="etiqueta-conciliar">
                          Pagamento a conciliar
                        </span>
                      ) : null}
                    </div></td>
                    <td role="cell" data-rotulo="Bruto"><div>{formatarCentavos(pedido.subtotalCentavos)}</div></td>
                    <td role="cell" data-rotulo="Taxa"><div>
                      {formatarCentavos(pedido.taxaCentavos)}
                      <span className="suave bloco">{formatarBps(pedido.taxaBps)}</span>
                    </div></td>
                    <td role="cell" data-rotulo="Líquido"><div>{formatarCentavos(pedido.liquidoCentavos)}</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {truncado ? (
              <p className="suave">Mostrando os {LIMITE_PEDIDOS_PAINEL} pedidos mais recentes.</p>
            ) : null}
          </>
        )}
      </section>

      <section aria-labelledby="titulo-anuncios">
        <div className="titulo-acao">
          <h2 id="titulo-anuncios">Meus anúncios</h2>
          <Link href="/anunciante/anuncios">Ver todos ({anuncios.length})</Link>
        </div>
        {anuncios.length === 0 ? (
          <p className="suave">
            Você ainda não tem anúncios. <Link href="/anunciante/anuncios/novo">Criar o primeiro anúncio</Link>
          </p>
        ) : (
          <ul className="lista-anuncios">
            {anuncios.slice(0, ANUNCIOS_NO_PAINEL).map((anuncio) => (
              <li key={anuncio.id} className="item-anuncio" data-testid={`painel-anuncio-${anuncio.id}`}>
                <div className="item-anuncio__topo">
                  <Link href={`/anuncio/${anuncio.id}`}>{anuncio.titulo}</Link>
                  <EtiquetaStatus status={anuncio.status} />
                </div>
                <p className="suave">
                  {formatarCentavos(anuncio.precoCentavos)} {rotuloUnidade(anuncio.unidade)}
                </p>
                {anuncio.status === 'rejeitado' && anuncio.motivoRejeicao ? (
                  <p className="mensagem mensagem--erro">
                    <strong>Motivo da rejeição:</strong> {anuncio.motivoRejeicao}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

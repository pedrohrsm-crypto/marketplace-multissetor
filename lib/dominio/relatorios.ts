// Relatórios do painel do anunciante (F5). Só leitura: nenhum cálculo de taxa mora aqui — as somas
// vêm dos valores GRAVADOS no pedido (`subtotal`, `taxa` e `liquido`, snapshot de quando ele foi
// criado). Mudar a taxa do setor depois não altera pedidos antigos (regra de `lib/dominio/taxa.ts`).
import type { Banco } from '../db/index.ts';
import { inteiro, texto, textoOuNulo, umDe, type Unidade } from '../db/consultas.ts';
import { STATUS_PEDIDO, type StatusPedido } from './pedidos.ts';

/** Filtro da lista de pedidos: um status, ou pagamentos aprovados em pedido já encerrado. */
export const FILTROS_PEDIDO = [...STATUS_PEDIDO, 'a_conciliar'] as const;
export type FiltroPedido = (typeof FILTROS_PEDIDO)[number];

export function lerFiltroPedido(valor: unknown): FiltroPedido | null {
  return typeof valor === 'string' && (FILTROS_PEDIDO as readonly string[]).includes(valor)
    ? (valor as FiltroPedido)
    : null;
}

export type ResumoMensal = {
  /** Rótulo do mês em horário de Brasília, `AAAA-MM`. */
  mes: string;
  vendasPagas: number;
  brutoCentavos: number;
  taxaCentavos: number;
  liquidoCentavos: number;
  /** Pedidos cancelados/expirados com pagamento aprovado na fonte (a conciliar), de qualquer mês. */
  aConciliar: number;
};

const DESLOCAMENTO_BRASILIA_MS = 3 * 60 * 60 * 1000; // UTC−3, sem horário de verão desde 2019

/** Início (inclusive) e fim (exclusivo) do mês corrente em horário de Brasília, como instantes ISO. */
export function intervaloDoMes(agora: Date): { mes: string; inicio: string; fim: string } {
  const local = new Date(agora.getTime() - DESLOCAMENTO_BRASILIA_MS);
  const ano = local.getUTCFullYear();
  const mes = local.getUTCMonth();
  const inicio = new Date(Date.UTC(ano, mes, 1) + DESLOCAMENTO_BRASILIA_MS);
  const fim = new Date(Date.UTC(ano, mes + 1, 1) + DESLOCAMENTO_BRASILIA_MS);
  return {
    mes: `${ano}-${String(mes + 1).padStart(2, '0')}`,
    inicio: inicio.toISOString(),
    fim: fim.toISOString(),
  };
}

// Pedido encerrado sem pagamento, mas com cobrança aprovada na fonte (aviso chegou depois do prazo
// ou do cancelamento — `pedido_encerrado` em `lib/pagamentos/webhook.ts`). Não entra nos totais.
// Pedido `aguardando_pagamento` cujo prazo (`expira_em`) já passou vale como `expirado` — o mesmo
// critério de `aceitaPagamento` (lib/dominio/pedidos.ts). A gravação do status `expirado` acontece
// quando o cliente abre /pedidos; o painel não espera por isso para mostrar a verdade.
const STATUS_EFETIVO = `CASE WHEN p.status = 'aguardando_pagamento' AND p.expira_em IS NOT NULL
  AND p.expira_em <= :agora THEN 'expirado' ELSE p.status END`;

const A_CONCILIAR = `p.status IN ('cancelado', 'expirado')
  AND EXISTS (SELECT 1 FROM pagamentos g WHERE g.pedido_id = p.id AND g.status = 'aprovado')`;

/** Totais do mês corrente: só pedidos `pago` do anunciante, somando os valores gravados em cada um. */
export function resumoMensal(db: Banco, anuncianteId: number, agora: Date = new Date()): ResumoMensal {
  const { mes, inicio, fim } = intervaloDoMes(agora);
  const soma = db
    .prepare(
      `SELECT count(*) AS vendas,
              coalesce(sum(p.subtotal_centavos), 0) AS bruto,
              coalesce(sum(p.taxa_centavos), 0) AS taxa,
              coalesce(sum(p.liquido_centavos), 0) AS liquido
       FROM pedidos p JOIN anuncios a ON a.id = p.anuncio_id
       WHERE a.anunciante_id = :anunciante AND p.status = 'pago'
         AND p.pago_em >= :inicio AND p.pago_em < :fim`,
    )
    .get({ anunciante: anuncianteId, inicio, fim });
  const conciliar = db
    .prepare(
      `SELECT count(*) AS n FROM pedidos p JOIN anuncios a ON a.id = p.anuncio_id
       WHERE a.anunciante_id = ? AND ${A_CONCILIAR}`,
    )
    .get(anuncianteId);
  if (!soma || !conciliar) throw new Error('Consulta de totais não devolveu linha.');
  return {
    mes,
    vendasPagas: inteiro(soma, 'vendas'),
    brutoCentavos: inteiro(soma, 'bruto'),
    taxaCentavos: inteiro(soma, 'taxa'),
    liquidoCentavos: inteiro(soma, 'liquido'),
    aConciliar: inteiro(conciliar, 'n'),
  };
}

export type PedidoRecebido = {
  id: number;
  anuncioId: number;
  anuncioTitulo: string;
  unidade: Unidade;
  clienteNome: string;
  quantidade: number;
  dataInicio: string | null;
  dataFim: string | null;
  subtotalCentavos: number;
  taxaBps: number;
  taxaCentavos: number;
  liquidoCentavos: number;
  status: StatusPedido;
  criadoEm: string;
  pagoEm: string | null;
  /** Pagamento aprovado na fonte, mas pedido já encerrado: conferir à mão. */
  aConciliar: boolean;
};

/** Limite da lista do painel; `truncado` avisa quando há mais pedidos do que o mostrado. */
export const LIMITE_PEDIDOS_PAINEL = 50;

/**
 * Pedidos dos anúncios do anunciante, mais recentes primeiro. O recorte por `anunciante_id` mora
 * aqui, na consulta: a tela nunca recebe pedido de outro anunciante.
 */
export function listarPedidosRecebidos(
  db: Banco,
  anuncianteId: number,
  filtro: FiltroPedido | null = null,
  limite: number = LIMITE_PEDIDOS_PAINEL,
  agora: Date = new Date(),
): { pedidos: PedidoRecebido[]; truncado: boolean } {
  const condicao =
    filtro === null ? '' : filtro === 'a_conciliar' ? `AND ${A_CONCILIAR}` : `AND ${STATUS_EFETIVO} = :status`;
  const parametros: Record<string, string | number> = {
    anunciante: anuncianteId,
    limite: limite + 1,
    agora: agora.toISOString(),
  };
  if (filtro !== null && filtro !== 'a_conciliar') parametros.status = filtro;
  const linhas = db
    .prepare(
      `SELECT p.id, p.anuncio_id, a.titulo AS anuncio_titulo, a.unidade, u.nome AS cliente_nome,
              p.quantidade, p.data_inicio, p.data_fim, p.subtotal_centavos, p.taxa_bps,
              p.taxa_centavos, p.liquido_centavos, ${STATUS_EFETIVO} AS status, p.criado_em, p.pago_em,
              (${A_CONCILIAR}) AS a_conciliar
       FROM pedidos p
       JOIN anuncios a ON a.id = p.anuncio_id
       JOIN usuarios u ON u.id = p.cliente_id
       WHERE a.anunciante_id = :anunciante ${condicao}
       ORDER BY p.criado_em DESC, p.id DESC
       LIMIT :limite`,
    )
    .all(parametros);
  const pedidos = linhas.slice(0, limite).map((linha) => ({
    id: inteiro(linha, 'id'),
    anuncioId: inteiro(linha, 'anuncio_id'),
    anuncioTitulo: texto(linha, 'anuncio_titulo'),
    unidade: umDe(['item', 'hora', 'noite'] as const, linha, 'unidade'),
    clienteNome: texto(linha, 'cliente_nome'),
    quantidade: inteiro(linha, 'quantidade'),
    dataInicio: textoOuNulo(linha, 'data_inicio'),
    dataFim: textoOuNulo(linha, 'data_fim'),
    subtotalCentavos: inteiro(linha, 'subtotal_centavos'),
    taxaBps: inteiro(linha, 'taxa_bps'),
    taxaCentavos: inteiro(linha, 'taxa_centavos'),
    liquidoCentavos: inteiro(linha, 'liquido_centavos'),
    status: umDe(STATUS_PEDIDO, linha, 'status'),
    criadoEm: texto(linha, 'criado_em'),
    pagoEm: textoOuNulo(linha, 'pago_em'),
    aConciliar: inteiro(linha, 'a_conciliar') === 1,
  }));
  return { pedidos, truncado: linhas.length > limite };
}

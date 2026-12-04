// Pedidos: criação e a ÚNICA máquina de status (CLAUDE.md: uma regra de negócio, um lugar).
// Nenhum outro arquivo escreve `pedidos.status`; todos passam por `transicionarPedido`.
import { emTransacao, exigirMudancas, inserir, type Banco } from '../db/index.ts';
import { SETORES, type SlugSetor, type Unidade } from '../db/consultas.ts';
import { enviarEmail } from '../email/index.ts';
import { formatarCentavos, formatarDataIso } from '../formato.ts';
import { dataValida, noitesEntre, reservar } from './calendario.ts';
import { calcularTaxa } from './taxa.ts';

export const STATUS_PEDIDO = ['aguardando_pagamento', 'pago', 'cancelado', 'expirado'] as const;
export type StatusPedido = (typeof STATUS_PEDIDO)[number];

export const METODOS_PAGAMENTO = ['pix', 'cartao'] as const;
export type MetodoPagamento = (typeof METODOS_PAGAMENTO)[number];

/** Transições permitidas. `pago`, `cancelado` e `expirado` são finais. */
const TRANSICOES: Record<StatusPedido, readonly StatusPedido[]> = {
  aguardando_pagamento: ['pago', 'cancelado', 'expirado'],
  pago: [],
  cancelado: [],
  expirado: [],
};

/**
 * Prazo para pagar um pedido novo. O Pix do sandbox exige vencimento de no mínimo 30 min a partir da
 * emissão; com 60 min, a primeira cobrança sempre cabe (a regra fica em `lib/pagamentos/mercadopago.ts`).
 */
export const PRAZO_PAGAMENTO_MS = 60 * 60 * 1000;
export const QUANTIDADE_MAXIMA = 20;

export type CodigoErroPedido =
  | 'anuncio_indisponivel'
  | 'cliente_invalido'
  | 'quantidade_invalida'
  | 'datas_invalidas'
  | 'metodo_invalido'
  | 'pedido_inexistente'
  | 'nao_e_dono'
  | 'transicao_invalida';

export class ErroPedido extends Error {
  readonly codigo: CodigoErroPedido;
  constructor(codigo: CodigoErroPedido, mensagem: string) {
    super(mensagem);
    this.name = 'ErroPedido';
    this.codigo = codigo;
  }
}

export function podeTransicionar(de: StatusPedido, para: StatusPedido): boolean {
  return TRANSICOES[de].includes(para);
}

/**
 * Regra única do prazo: o pedido ainda aceita NOVA cobrança ou decisão do cliente.
 * O webhook não usa esta regra: um aviso aprovado depois do prazo é de uma cobrança emitida dentro
 * dele (o vencimento enviado ao provedor é o próprio `expira_em`), então vale enquanto o status
 * for `aguardando_pagamento`.
 */
export function aceitaPagamento(pedido: Pick<Pedido, 'status' | 'expiraEm'>, agora: Date = new Date()): boolean {
  return pedido.status === 'aguardando_pagamento' && (pedido.expiraEm === null || pedido.expiraEm > agora.toISOString());
}

export type Pedido = {
  id: number;
  clienteId: number;
  anuncioId: number;
  anuncioTitulo: string;
  setor: SlugSetor;
  unidade: Unidade;
  anuncianteId: number;
  quantidade: number;
  dataInicio: string | null;
  dataFim: string | null;
  subtotalCentavos: number;
  taxaBps: number;
  taxaCentavos: number;
  liquidoCentavos: number;
  status: StatusPedido;
  metodo: MetodoPagamento;
  criadoEm: string;
  expiraEm: string | null;
  pagoEm: string | null;
};

type Linha = Record<string, unknown>;

function inteiro(linha: Linha, campo: string): number {
  const valor = linha[campo];
  const numero = typeof valor === 'bigint' ? Number(valor) : valor;
  if (typeof numero !== 'number' || !Number.isSafeInteger(numero)) {
    throw new Error(`Campo "${campo}" deveria ser inteiro.`);
  }
  return numero;
}

function texto(linha: Linha, campo: string): string {
  const valor = linha[campo];
  if (typeof valor !== 'string') throw new Error(`Campo "${campo}" deveria ser texto.`);
  return valor;
}

function textoOuNulo(linha: Linha, campo: string): string | null {
  return linha[campo] === null ? null : texto(linha, campo);
}

function umDe<T extends string>(valores: readonly T[], linha: Linha, campo: string): T {
  const valor = texto(linha, campo);
  if (!(valores as readonly string[]).includes(valor)) {
    throw new Error(`Campo "${campo}" com valor inesperado: ${valor}`);
  }
  return valor as T;
}

const SELECT_PEDIDO = `
  SELECT p.id, p.cliente_id, p.anuncio_id, a.titulo AS anuncio_titulo, a.setor, a.unidade,
         a.anunciante_id, p.quantidade, p.data_inicio, p.data_fim, p.subtotal_centavos, p.taxa_bps,
         p.taxa_centavos, p.liquido_centavos, p.status, p.metodo, p.criado_em, p.expira_em, p.pago_em
  FROM pedidos p JOIN anuncios a ON a.id = p.anuncio_id`;

function paraPedido(linha: Linha): Pedido {
  return {
    id: inteiro(linha, 'id'),
    clienteId: inteiro(linha, 'cliente_id'),
    anuncioId: inteiro(linha, 'anuncio_id'),
    anuncioTitulo: texto(linha, 'anuncio_titulo'),
    setor: umDe(SETORES, linha, 'setor'),
    unidade: umDe(['item', 'hora', 'noite'] as const, linha, 'unidade'),
    anuncianteId: inteiro(linha, 'anunciante_id'),
    quantidade: inteiro(linha, 'quantidade'),
    dataInicio: textoOuNulo(linha, 'data_inicio'),
    dataFim: textoOuNulo(linha, 'data_fim'),
    subtotalCentavos: inteiro(linha, 'subtotal_centavos'),
    taxaBps: inteiro(linha, 'taxa_bps'),
    taxaCentavos: inteiro(linha, 'taxa_centavos'),
    liquidoCentavos: inteiro(linha, 'liquido_centavos'),
    status: umDe(STATUS_PEDIDO, linha, 'status'),
    metodo: umDe(METODOS_PAGAMENTO, linha, 'metodo'),
    criadoEm: texto(linha, 'criado_em'),
    expiraEm: textoOuNulo(linha, 'expira_em'),
    pagoEm: textoOuNulo(linha, 'pago_em'),
  };
}

export function obterPedido(db: Banco, id: number): Pedido | null {
  const linha = db.prepare(`${SELECT_PEDIDO} WHERE p.id = ?`).get(id);
  return linha ? paraPedido(linha) : null;
}

export function listarPedidosDoCliente(db: Banco, clienteId: number): Pedido[] {
  return db
    .prepare(`${SELECT_PEDIDO} WHERE p.cliente_id = ? ORDER BY p.criado_em DESC, p.id DESC`)
    .all(clienteId)
    .map(paraPedido);
}

export type EntradaPedido = {
  anuncioId: number;
  clienteId: number;
  metodo: MetodoPagamento;
  /** Itens (comida) ou horas (serviços). Em aluguel é calculada pelas datas. */
  quantidade?: number;
  /** Só aluguel: `AAAA-MM-DD`, fim exclusivo. A disponibilidade é de `calendario.ts` (F4). */
  dataInicio?: string;
  dataFim?: string;
};

/**
 * Cria o pedido em `aguardando_pagamento`. Só anúncio aprovado; só perfil cliente.
 * Calcula subtotal, faz o snapshot de `taxa_bps` do setor e grava taxa e líquido.
 * Aluguel também reserva as datas (`ErroCalendario` se indisponíveis; nada é gravado).
 */
export function criarPedido(db: Banco, entrada: EntradaPedido, agora: Date = new Date()): Pedido {
  if (!(METODOS_PAGAMENTO as readonly string[]).includes(entrada.metodo)) {
    throw new ErroPedido('metodo_invalido', 'Forma de pagamento inválida.');
  }
  return emTransacao(db, () => {
    const cliente = db.prepare('SELECT papel FROM usuarios WHERE id = ?').get(entrada.clienteId);
    if (!cliente || cliente.papel !== 'cliente') {
      throw new ErroPedido('cliente_invalido', 'Só um perfil de cliente faz pedidos.');
    }
    const anuncio = db
      .prepare(
        `SELECT a.preco_centavos, a.setor, a.status, s.taxa_bps
         FROM anuncios a JOIN setores s ON s.slug = a.setor WHERE a.id = ?`,
      )
      .get(entrada.anuncioId);
    if (!anuncio || anuncio.status !== 'aprovado') {
      throw new ErroPedido('anuncio_indisponivel', 'Anúncio indisponível para compra.');
    }
    const setor = umDe(SETORES, anuncio, 'setor');

    let quantidade: number;
    let dataInicio: string | null = null;
    let dataFim: string | null = null;
    if (setor === 'aluguel') {
      const { dataInicio: inicio, dataFim: fim } = entrada;
      if (!inicio || !fim || !dataValida(inicio) || !dataValida(fim) || fim <= inicio) {
        throw new ErroPedido('datas_invalidas', 'Aluguel exige data de entrada e de saída válidas.');
      }
      quantidade = noitesEntre(inicio, fim);
      if (entrada.quantidade !== undefined && entrada.quantidade !== quantidade) {
        throw new ErroPedido('quantidade_invalida', 'No aluguel a quantidade é o número de noites.');
      }
      dataInicio = inicio;
      dataFim = fim;
    } else {
      if (entrada.dataInicio !== undefined || entrada.dataFim !== undefined) {
        throw new ErroPedido('datas_invalidas', 'Datas só valem para aluguel por temporada.');
      }
      quantidade = entrada.quantidade ?? 1;
      if (!Number.isSafeInteger(quantidade) || quantidade < 1 || quantidade > QUANTIDADE_MAXIMA) {
        throw new ErroPedido('quantidade_invalida', `Quantidade entre 1 e ${QUANTIDADE_MAXIMA}.`);
      }
    }

    const subtotalCentavos = inteiro(anuncio, 'preco_centavos') * quantidade;
    if (!Number.isSafeInteger(subtotalCentavos)) {
      throw new ErroPedido('quantidade_invalida', 'Valor do pedido fora do limite.');
    }
    const taxaBps = inteiro(anuncio, 'taxa_bps');
    const { taxaCentavos, liquidoCentavos } = calcularTaxa(subtotalCentavos, taxaBps);
    const agoraIso = agora.toISOString();

    const id = inserir(
      db,
      `INSERT INTO pedidos (cliente_id, anuncio_id, quantidade, data_inicio, data_fim,
                            subtotal_centavos, taxa_bps, taxa_centavos, liquido_centavos,
                            status, metodo, criado_em, atualizado_em, expira_em)
       VALUES (:cliente_id, :anuncio_id, :quantidade, :data_inicio, :data_fim,
               :subtotal, :taxa_bps, :taxa, :liquido,
               'aguardando_pagamento', :metodo, :agora, :agora, :expira_em)`,
      {
        cliente_id: entrada.clienteId,
        anuncio_id: entrada.anuncioId,
        quantidade,
        data_inicio: dataInicio,
        data_fim: dataFim,
        subtotal: subtotalCentavos,
        taxa_bps: taxaBps,
        taxa: taxaCentavos,
        liquido: liquidoCentavos,
        metodo: entrada.metodo,
        agora: agoraIso,
        expira_em: new Date(agora.getTime() + PRAZO_PAGAMENTO_MS).toISOString(),
      },
      'criar pedido',
    );
    // Aluguel: a disponibilidade e a gravação da reserva são do calendário (F4), na MESMA transação:
    // se as datas estiverem ocupadas, `reservar` lança `ErroCalendario` e o pedido não existe.
    if (dataInicio !== null && dataFim !== null) {
      reservar(db, { anuncioId: entrada.anuncioId, inicio: dataInicio, fim: dataFim, pedidoId: id }, agora);
    }
    const pedido = obterPedido(db, id);
    if (!pedido) throw new Error(`Pedido ${id} sumiu logo após ser criado.`);
    return pedido;
  });
}

/**
 * A única escrita de `pedidos.status`. Confere a transição, grava com guarda de concorrência
 * (`WHERE status = <de>`) e confere `changes`. Transição inválida lança `ErroPedido`.
 */
export function transicionarPedido(
  db: Banco,
  pedidoId: number,
  para: StatusPedido,
  agora: Date = new Date(),
): Pedido {
  return emTransacao(db, () => {
    const atual = obterPedido(db, pedidoId);
    if (!atual) throw new ErroPedido('pedido_inexistente', `Pedido ${pedidoId} não existe.`);
    if (!podeTransicionar(atual.status, para)) {
      throw new ErroPedido(
        'transicao_invalida',
        `Pedido ${pedidoId}: transição ${atual.status} → ${para} não é permitida.`,
      );
    }
    const agoraIso = agora.toISOString();
    const resultado = db
      .prepare(
        `UPDATE pedidos SET status = :para, atualizado_em = :agora,
                pago_em = CASE WHEN :para = 'pago' THEN :agora ELSE pago_em END
         WHERE id = :id AND status = :de`,
      )
      .run({ para, agora: agoraIso, id: pedidoId, de: atual.status });
    exigirMudancas(resultado, 1, `pedido ${pedidoId} ${atual.status} → ${para}`);
    return { ...atual, status: para, pagoEm: para === 'pago' ? agoraIso : atual.pagoEm };
  });
}

/** Marca o pedido como pago e grava os e-mails de cliente e anunciante, tudo na mesma transação. */
export function marcarPedidoPago(db: Banco, pedidoId: number, agora: Date = new Date()): Pedido {
  return emTransacao(db, () => {
    const pedido = transicionarPedido(db, pedidoId, 'pago', agora);
    const pessoas = db
      .prepare('SELECT id, nome, email FROM usuarios WHERE id IN (?, ?)')
      .all(pedido.clienteId, pedido.anuncianteId);
    const cliente = pessoas.find((p) => Number(p.id) === pedido.clienteId);
    const anunciante = pessoas.find((p) => Number(p.id) === pedido.anuncianteId);
    if (!cliente || !anunciante) throw new Error(`Pedido ${pedidoId} sem cliente ou anunciante.`);
    const total = formatarCentavos(pedido.subtotalCentavos);
    if (pedido.setor === 'aluguel' && pedido.dataInicio !== null && pedido.dataFim !== null) {
      // Aluguel (F4): o cliente recebe a confirmação com as datas no lugar do "pedido confirmado".
      enviarEmail(
        {
          para: texto(cliente, 'email'),
          template: 'reserva_confirmada',
          dados: {
            nome: texto(cliente, 'nome'),
            titulo: pedido.anuncioTitulo,
            pedidoId,
            total,
            entrada: formatarDataIso(pedido.dataInicio),
            saida: formatarDataIso(pedido.dataFim),
            noites: pedido.quantidade,
          },
        },
        db,
      );
    } else {
      enviarEmail(
        {
          para: texto(cliente, 'email'),
          template: 'pedido_confirmado',
          dados: { nome: texto(cliente, 'nome'), titulo: pedido.anuncioTitulo, pedidoId, total },
        },
        db,
      );
    }
    enviarEmail(
      {
        para: texto(anunciante, 'email'),
        template: 'nova_venda',
        dados: {
          nome: texto(anunciante, 'nome'),
          titulo: pedido.anuncioTitulo,
          pedidoId,
          total,
          liquido: formatarCentavos(pedido.liquidoCentavos),
        },
      },
      db,
    );
    return pedido;
  });
}

/** Cancelamento pelo próprio cliente, só enquanto aguarda pagamento. */
export function cancelarPedido(db: Banco, pedidoId: number, clienteId: number, agora: Date = new Date()): Pedido {
  return emTransacao(db, () => {
    const pedido = obterPedido(db, pedidoId);
    if (!pedido) throw new ErroPedido('pedido_inexistente', `Pedido ${pedidoId} não existe.`);
    if (pedido.clienteId !== clienteId) throw new ErroPedido('nao_e_dono', 'Pedido de outro cliente.');
    return transicionarPedido(db, pedidoId, 'cancelado', agora);
  });
}

/** Expira os pedidos do cliente cujo prazo de pagamento passou. Devolve quantos expiraram. */
export function expirarPedidosVencidos(db: Banco, clienteId: number, agora: Date = new Date()): number {
  return emTransacao(db, () => {
    const vencidos = listarPedidosDoCliente(db, clienteId).filter(
      (pedido) => pedido.status === 'aguardando_pagamento' && !aceitaPagamento(pedido, agora),
    );
    for (const pedido of vencidos) transicionarPedido(db, pedido.id, 'expirado', agora);
    return vencidos.length;
  });
}

/**
 * Expira os pedidos de ALUGUEL (de qualquer cliente) cujo prazo passou. Faxina do estado: as datas
 * já estão livres pela regra de leitura do calendário (`ocupacoesNoPeriodo` olha `expira_em`);
 * o calendário chama isto ao consultar a disponibilidade para o status do pedido acompanhar.
 */
export function expirarAlugueisVencidos(db: Banco, agora: Date = new Date()): number {
  return emTransacao(db, () => {
    const vencidos = db
      .prepare(
        `SELECT p.id FROM pedidos p JOIN anuncios a ON a.id = p.anuncio_id
         WHERE a.setor = 'aluguel' AND p.status = 'aguardando_pagamento'
           AND p.expira_em IS NOT NULL AND p.expira_em <= ?`,
      )
      .all(agora.toISOString());
    for (const linha of vencidos) transicionarPedido(db, inteiro(linha, 'id'), 'expirado', agora);
    return vencidos.length;
  });
}

/** Pedido pode receber nova cobrança: é do cliente, aguarda pagamento e está no prazo. */
export function exigirPedidoPagavel(db: Banco, pedidoId: number, clienteId: number, agora: Date = new Date()): Pedido {
  const pedido = obterPedido(db, pedidoId);
  if (!pedido) throw new ErroPedido('pedido_inexistente', `Pedido ${pedidoId} não existe.`);
  if (pedido.clienteId !== clienteId) throw new ErroPedido('nao_e_dono', 'Pedido de outro cliente.');
  if (!aceitaPagamento(pedido, agora)) {
    throw new ErroPedido('transicao_invalida', 'Este pedido não aceita mais pagamento.');
  }
  return pedido;
}

export type OfertaCheckout = {
  id: number;
  titulo: string;
  descricao: string;
  setor: SlugSetor;
  setorNome: string;
  unidade: Unidade;
  precoCentavos: number;
};

/** Anúncio que pode ser comprado (só aprovado). Leitura mínima do checkout; o catálogo é da F2. */
export function obterOfertaParaCheckout(db: Banco, anuncioId: number): OfertaCheckout | null {
  const linha = db
    .prepare(
      `SELECT a.id, a.titulo, a.descricao, a.setor, s.nome AS setor_nome, a.unidade, a.preco_centavos
       FROM anuncios a JOIN setores s ON s.slug = a.setor
       WHERE a.id = ? AND a.status = 'aprovado'`,
    )
    .get(anuncioId);
  if (!linha) return null;
  return {
    id: inteiro(linha, 'id'),
    titulo: texto(linha, 'titulo'),
    descricao: texto(linha, 'descricao'),
    setor: umDe(SETORES, linha, 'setor'),
    setorNome: texto(linha, 'setor_nome'),
    unidade: umDe(['item', 'hora', 'noite'] as const, linha, 'unidade'),
    precoCentavos: inteiro(linha, 'preco_centavos'),
  };
}

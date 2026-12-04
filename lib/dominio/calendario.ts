// Calendário do aluguel por temporada: a ÚNICA regra de disponibilidade de datas (CLAUDE.md).
// Datas são `AAAA-MM-DD`; o intervalo é [entrada, saída): a noite da saída NÃO é ocupada, então a
// saída de uma reserva pode ser a entrada de outra (mesmo dia de check-out/check-in).
//
// O que ocupa uma noite (`estadoDoBloqueio`): bloqueio manual do anunciante, reserva de pedido `pago`
// ou reserva de pedido que ainda `aceitaPagamento` (a regra do prazo é de pedidos.ts). Pedido
// cancelado ou expirado (ou com prazo vencido) libera as datas SEM apagar a linha: a regra é a
// leitura, então não há como a data ficar presa por um status que ninguém atualizou.
import { emTransacao, exigirMudancas, inserir, type Banco } from '../db/index.ts';
import { inteiro, texto, umDe, type Linha } from '../db/consultas.ts';
import { aceitaPagamento, STATUS_PEDIDO } from './pedidos.ts';

export const NOITES_MINIMAS = 1;
export const NOITES_MAXIMAS = 30;
/** Bloqueio manual do anunciante pode cobrir uma temporada inteira (até um ano). */
export const NOITES_MAXIMAS_BLOQUEIO = 366;
/** Horizonte de reserva: a entrada pode ser até este número de dias depois de hoje. */
export const DIAS_DE_ANTECEDENCIA_MAXIMOS = 365;

export const ESTADOS_NOITE = ['livre', 'passado', 'bloqueado', 'reservado', 'pendente'] as const;
/** `reservado` = pago; `pendente` = reserva aguardando pagamento dentro do prazo. */
export type EstadoNoite = (typeof ESTADOS_NOITE)[number];

export type CodigoErroCalendario =
  | 'datas_invalidas'
  | 'minimo_uma_noite'
  | 'maximo_de_noites'
  | 'periodo_muito_longo'
  | 'no_passado'
  | 'muito_distante'
  | 'anuncio_invalido'
  | 'indisponivel'
  | 'nao_e_dono'
  | 'reserva_paga'
  | 'reserva_pendente'
  | 'nao_bloqueado';

export class ErroCalendario extends Error {
  readonly codigo: CodigoErroCalendario;
  constructor(codigo: CodigoErroCalendario, mensagem: string) {
    super(mensagem);
    this.name = 'ErroCalendario';
    this.codigo = codigo;
  }
}

// ---------------------------------------------------------------------------------------------
// Datas (puras)

const DATA_ISO = /^\d{4}-\d{2}-\d{2}$/;
const MES_ISO = /^\d{4}-(0[1-9]|1[0-2])$/;
const DIA_MS = 86_400_000;

/** `AAAA-MM-DD` de um calendário real (recusa 2026-02-30 e formatos soltos). */
export function dataValida(valor: string): boolean {
  if (!DATA_ISO.test(valor)) return false;
  const data = new Date(`${valor}T00:00:00Z`);
  return !Number.isNaN(data.getTime()) && data.toISOString().slice(0, 10) === valor;
}

export function mesValido(valor: string): boolean {
  return MES_ISO.test(valor);
}

export function noitesEntre(inicio: string, fim: string): number {
  return Math.round((Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / DIA_MS);
}

export function somarDias(data: string, dias: number): string {
  return new Date(Date.parse(`${data}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

/** Data de hoje no horário de Brasília (o calendário do produto é local, não UTC). */
export function hojeEmBrasilia(agora: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(agora);
}

export function primeiroDiaDoMes(mes: string): string {
  return `${mes}-01`;
}

/** Primeiro dia do mês seguinte (fim exclusivo do mês). */
export function fimDoMes(mes: string): string {
  const [ano, numero] = mes.split('-').map(Number) as [number, number];
  return numero === 12 ? `${ano + 1}-01-01` : `${ano}-${String(numero + 1).padStart(2, '0')}-01`;
}

export function somarMeses(mes: string, delta: number): string {
  const [ano, numero] = mes.split('-').map(Number) as [number, number];
  const total = ano * 12 + (numero - 1) + delta;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`;
}

/** Último dia em que uma estadia pode começar (horizonte de reserva). */
export function ultimaEntradaPermitida(hoje: string): string {
  return somarDias(hoje, DIAS_DE_ANTECEDENCIA_MAXIMOS);
}

/**
 * Período de estadia: datas reais, mínimo 1 noite, no máximo 30 (366 no bloqueio manual do
 * anunciante), sem passado (entrada a partir de hoje) e dentro do horizonte. Lança `ErroCalendario`.
 */
export function validarPeriodo(
  inicio: string,
  fim: string,
  agora: Date = new Date(),
  para: 'reserva' | 'bloqueio' = 'reserva',
): number {
  if (!dataValida(inicio) || !dataValida(fim)) {
    throw new ErroCalendario('datas_invalidas', 'Informe datas de entrada e de saída válidas.');
  }
  if (fim <= inicio) {
    throw new ErroCalendario('minimo_uma_noite', 'A saída precisa ser depois da entrada (mínimo de 1 noite).');
  }
  const hoje = hojeEmBrasilia(agora);
  if (inicio < hoje) {
    throw new ErroCalendario('no_passado', 'A entrada não pode ser em uma data que já passou.');
  }
  if (inicio > ultimaEntradaPermitida(hoje)) {
    throw new ErroCalendario('muito_distante', 'Só é possível reservar com até 1 ano de antecedência.');
  }
  const noites = noitesEntre(inicio, fim);
  if (para === 'reserva' && noites > NOITES_MAXIMAS) {
    throw new ErroCalendario('maximo_de_noites', `Cada reserva tem no máximo ${NOITES_MAXIMAS} noites.`);
  }
  if (para === 'bloqueio' && noites > NOITES_MAXIMAS_BLOQUEIO) {
    throw new ErroCalendario('periodo_muito_longo', 'Escolha um período de até 1 ano.');
  }
  return noites;
}

// ---------------------------------------------------------------------------------------------
// Leitura: o que ocupa quais noites

export type Ocupacao = {
  bloqueioId: number;
  inicio: string;
  fim: string;
  estado: Exclude<EstadoNoite, 'livre' | 'passado'>;
  pedidoId: number | null;
};

/**
 * Bloqueios que ocupam alguma noite de [inicio, fim) (regra de sobreposição: existente.início < fim
 * e existente.fim > início — encostar na borda não conta). Fonte única de "o que está ocupado".
 */
export function ocupacoesNoPeriodo(db: Banco, anuncioId: number, inicio: string, fim: string, agora: Date): Ocupacao[] {
  const linhas = db
    .prepare(
      `SELECT b.id, b.data_inicio, b.data_fim, b.motivo, b.pedido_id, p.status AS pedido_status, p.expira_em AS pedido_expira_em
       FROM bloqueios_calendario b LEFT JOIN pedidos p ON p.id = b.pedido_id
       WHERE b.anuncio_id = :anuncio AND b.data_inicio < :fim AND b.data_fim > :inicio
       ORDER BY b.data_inicio, b.id`,
    )
    .all({ anuncio: anuncioId, inicio, fim });
  // O prazo NÃO é reescrito aqui: quem diz se um pedido ainda segura as datas é `aceitaPagamento`.
  const ocupacoes: Ocupacao[] = [];
  for (const linha of linhas) {
    const ocupacao = paraOcupacao(linha, agora);
    if (ocupacao) ocupacoes.push(ocupacao);
  }
  return ocupacoes;
}

/** `null` quando o bloqueio não ocupa mais nada (reserva de pedido cancelado, expirado ou com prazo vencido). */
function paraOcupacao(linha: Linha, agora: Date): Ocupacao | null {
  const motivo = texto(linha, 'motivo');
  if (motivo !== 'manual' && motivo !== 'reserva') throw new Error(`Bloqueio com motivo inesperado: ${motivo}`);
  let estado: Ocupacao['estado'];
  if (motivo === 'manual') {
    estado = 'bloqueado';
  } else {
    const status = umDe(STATUS_PEDIDO, linha, 'pedido_status');
    const expiraEm = linha.pedido_expira_em === null ? null : texto(linha, 'pedido_expira_em');
    if (status === 'pago') estado = 'reservado';
    else if (aceitaPagamento({ status, expiraEm }, agora)) estado = 'pendente';
    else return null;
  }
  return {
    bloqueioId: inteiro(linha, 'id'),
    inicio: texto(linha, 'data_inicio'),
    fim: texto(linha, 'data_fim'),
    estado,
    pedidoId: linha.pedido_id === null ? null : inteiro(linha, 'pedido_id'),
  };
}

/** Prioridade quando dois bloqueios cobrem a mesma noite: pago > pendente > manual. */
const PESO: Record<EstadoNoite, number> = { livre: 0, passado: 0, bloqueado: 1, pendente: 2, reservado: 3 };

export type DiaDisponibilidade = { data: string; estado: EstadoNoite };

/** Estado de cada noite de [inicio, fim). Noite anterior a hoje é `passado`. */
export function estadoDasNoites(
  db: Banco,
  anuncioId: number,
  inicio: string,
  fim: string,
  agora: Date = new Date(),
): DiaDisponibilidade[] {
  const hoje = hojeEmBrasilia(agora);
  const ocupacoes = ocupacoesNoPeriodo(db, anuncioId, inicio, fim, agora);
  const dias: DiaDisponibilidade[] = [];
  for (let data = inicio; data < fim; data = somarDias(data, 1)) {
    let estado: EstadoNoite = data < hoje ? 'passado' : 'livre';
    for (const ocupacao of ocupacoes) {
      if (ocupacao.inicio <= data && data < ocupacao.fim && PESO[ocupacao.estado] > PESO[estado]) {
        estado = ocupacao.estado;
      }
    }
    dias.push({ data, estado });
  }
  return dias;
}

/** Disponibilidade de um mês (`AAAA-MM`): uma entrada por dia (a noite que começa nele). */
export function disponibilidade(db: Banco, anuncioId: number, mes: string, agora: Date = new Date()): DiaDisponibilidade[] {
  if (!mesValido(mes)) throw new ErroCalendario('datas_invalidas', `Mês inválido: ${mes}.`);
  return estadoDasNoites(db, anuncioId, primeiroDiaDoMes(mes), fimDoMes(mes), agora);
}

/** Toda noite de [inicio, fim) está `livre` neste mapa de estados? (a tela usa; a escrita revalida no banco) */
export function periodoLivre(estados: ReadonlyMap<string, EstadoNoite>, inicio: string, fim: string): boolean {
  for (let data = inicio; data < fim; data = somarDias(data, 1)) {
    if (estados.get(data) !== 'livre') return false;
  }
  return true;
}

/**
 * O pedido ainda tem as datas só para si? Falso se OUTRA reserva paga/no prazo ou um bloqueio manual
 * ocupa alguma noite. O webhook usa antes de pagar um aluguel: aviso de pagamento tardio, depois que
 * o prazo liberou as datas e outra pessoa as reservou, não pode gerar duas reservas pagas.
 */
export function datasSoDoPedido(
  db: Banco,
  pedido: { id: number; anuncioId: number; dataInicio: string; dataFim: string },
  agora: Date = new Date(),
): boolean {
  return ocupacoesNoPeriodo(db, pedido.anuncioId, pedido.dataInicio, pedido.dataFim, agora).every(
    (ocupacao) => ocupacao.pedidoId === pedido.id,
  );
}

// ---------------------------------------------------------------------------------------------
// Escrita

type AnuncioDeAluguel = { anuncianteId: number; setor: string; status: string };

function lerAnuncio(db: Banco, anuncioId: number): AnuncioDeAluguel | null {
  const linha = db.prepare('SELECT anunciante_id, setor, status FROM anuncios WHERE id = ?').get(anuncioId);
  if (!linha) return null;
  return { anuncianteId: inteiro(linha, 'anunciante_id'), setor: texto(linha, 'setor'), status: texto(linha, 'status') };
}

export type EntradaReserva = { anuncioId: number; inicio: string; fim: string; pedidoId: number };

/**
 * Grava a reserva do pedido (motivo `reserva`) se TODAS as noites estiverem livres. Roda em
 * `BEGIN IMMEDIATE` (ou savepoint, se já houver transação): duas reservas concorrentes das
 * mesmas datas se serializam e a segunda enxerga a primeira. Devolve o id do bloqueio.
 */
export function reservar(db: Banco, entrada: EntradaReserva, agora: Date = new Date()): number {
  return emTransacao(db, () => {
    validarPeriodo(entrada.inicio, entrada.fim, agora);
    const anuncio = lerAnuncio(db, entrada.anuncioId);
    if (!anuncio || anuncio.setor !== 'aluguel' || anuncio.status !== 'aprovado') {
      throw new ErroCalendario('anuncio_invalido', 'Este anúncio não aceita reservas.');
    }
    if (ocupacoesNoPeriodo(db, entrada.anuncioId, entrada.inicio, entrada.fim, agora).length > 0) {
      throw new ErroCalendario('indisponivel', 'Alguma das datas escolhidas já foi reservada ou está bloqueada. Escolha outro período.');
    }
    return inserir(
      db,
      `INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo, pedido_id)
       VALUES (:anuncio, :inicio, :fim, 'reserva', :pedido)`,
      { anuncio: entrada.anuncioId, inicio: entrada.inicio, fim: entrada.fim, pedido: entrada.pedidoId },
      `reserva do pedido ${entrada.pedidoId}`,
    );
  });
}

export type EntradaBloqueio = { anuncioId: number; anuncianteId: number; inicio: string; fim: string };

function exigirDono(db: Banco, entrada: EntradaBloqueio): void {
  const anuncio = lerAnuncio(db, entrada.anuncioId);
  if (!anuncio || anuncio.setor !== 'aluguel') {
    throw new ErroCalendario('anuncio_invalido', 'Anúncio de aluguel não encontrado.');
  }
  if (anuncio.anuncianteId !== entrada.anuncianteId) {
    throw new ErroCalendario('nao_e_dono', 'Só o anunciante do imóvel mexe no calendário dele.');
  }
}

/** Bloqueio manual de [inicio, fim) pelo dono. Recusa se alguma noite já estiver ocupada. */
export function bloquearPeriodo(db: Banco, entrada: EntradaBloqueio, agora: Date = new Date()): number {
  return emTransacao(db, () => {
    exigirDono(db, entrada);
    validarPeriodo(entrada.inicio, entrada.fim, agora, 'bloqueio');
    if (ocupacoesNoPeriodo(db, entrada.anuncioId, entrada.inicio, entrada.fim, agora).length > 0) {
      throw new ErroCalendario('indisponivel', 'Alguma das datas já está reservada ou bloqueada.');
    }
    return inserir(
      db,
      `INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo)
       VALUES (:anuncio, :inicio, :fim, 'manual')`,
      { anuncio: entrada.anuncioId, inicio: entrada.inicio, fim: entrada.fim },
      `bloqueio manual do anúncio ${entrada.anuncioId}`,
    );
  });
}

/**
 * Libera [inicio, fim) de bloqueios manuais do dono; um bloqueio maior que o pedido é cortado
 * (sobram as pontas). Toda noite do período precisa estar bloqueada manualmente: noite com reserva
 * paga (ou aguardando pagamento) recusa o desbloqueio; noite livre também (nada a desbloquear).
 */
export function desbloquearPeriodo(db: Banco, entrada: EntradaBloqueio, agora: Date = new Date()): void {
  emTransacao(db, () => {
    exigirDono(db, entrada);
    if (!dataValida(entrada.inicio) || !dataValida(entrada.fim) || entrada.fim <= entrada.inicio) {
      throw new ErroCalendario('datas_invalidas', 'Informe datas de início e de fim válidas (mínimo de 1 noite).');
    }
    if (noitesEntre(entrada.inicio, entrada.fim) > NOITES_MAXIMAS_BLOQUEIO) {
      throw new ErroCalendario('periodo_muito_longo', 'Escolha um período de até 1 ano.');
    }
    const ocupacoes = ocupacoesNoPeriodo(db, entrada.anuncioId, entrada.inicio, entrada.fim, agora);
    const reservada = ocupacoes.find((o) => o.estado === 'reservado');
    if (reservada) {
      throw new ErroCalendario('reserva_paga', 'Há uma reserva paga nesse período: ela não pode ser desbloqueada.');
    }
    if (ocupacoes.some((o) => o.estado === 'pendente')) {
      throw new ErroCalendario('reserva_pendente', 'Há uma reserva aguardando pagamento nesse período.');
    }
    const manuais = ocupacoes.filter((o) => o.estado === 'bloqueado');
    for (let data = entrada.inicio; data < entrada.fim; data = somarDias(data, 1)) {
      if (!manuais.some((m) => m.inicio <= data && data < m.fim)) {
        throw new ErroCalendario('nao_bloqueado', 'Todas as datas escolhidas precisam estar bloqueadas por você.');
      }
    }
    for (const manual of manuais) {
      exigirMudancas(
        db.prepare('DELETE FROM bloqueios_calendario WHERE id = ? AND motivo = ?').run(manual.bloqueioId, 'manual'),
        1,
        `remover bloqueio ${manual.bloqueioId}`,
      );
      const pontas: [string, string][] = [];
      if (manual.inicio < entrada.inicio) pontas.push([manual.inicio, entrada.inicio]);
      if (manual.fim > entrada.fim) pontas.push([entrada.fim, manual.fim]);
      for (const [inicio, fim] of pontas) {
        inserir(
          db,
          `INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo)
           VALUES (:anuncio, :inicio, :fim, 'manual')`,
          { anuncio: entrada.anuncioId, inicio, fim },
          `ponta do bloqueio ${manual.bloqueioId}`,
        );
      }
    }
  });
}

/** Mensagens para a tela (pt-BR) por código do domínio. */
export const MENSAGENS_CALENDARIO: Record<CodigoErroCalendario, string> = {
  datas_invalidas: 'Informe datas válidas.',
  minimo_uma_noite: 'A saída precisa ser depois da entrada (mínimo de 1 noite).',
  maximo_de_noites: `Cada reserva tem no máximo ${NOITES_MAXIMAS} noites.`,
  periodo_muito_longo: 'Escolha um período de até 1 ano.',
  no_passado: 'A entrada não pode ser em uma data que já passou.',
  muito_distante: 'Só é possível reservar com até 1 ano de antecedência.',
  anuncio_invalido: 'Este anúncio não aceita reservas.',
  indisponivel: 'Alguma das datas escolhidas já foi reservada ou está bloqueada. Escolha outro período.',
  nao_e_dono: 'Só o anunciante do imóvel mexe no calendário dele.',
  reserva_paga: 'Há uma reserva paga nesse período: ela não pode ser desbloqueada.',
  reserva_pendente: 'Há uma reserva aguardando pagamento nesse período.',
  nao_bloqueado: 'Todas as datas escolhidas precisam estar bloqueadas por você.',
};

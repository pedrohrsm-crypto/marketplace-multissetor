// Domínio dos anúncios: criação (sempre pendente), moderação (pendente → aprovado | rejeitado),
// visibilidade e leituras. As frentes de calendário (F4) e painel (F5) leem anúncios por aqui.
// A transição de status mora SÓ em `transicionarAnuncio`; o banco reforça com CHECKs (001).
import { emTransacao, exigirMudancas, inserir, type Banco } from '../db/index.ts';
import { SETORES, type Papel, type SlugSetor, type Unidade, type Usuario } from '../db/consultas.ts';
import { enviarEmail } from '../email/index.ts';

export const STATUS_ANUNCIO = ['pendente', 'aprovado', 'rejeitado'] as const;
export type StatusAnuncio = (typeof STATUS_ANUNCIO)[number];

/** Cada setor cobra numa unidade só (o banco reforça aluguel ⇔ noite). */
export const UNIDADE_POR_SETOR: Record<SlugSetor, Unidade> = {
  comida: 'item',
  servicos: 'hora',
  aluguel: 'noite',
};

/** Limites do formulário de anúncio. */
export const LIMITES_ANUNCIO = {
  tituloMin: 3,
  tituloMax: 80,
  descricaoMin: 10,
  descricaoMax: 600,
  motivoMin: 5,
  motivoMax: 300,
  precoMaxCentavos: 10_000_000, // R$ 100.000,00
} as const;

export type Anuncio = {
  id: number;
  anuncianteId: number;
  anuncianteNome: string;
  setor: SlugSetor;
  titulo: string;
  descricao: string;
  precoCentavos: number;
  unidade: Unidade;
  imagem: string | null;
  status: StatusAnuncio;
  motivoRejeicao: string | null;
  moderadoEm: string | null;
  criadoEm: string;
};

// ---------------------------------------------------------------------------------------------
// Transição de status (regra única)

export type DecisaoModeracao = { decisao: 'aprovar' } | { decisao: 'rejeitar'; motivo: string };

export type NovoStatus =
  | { status: 'aprovado'; motivoRejeicao: null }
  | { status: 'rejeitado'; motivoRejeicao: string };

/**
 * Única transição de status do anúncio: só `pendente` pode ser moderado, para `aprovado` ou
 * `rejeitado`; rejeitar exige motivo (aparado, entre os limites). Qualquer outra lança.
 */
export function transicionarAnuncio(atual: StatusAnuncio, decisao: DecisaoModeracao): NovoStatus {
  if (atual !== 'pendente') {
    throw new Error(`Anúncio ${atual} não pode ser moderado: só anúncio pendente.`);
  }
  if (decisao.decisao === 'aprovar') {
    return { status: 'aprovado', motivoRejeicao: null };
  }
  const motivo = validarMotivo(decisao.motivo);
  if (!motivo.ok) throw new Error(motivo.erro);
  return { status: 'rejeitado', motivoRejeicao: motivo.motivo };
}

export function validarMotivo(entrada: unknown): { ok: true; motivo: string } | { ok: false; erro: string } {
  const motivo = typeof entrada === 'string' ? entrada.trim() : '';
  if (motivo.length < LIMITES_ANUNCIO.motivoMin) {
    return { ok: false, erro: `Informe o motivo da rejeição (mínimo de ${LIMITES_ANUNCIO.motivoMin} caracteres).` };
  }
  if (motivo.length > LIMITES_ANUNCIO.motivoMax) {
    return { ok: false, erro: `O motivo pode ter no máximo ${LIMITES_ANUNCIO.motivoMax} caracteres.` };
  }
  return { ok: true, motivo };
}

// ---------------------------------------------------------------------------------------------
// Visibilidade

/** Aprovado: qualquer pessoa. Pendente ou rejeitado: só o dono e o administrador. */
export function podeVerAnuncio(
  anuncio: Pick<Anuncio, 'status' | 'anuncianteId'>,
  usuario: Pick<Usuario, 'id' | 'papel'> | null,
): boolean {
  if (anuncio.status === 'aprovado') return true;
  if (!usuario) return false;
  return usuario.papel === 'admin' || usuario.id === anuncio.anuncianteId;
}

// ---------------------------------------------------------------------------------------------
// Validação do formulário de criação

export type CampoAnuncio = 'setor' | 'titulo' | 'descricao' | 'preco';
export type ErrosAnuncio = Partial<Record<CampoAnuncio, string>>;
export type DadosNovoAnuncio = {
  setor: SlugSetor;
  titulo: string;
  descricao: string;
  precoCentavos: number;
};

/**
 * "28,90", "28.90", "1.234,56", "R$ 45" → centavos inteiros, sem passar por ponto flutuante.
 * Devolve `null` se o texto não for um valor em reais com até 2 casas.
 */
export function lerPrecoEmCentavos(entrada: unknown): number | null {
  if (typeof entrada !== 'string') return null;
  let texto = entrada.trim().replace(/^R\$\s*/i, '');
  // Separador decimal: a última vírgula; sem vírgula, um ponto seguido de 1–2 dígitos no fim.
  if (texto.includes(',')) {
    const partes = texto.split(',');
    if (partes.length !== 2) return null;
    texto = `${(partes[0] ?? '').replaceAll('.', '')},${partes[1] ?? ''}`;
  } else if (/\.\d{1,2}$/.test(texto)) {
    texto = texto.replace(/\.(\d{1,2})$/, ',$1');
  } else {
    texto = texto.replaceAll('.', '');
  }
  const partes = /^(\d{1,9})(?:,(\d{1,2}))?$/.exec(texto);
  if (!partes) return null;
  const reais = Number(partes[1]);
  const centavos = Number((partes[2] ?? '').padEnd(2, '0'));
  return reais * 100 + centavos;
}

/**
 * Valida o formulário. `setorFixo` é o setor do anunciante quando ele já tem anúncios
 * (o anunciante publica no próprio setor); sem ele, vale o setor escolhido.
 */
export function validarNovoAnuncio(
  formulario: { setor: unknown; titulo: unknown; descricao: unknown; preco: unknown },
  setorFixo: SlugSetor | null,
): { ok: true; dados: DadosNovoAnuncio } | { ok: false; erros: ErrosAnuncio } {
  const erros: ErrosAnuncio = {};
  const { tituloMin, tituloMax, descricaoMin, descricaoMax, precoMaxCentavos } = LIMITES_ANUNCIO;

  const setorEscolhido = formulario.setor;
  let setor: SlugSetor | null = null;
  if (setorFixo) {
    if (setorEscolhido !== undefined && setorEscolhido !== null && setorEscolhido !== setorFixo) {
      erros.setor = 'Você só pode anunciar no seu próprio setor.';
    }
    setor = setorFixo;
  } else if (typeof setorEscolhido === 'string' && (SETORES as readonly string[]).includes(setorEscolhido)) {
    setor = setorEscolhido as SlugSetor;
  } else {
    erros.setor = 'Escolha um setor.';
  }

  const titulo = typeof formulario.titulo === 'string' ? formulario.titulo.trim() : '';
  if (titulo.length < tituloMin || titulo.length > tituloMax) {
    erros.titulo = `O título precisa ter de ${tituloMin} a ${tituloMax} caracteres.`;
  }

  const descricao = typeof formulario.descricao === 'string' ? formulario.descricao.trim() : '';
  if (descricao.length < descricaoMin || descricao.length > descricaoMax) {
    erros.descricao = `A descrição precisa ter de ${descricaoMin} a ${descricaoMax} caracteres.`;
  }

  const precoCentavos = lerPrecoEmCentavos(formulario.preco);
  if (precoCentavos === null || precoCentavos <= 0) {
    erros.preco = 'Informe o preço em reais, maior que zero (ex.: 28,90).';
  } else if (precoCentavos > precoMaxCentavos) {
    erros.preco = 'O preço máximo é R$ 100.000,00.';
  }

  if (Object.keys(erros).length > 0 || setor === null || precoCentavos === null) {
    return { ok: false, erros };
  }
  return { ok: true, dados: { setor, titulo, descricao, precoCentavos } };
}

// ---------------------------------------------------------------------------------------------
// Leituras

type Linha = Record<string, unknown>;

function texto(linha: Linha, campo: string): string {
  const valor = linha[campo];
  if (typeof valor !== 'string') throw new Error(`Campo "${campo}" deveria ser texto.`);
  return valor;
}

function textoOuNulo(linha: Linha, campo: string): string | null {
  return linha[campo] === null ? null : texto(linha, campo);
}

function inteiro(linha: Linha, campo: string): number {
  const valor = linha[campo];
  const numero = typeof valor === 'bigint' ? Number(valor) : valor;
  if (typeof numero !== 'number' || !Number.isSafeInteger(numero)) {
    throw new Error(`Campo "${campo}" deveria ser inteiro.`);
  }
  return numero;
}

function umDe<T extends string>(valores: readonly T[], linha: Linha, campo: string): T {
  const valor = texto(linha, campo);
  if (!(valores as readonly string[]).includes(valor)) {
    throw new Error(`Campo "${campo}" com valor inesperado: ${valor}`);
  }
  return valor as T;
}

const COLUNAS = `a.id, a.anunciante_id, u.nome AS anunciante_nome, a.setor, a.titulo, a.descricao,
  a.preco_centavos, a.unidade, a.imagem, a.status, a.motivo_rejeicao, a.moderado_em, a.criado_em`;
const ORIGEM = 'anuncios a JOIN usuarios u ON u.id = a.anunciante_id';

function paraAnuncio(linha: Linha): Anuncio {
  return {
    id: inteiro(linha, 'id'),
    anuncianteId: inteiro(linha, 'anunciante_id'),
    anuncianteNome: texto(linha, 'anunciante_nome'),
    setor: umDe(SETORES, linha, 'setor'),
    titulo: texto(linha, 'titulo'),
    descricao: texto(linha, 'descricao'),
    precoCentavos: inteiro(linha, 'preco_centavos'),
    unidade: umDe(['item', 'hora', 'noite'] as const, linha, 'unidade'),
    imagem: textoOuNulo(linha, 'imagem'),
    status: umDe(STATUS_ANUNCIO, linha, 'status'),
    motivoRejeicao: textoOuNulo(linha, 'motivo_rejeicao'),
    moderadoEm: textoOuNulo(linha, 'moderado_em'),
    criadoEm: texto(linha, 'criado_em'),
  };
}

export function obterAnuncio(db: Banco, id: number): Anuncio | null {
  const linha = db.prepare(`SELECT ${COLUNAS} FROM ${ORIGEM} WHERE a.id = ?`).get(id);
  return linha ? paraAnuncio(linha) : null;
}

/** Escapa `%`, `_` e `\` para usar o termo como texto literal num LIKE … ESCAPE '\'. */
function termoLike(termo: string): string {
  return `%${termo.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

export const TERMO_BUSCA_MAX = 80;

/**
 * Catálogo do setor: só aprovados, mais recentes primeiro. `termo` filtra por título
 * (contém, sem diferenciar maiúsculas em ASCII). Usa o índice (setor, status).
 */
export function buscarAnunciosAprovados(db: Banco, setor: SlugSetor, termo = '', limite = 60): Anuncio[] {
  const filtro = termo.trim().slice(0, TERMO_BUSCA_MAX);
  const sql = `SELECT ${COLUNAS} FROM ${ORIGEM}
    WHERE a.setor = :setor AND a.status = 'aprovado'
      ${filtro ? "AND a.titulo LIKE :termo ESCAPE '\\'" : ''}
    ORDER BY a.criado_em DESC, a.id DESC
    LIMIT :limite`;
  const parametros: Record<string, string | number> = { setor, limite };
  if (filtro) parametros.termo = termoLike(filtro);
  return db.prepare(sql).all(parametros).map(paraAnuncio);
}

/** Anúncios do anunciante, de todos os status, mais recentes primeiro. */
export function listarAnunciosDoAnunciante(db: Banco, anuncianteId: number): Anuncio[] {
  return db
    .prepare(`SELECT ${COLUNAS} FROM ${ORIGEM} WHERE a.anunciante_id = ? ORDER BY a.criado_em DESC, a.id DESC`)
    .all(anuncianteId)
    .map(paraAnuncio);
}

/** Fila de aprovação: pendentes, mais antigos primeiro. */
export function listarPendentes(db: Banco): Anuncio[] {
  return db
    .prepare(`SELECT ${COLUNAS} FROM ${ORIGEM} WHERE a.status = 'pendente' ORDER BY a.criado_em, a.id`)
    .all()
    .map(paraAnuncio);
}

/** Setor em que o anunciante já publica (o do anúncio mais antigo), ou `null` se ainda não publicou. */
export function setorDoAnunciante(db: Banco, anuncianteId: number): SlugSetor | null {
  const linha = db
    .prepare('SELECT setor FROM anuncios WHERE anunciante_id = ? ORDER BY criado_em, id LIMIT 1')
    .get(anuncianteId);
  return linha ? umDe(SETORES, linha, 'setor') : null;
}

// ---------------------------------------------------------------------------------------------
// Escritas (autorização é da Server Function; aqui o papel é conferido de novo no banco)

function exigirUsuarioComPapel(db: Banco, usuarioId: number, papel: Papel): { nome: string; email: string } {
  const linha = db.prepare('SELECT nome, email, papel FROM usuarios WHERE id = ?').get(usuarioId);
  if (!linha || linha.papel !== papel) {
    throw new Error(`Usuário ${usuarioId} não tem o papel ${papel}.`);
  }
  return { nome: texto(linha, 'nome'), email: texto(linha, 'email') };
}

/**
 * Cria o anúncio como `pendente`, no setor do anunciante, e grava o e-mail "anúncio recebido".
 * Tudo numa transação: sem e-mail, sem anúncio. Devolve o id.
 */
export function criarAnuncio(db: Banco, anuncianteId: number, dados: DadosNovoAnuncio): number {
  return emTransacao(db, () => {
    const anunciante = exigirUsuarioComPapel(db, anuncianteId, 'anunciante');
    const setorFixo = setorDoAnunciante(db, anuncianteId);
    if (setorFixo && setorFixo !== dados.setor) {
      throw new Error(`Anunciante ${anuncianteId} publica em ${setorFixo}, não em ${dados.setor}.`);
    }
    const id = inserir(
      db,
      `INSERT INTO anuncios (anunciante_id, setor, titulo, descricao, preco_centavos, unidade)
       VALUES (:anunciante_id, :setor, :titulo, :descricao, :preco_centavos, :unidade)`,
      {
        anunciante_id: anuncianteId,
        setor: dados.setor,
        titulo: dados.titulo,
        descricao: dados.descricao,
        preco_centavos: dados.precoCentavos,
        unidade: UNIDADE_POR_SETOR[dados.setor],
      },
      'criar anúncio',
    );
    enviarEmail(
      { para: anunciante.email, template: 'anuncio_recebido', dados: { nome: anunciante.nome, titulo: dados.titulo } },
      db,
    );
    return id;
  });
}

/**
 * Aprova ou rejeita um anúncio pendente e grava o e-mail ao anunciante, numa transação.
 * O UPDATE só casa com `status = 'pendente'`: duas moderações simultâneas não passam as duas.
 */
export function moderarAnuncio(db: Banco, anuncioId: number, adminId: number, decisao: DecisaoModeracao): NovoStatus {
  return emTransacao(db, () => {
    exigirUsuarioComPapel(db, adminId, 'admin');
    const anuncio = obterAnuncio(db, anuncioId);
    if (!anuncio) throw new Error(`Anúncio ${anuncioId} não existe.`);
    const novo = transicionarAnuncio(anuncio.status, decisao);
    const resultado = db
      .prepare(
        `UPDATE anuncios
         SET status = :status, motivo_rejeicao = :motivo, moderado_por = :admin_id,
             moderado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'),
             atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
         WHERE id = :id AND status = 'pendente'`,
      )
      .run({ status: novo.status, motivo: novo.motivoRejeicao, admin_id: adminId, id: anuncioId });
    exigirMudancas(resultado, 1, `moderar anúncio ${anuncioId}`);

    const anunciante = exigirUsuarioComPapel(db, anuncio.anuncianteId, 'anunciante');
    if (novo.status === 'aprovado') {
      enviarEmail(
        { para: anunciante.email, template: 'anuncio_aprovado', dados: { nome: anunciante.nome, titulo: anuncio.titulo } },
        db,
      );
    } else {
      enviarEmail(
        {
          para: anunciante.email,
          template: 'anuncio_rejeitado',
          dados: { nome: anunciante.nome, titulo: anuncio.titulo, motivo: novo.motivoRejeicao },
        },
        db,
      );
    }
    return novo;
  });
}

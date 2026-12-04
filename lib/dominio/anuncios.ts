// Domínio dos anúncios: criação (sempre pendente), moderação (pendente → aprovado | rejeitado),
// visibilidade e leituras. As frentes de calendário (F4) e painel (F5) leem anúncios por aqui.
// A transição de status mora SÓ em `transicionarAnuncio`; o banco reforça com CHECKs (001).
import { emTransacao, exigirMudancas, inserir, type Banco } from '../db/index.ts';
import {
  inteiro,
  SETORES,
  texto,
  textoOuNulo,
  umDe,
  type Linha,
  type Papel,
  type SlugSetor,
  type Unidade,
  type Usuario,
} from '../db/consultas.ts';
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
  const motivo = typeof entrada === 'string' ? entrada.replaceAll('\r\n', '\n').trim() : '';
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
  let valor = entrada.trim().replace(/^R\$\s*/i, '');
  // Separador decimal: a última vírgula; sem vírgula, um ponto seguido de 1–2 dígitos no fim.
  // Ponto como milhar só em grupos de 3 ("1.234"); "1.50,00" é erro de digitação, não R$ 150,00.
  const milhar = (parte: string): string | null =>
    !parte.includes('.') ? parte : /^\d{1,3}(\.\d{3})+$/.test(parte) ? parte.replaceAll('.', '') : null;
  let parteInteira: string | null;
  let decimais = '';
  if (valor.includes(',')) {
    const partes = valor.split(',');
    if (partes.length !== 2 || !/^\d{1,2}$/.test(partes[1] ?? '')) return null;
    parteInteira = milhar(partes[0] ?? '');
    decimais = partes[1] ?? '';
  } else if (/^\d+\.\d{1,2}$/.test(valor)) {
    [parteInteira, decimais] = valor.split('.') as [string, string];
  } else {
    parteInteira = milhar(valor);
  }
  if (parteInteira === null) return null;
  valor = decimais ? `${parteInteira},${decimais}` : parteInteira;
  const partes = /^(\d{1,9})(?:,(\d{1,2}))?$/.exec(valor);
  if (!partes) return null;
  const reais = Number(partes[1]);
  const centavos = Number((partes[2] ?? '').padEnd(2, '0'));
  return reais * 100 + centavos;
}

/** Texto de formulário: CRLF do navegador vira LF (o `maxLength` da tela conta a quebra como 1) e apara. */
function textoDoFormulario(valor: unknown): string {
  return typeof valor === 'string' ? valor.replaceAll('\r\n', '\n').trim() : '';
}

function ehSetor(valor: unknown): valor is SlugSetor {
  return typeof valor === 'string' && (SETORES as readonly string[]).includes(valor);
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
  } else if (ehSetor(setorEscolhido)) {
    setor = setorEscolhido;
  } else {
    erros.setor = 'Escolha um setor.';
  }

  const titulo = textoDoFormulario(formulario.titulo);
  if (titulo.length < tituloMin || titulo.length > tituloMax) {
    erros.titulo = `O título precisa ter de ${tituloMin} a ${tituloMax} caracteres.`;
  }

  const descricao = textoDoFormulario(formulario.descricao);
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

/** Minúsculas e sem acento: "Água" e "agua" casam na busca. */
export function normalizarBusca(valor: string): string {
  return valor.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Escapa `%`, `_` e `\` para usar o termo como texto literal num LIKE … ESCAPE '\'. */
function termoLike(termo: string): string {
  return `%${termo.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

// O LIKE do SQLite só ignora caixa em ASCII; a função registrada normaliza acento e caixa.
const bancosComNormalizacao = new WeakSet<Banco>();
function registrarNormalizacao(db: Banco): void {
  if (bancosComNormalizacao.has(db)) return;
  db.function('normalizar_busca', { deterministic: true }, (valor) =>
    typeof valor === 'string' ? normalizarBusca(valor) : valor,
  );
  bancosComNormalizacao.add(db);
}

export const TERMO_BUSCA_MAX = 80;
export const LIMITE_CATALOGO = 60;

export type ResultadoCatalogo = { anuncios: Anuncio[]; truncado: boolean };

/**
 * Catálogo do setor: só aprovados, mais recentes primeiro (índice setor+status). `termo` filtra
 * por título (contém, sem diferenciar caixa nem acento). `truncado` avisa que havia mais que `limite`.
 */
export function buscarAnunciosAprovados(
  db: Banco,
  setor: SlugSetor,
  termo = '',
  limite = LIMITE_CATALOGO,
): ResultadoCatalogo {
  const filtro = normalizarBusca(termo.trim().slice(0, TERMO_BUSCA_MAX));
  if (filtro) registrarNormalizacao(db);
  const sql = `SELECT ${COLUNAS} FROM ${ORIGEM}
    WHERE a.setor = :setor AND a.status = 'aprovado'
      ${filtro ? "AND normalizar_busca(a.titulo) LIKE :termo ESCAPE '\\'" : ''}
    ORDER BY a.criado_em DESC, a.id DESC
    LIMIT :limite`;
  const parametros: Record<string, string | number> = { setor, limite: limite + 1 };
  if (filtro) parametros.termo = termoLike(filtro);
  const linhas = db.prepare(sql).all(parametros).map(paraAnuncio);
  return { anuncios: linhas.slice(0, limite), truncado: linhas.length > limite };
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

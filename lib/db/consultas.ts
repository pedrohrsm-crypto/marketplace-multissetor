// Consultas de leitura usadas pelas telas da fundação. Cada linha do SQLite é validada
// antes de virar tipo do domínio (o driver devolve valores sem tipo).
import type { Banco } from './index.ts';

export const PAPEIS = ['cliente', 'anunciante', 'admin'] as const;
export type Papel = (typeof PAPEIS)[number];

export const SETORES = ['comida', 'servicos', 'aluguel'] as const;
export type SlugSetor = (typeof SETORES)[number];

export type Unidade = 'item' | 'hora' | 'noite';

export type Usuario = { id: number; nome: string; email: string; papel: Papel };
export type Setor = { slug: SlugSetor; nome: string; taxaBps: number };
export type AnuncioResumo = {
  id: number;
  setor: SlugSetor;
  titulo: string;
  descricao: string;
  precoCentavos: number;
  unidade: Unidade;
  imagem: string | null;
};
export type EmailResumo = { id: number; para: string; assunto: string; template: string; criadoEm: string };
export type EmailCompleto = EmailResumo & { html: string; texto: string };

type Linha = Record<string, unknown>;

function texto(linha: Linha, campo: string): string {
  const valor = linha[campo];
  if (typeof valor !== 'string') throw new Error(`Campo "${campo}" deveria ser texto.`);
  return valor;
}

function textoOuNulo(linha: Linha, campo: string): string | null {
  const valor = linha[campo];
  if (valor === null) return null;
  return texto(linha, campo);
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

function paraUsuario(linha: Linha): Usuario {
  return {
    id: inteiro(linha, 'id'),
    nome: texto(linha, 'nome'),
    email: texto(linha, 'email'),
    papel: umDe(PAPEIS, linha, 'papel'),
  };
}

export function obterUsuario(db: Banco, id: number): Usuario | null {
  const linha = db.prepare('SELECT id, nome, email, papel FROM usuarios WHERE id = ?').get(id);
  return linha ? paraUsuario(linha) : null;
}

/** Perfis de demonstração para a tela /entrar, agrupáveis por papel. */
export function listarUsuarios(db: Banco): Usuario[] {
  return db
    .prepare(
      `SELECT id, nome, email, papel FROM usuarios
       ORDER BY CASE papel WHEN 'cliente' THEN 1 WHEN 'anunciante' THEN 2 ELSE 3 END, id`,
    )
    .all()
    .map(paraUsuario);
}

export function listarSetores(db: Banco): Setor[] {
  return db
    .prepare(
      `SELECT slug, nome, taxa_bps FROM setores
       ORDER BY CASE slug WHEN 'comida' THEN 1 WHEN 'servicos' THEN 2 ELSE 3 END`,
    )
    .all()
    .map((linha) => ({
      slug: umDe(SETORES, linha, 'slug'),
      nome: texto(linha, 'nome'),
      taxaBps: inteiro(linha, 'taxa_bps'),
    }));
}

/** Anúncios aprovados de um setor (índice setor+status), mais recentes primeiro. */
export function listarAnunciosAprovados(db: Banco, setor: SlugSetor, limite: number): AnuncioResumo[] {
  return db
    .prepare(
      `SELECT id, setor, titulo, descricao, preco_centavos, unidade, imagem FROM anuncios
       WHERE setor = ? AND status = 'aprovado'
       ORDER BY criado_em DESC, id DESC
       LIMIT ?`,
    )
    .all(setor, limite)
    .map((linha) => ({
      id: inteiro(linha, 'id'),
      setor: umDe(SETORES, linha, 'setor'),
      titulo: texto(linha, 'titulo'),
      descricao: texto(linha, 'descricao'),
      precoCentavos: inteiro(linha, 'preco_centavos'),
      unidade: umDe(['item', 'hora', 'noite'] as const, linha, 'unidade'),
      imagem: textoOuNulo(linha, 'imagem'),
    }));
}

function paraEmailResumo(linha: Linha): EmailResumo {
  return {
    id: inteiro(linha, 'id'),
    para: texto(linha, 'para'),
    assunto: texto(linha, 'assunto'),
    template: texto(linha, 'template'),
    criadoEm: texto(linha, 'criado_em'),
  };
}

export function listarEmails(db: Banco, limite = 100): EmailResumo[] {
  return db
    .prepare(
      `SELECT id, para, assunto, template, criado_em FROM emails
       ORDER BY criado_em DESC, id DESC LIMIT ?`,
    )
    .all(limite)
    .map(paraEmailResumo);
}

export function obterEmail(db: Banco, id: number): EmailCompleto | null {
  const linha = db
    .prepare('SELECT id, para, assunto, template, criado_em, html, texto FROM emails WHERE id = ?')
    .get(id);
  if (!linha) return null;
  return { ...paraEmailResumo(linha), html: texto(linha, 'html'), texto: texto(linha, 'texto') };
}

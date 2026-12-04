'use server';
// Server Function de criação de anúncio. Exige o papel no servidor antes de ler o formulário.
import { redirect } from 'next/navigation';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import {
  criarAnuncio,
  setorDoAnunciante,
  validarNovoAnuncio,
  type ErrosAnuncio,
} from '@/lib/dominio/anuncios.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { recusarEscritaNaDemo } from '@/lib/demo-guarda.ts';

export type EstadoFormularioAnuncio = {
  /** Sobe a cada envio devolvido: a tela remonta o formulário com os valores (o <select> não reaplica defaultValue). */
  tentativa: number;
  erros: ErrosAnuncio;
  erroGeral: string | null;
  valores: { setor: string; titulo: string; descricao: string; preco: string };
};

function textoDe(valor: FormDataEntryValue | null): string {
  return typeof valor === 'string' ? valor : '';
}

export async function criarAnuncioAcao(
  estado: EstadoFormularioAnuncio,
  formulario: FormData,
): Promise<EstadoFormularioAnuncio> {
  recusarEscritaNaDemo();
  const { usuario } = await exigirPapel('anunciante');
  const db = await bancoDaRequisicao();
  const valores = {
    setor: textoDe(formulario.get('setor')),
    titulo: textoDe(formulario.get('titulo')),
    descricao: textoDe(formulario.get('descricao')),
    preco: textoDe(formulario.get('preco')),
  };
  const validacao = validarNovoAnuncio(
    { ...valores, setor: formulario.get('setor') },
    setorDoAnunciante(db, usuario.id),
  );
  if (!validacao.ok) {
    return { tentativa: estado.tentativa + 1, erros: validacao.erros, erroGeral: null, valores };
  }

  let id: number;
  try {
    id = criarAnuncio(db, usuario.id, validacao.dados);
  } catch (erro) {
    console.error(`Falha ao criar anúncio do anunciante ${usuario.id}:`, erro);
    return {
      tentativa: estado.tentativa + 1,
      erros: {},
      erroGeral: 'Não foi possível salvar o anúncio. Tente de novo.',
      valores,
    };
  }
  redirect(`/anunciante/anuncios?criado=${id}`);
}

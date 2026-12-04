import type { Metadata } from 'next';
import Link from 'next/link';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { LIMITES_ANUNCIO, setorDoAnunciante, UNIDADE_POR_SETOR } from '@/lib/dominio/anuncios.ts';
import { rotuloUnidade } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { FormularioAnuncio } from './FormularioAnuncio';

export const metadata: Metadata = { title: 'Novo anúncio' };

export default async function PaginaNovoAnuncio() {
  const { usuario } = await exigirPapel('anunciante');
  const db = await bancoDaRequisicao();
  const setores = listarSetores(db).map((setor) => ({
    slug: setor.slug,
    nome: setor.nome,
    unidade: rotuloUnidade(UNIDADE_POR_SETOR[setor.slug]),
  }));
  const slugFixo = setorDoAnunciante(db, usuario.id);
  const setorFixo = setores.find((setor) => setor.slug === slugFixo) ?? null;

  return (
    <>
      <p>
        <Link href="/anunciante/anuncios">← Meus anúncios</Link>
      </p>
      <h1>Novo anúncio</h1>
      <FormularioAnuncio
        setores={setores}
        setorFixo={setorFixo}
        limites={{ tituloMax: LIMITES_ANUNCIO.tituloMax, descricaoMax: LIMITES_ANUNCIO.descricaoMax }}
      />
    </>
  );
}

import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CartaoAnuncio } from '@/components/CartaoAnuncio';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { buscarAnunciosAprovados, LIMITE_CATALOGO, TERMO_BUSCA_MAX } from '@/lib/dominio/anuncios.ts';
import { ehSlugSetor } from '@/lib/dominio/taxa.ts';
import { formatarBps } from '@/lib/formato.ts';

export async function generateMetadata({ params }: PageProps<'/setor/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const setor = listarSetores(await bancoDaRequisicao()).find((s) => s.slug === slug);
  return { title: setor?.nome ?? 'Setor não encontrado' };
}

export default async function PaginaSetor({ params, searchParams }: PageProps<'/setor/[slug]'>) {
  const { slug } = await params;
  if (!ehSlugSetor(slug)) notFound();
  const { q } = await searchParams;
  const termo = typeof q === 'string' ? q.trim().slice(0, TERMO_BUSCA_MAX) : '';

  const db = await bancoDaRequisicao();
  const setor = listarSetores(db).find((s) => s.slug === slug);
  if (!setor) notFound();
  const { anuncios, truncado } = buscarAnunciosAprovados(db, slug, termo);

  return (
    <>
      <div className="setor__cabecalho">
        <h1>{setor.nome}</h1>
        <span className="suave">Taxa da plataforma: {formatarBps(setor.taxaBps)}</span>
      </div>
      <form role="search" className="busca" action={`/setor/${slug}`}>
        <label htmlFor="busca-q" className="campo__rotulo">
          Buscar por título
        </label>
        <div className="busca__linha">
          <input id="busca-q" name="q" type="search" defaultValue={termo} maxLength={TERMO_BUSCA_MAX} />
          <button type="submit" className="botao">
            Buscar
          </button>
        </div>
      </form>
      {termo ? (
        <p className="suave" role="status">
          {truncado
            ? `Mostrando os ${LIMITE_CATALOGO} resultados mais recentes`
            : anuncios.length === 1
              ? '1 resultado'
              : `${anuncios.length} resultados`}{' '}
          para “{termo}”.
        </p>
      ) : null}
      {truncado && !termo ? (
        <p className="suave" role="status">
          Mostrando os {LIMITE_CATALOGO} anúncios mais recentes. Use a busca para encontrar os demais.
        </p>
      ) : null}
      {anuncios.length === 0 ? (
        <p className="suave">
          {termo ? 'Nenhum anúncio aprovado com esse título.' : 'Nenhum anúncio aprovado neste setor ainda.'}
        </p>
      ) : (
        <ul className="grade" data-testid="catalogo">
          {anuncios.map((anuncio) => (
            <li key={anuncio.id}>
              <CartaoAnuncio anuncio={anuncio} nomeSetor={setor.nome} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

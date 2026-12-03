import Link from 'next/link';
import { CartaoAnuncio } from '@/components/CartaoAnuncio';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { buscarAnunciosAprovados } from '@/lib/dominio/anuncios.ts';
import { formatarBps } from '@/lib/formato.ts';

const ANUNCIOS_POR_SETOR = 6;

export default async function PaginaInicial() {
  const db = await bancoDaRequisicao();
  const setores = listarSetores(db).map((setor) => ({
    ...setor,
    anuncios: buscarAnunciosAprovados(db, setor.slug, '', ANUNCIOS_POR_SETOR).anuncios,
  }));

  return (
    <>
      <h1>Encontre comida, serviços e lugares para ficar</h1>
      <p className="suave">
        Três setores, um só lugar. Anúncios revisados pela administração antes de aparecer aqui.{' '}
        <Link href="/entrar">Escolha um perfil de demonstração</Link> para começar.
      </p>
      <div className="setores">
        {setores.map((setor) => (
          <section
            key={setor.slug}
            id={setor.slug}
            className="setor"
            aria-labelledby={`titulo-${setor.slug}`}
            data-testid={`setor-${setor.slug}`}
          >
            <div className="setor__cabecalho">
              <h2 id={`titulo-${setor.slug}`}>
                <Link href={`/setor/${setor.slug}`}>{setor.nome}</Link>
              </h2>
              <span className="suave">Taxa da plataforma: {formatarBps(setor.taxaBps)}</span>
            </div>
            {setor.anuncios.length === 0 ? (
              <p className="suave">Nenhum anúncio aprovado neste setor ainda.</p>
            ) : (
              <ul className="grade">
                {setor.anuncios.map((anuncio) => (
                  <li key={anuncio.id}>
                    <CartaoAnuncio anuncio={anuncio} nomeSetor={setor.nome} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

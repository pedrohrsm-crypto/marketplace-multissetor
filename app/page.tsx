import Link from 'next/link';
import { listarAnunciosAprovados, listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { formatarBps, formatarCentavos, rotuloUnidade } from '@/lib/formato.ts';

const ANUNCIOS_POR_SETOR = 6;

export default async function PaginaInicial() {
  const db = await bancoDaRequisicao();
  const setores = listarSetores(db).map((setor) => ({
    ...setor,
    anuncios: listarAnunciosAprovados(db, setor.slug, ANUNCIOS_POR_SETOR),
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
              <h2 id={`titulo-${setor.slug}`}>{setor.nome}</h2>
              <span className="suave">Taxa da plataforma: {formatarBps(setor.taxaBps)}</span>
            </div>
            {setor.anuncios.length === 0 ? (
              <p className="suave">Nenhum anúncio aprovado neste setor ainda.</p>
            ) : (
              <ul className="grade">
                {setor.anuncios.map((anuncio) => (
                  <li key={anuncio.id}>
                    <article className="cartao">
                      <div
                        className={`cartao__imagem cartao__imagem--${anuncio.setor}`}
                        aria-hidden="true"
                      >
                        {setor.nome}
                      </div>
                      <div className="cartao__corpo">
                        <h3>{anuncio.titulo}</h3>
                        <p className="suave">{anuncio.descricao}</p>
                        <p>
                          <span className="preco">{formatarCentavos(anuncio.precoCentavos)}</span>{' '}
                          <span className="suave">{rotuloUnidade(anuncio.unidade)}</span>
                        </p>
                      </div>
                    </article>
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

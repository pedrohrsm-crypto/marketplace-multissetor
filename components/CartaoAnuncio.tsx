import Link from 'next/link';
import type { AnuncioResumo } from '@/lib/db/consultas.ts';
import { formatarCentavos, rotuloUnidade } from '@/lib/formato.ts';

/** Cartão do catálogo: o título leva à página do anúncio. */
export function CartaoAnuncio({ anuncio, nomeSetor }: { anuncio: AnuncioResumo; nomeSetor: string }) {
  return (
    <article className="cartao">
      <div className={`cartao__imagem cartao__imagem--${anuncio.setor}`} aria-hidden="true">
        {nomeSetor}
      </div>
      <div className="cartao__corpo">
        <h3>
          <Link href={`/anuncio/${anuncio.id}`} className="cartao__link">
            {anuncio.titulo}
          </Link>
        </h3>
        <p className="suave">{anuncio.descricao}</p>
        <p>
          <span className="preco">{formatarCentavos(anuncio.precoCentavos)}</span>{' '}
          <span className="suave">{rotuloUnidade(anuncio.unidade)}</span>
        </p>
      </div>
    </article>
  );
}

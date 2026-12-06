import Link from 'next/link';
import type { AnuncioResumo } from '@/lib/db/consultas.ts';
import { rotuloUnidade } from '@/lib/formato.ts';
import { Dinheiro } from './Dinheiro';
import { IlustracaoSetor } from './IlustracaoSetor';
import { PilulaSetor } from './PilulaSetor';

/**
 * Cartão do catálogo. O título é o único link e o seu alvo cobre o cartão inteiro (`::after`),
 * sem duplicar link. A pílula do setor fica no canto da ilustração.
 */
export function CartaoAnuncio({ anuncio, nomeSetor }: { anuncio: AnuncioResumo; nomeSetor: string }) {
  return (
    <article className="cartao">
      <div className="cartao__imagem" data-setor={anuncio.setor}>
        <IlustracaoSetor setor={anuncio.setor} />
        <span className="cartao__pilula">
          <PilulaSetor setor={anuncio.setor} rotulo={nomeSetor} />
        </span>
      </div>
      <div className="cartao__corpo">
        <h3>
          <Link href={`/anuncio/${anuncio.id}`} className="cartao__link">
            {anuncio.titulo}
          </Link>
        </h3>
        <p className="suave cartao__descricao">{anuncio.descricao}</p>
        <p className="cartao__preco">
          <Dinheiro centavos={anuncio.precoCentavos} /> <span className="suave">{rotuloUnidade(anuncio.unidade)}</span>
        </p>
      </div>
    </article>
  );
}

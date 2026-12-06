import Link from 'next/link';
import type { Anuncio } from '@/lib/dominio/anuncios.ts';
import type { SlugSetor } from '@/lib/db/consultas.ts';
import { rotuloUnidade } from '@/lib/formato.ts';
import { ChipStatus } from './ChipStatus';
import { Dinheiro } from './Dinheiro';
import { PilulaSetor } from './PilulaSetor';

type Props = {
  anuncios: readonly Anuncio[];
  /** Nome de cada setor como vem do banco. */
  nomeSetor: ReadonlyMap<SlugSetor, string>;
  /** Prefixo do `data-testid` de cada item (`<prefixo>-<id>`). */
  prefixoTestId: string;
};

/**
 * Lista de anúncios do anunciante: pílula do setor, título, preço em mono e chip de status.
 * Pendente leva o chip neutro com relógio ("Pendente de aprovação"); rejeitado, o chip de erro e o motivo à vista.
 */
export function ListaMeusAnuncios({ anuncios, nomeSetor, prefixoTestId }: Props) {
  return (
    <ul className="lista-anuncios">
      {anuncios.map((anuncio) => (
        <li key={anuncio.id} className="item-anuncio" data-testid={`${prefixoTestId}-${anuncio.id}`}>
          <div className="item-anuncio__topo">
            <PilulaSetor setor={anuncio.setor} rotulo={nomeSetor.get(anuncio.setor) ?? anuncio.setor} />
            <ChipStatus
              status={anuncio.status}
              rotulo={anuncio.status === 'pendente' ? 'Pendente de aprovação' : undefined}
            />
          </div>
          <p className="item-anuncio__titulo">
            <Link href={`/anuncio/${anuncio.id}`}>{anuncio.titulo}</Link>
          </p>
          <p className="suave">
            <Dinheiro centavos={anuncio.precoCentavos} /> {rotuloUnidade(anuncio.unidade)}
          </p>
          {anuncio.status === 'rejeitado' && anuncio.motivoRejeicao ? (
            <p className="mensagem mensagem--erro">
              <strong>Motivo da rejeição:</strong> {anuncio.motivoRejeicao}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

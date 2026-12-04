import type { Metadata } from 'next';
import Link from 'next/link';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { listarAnunciosDoAnunciante } from '@/lib/dominio/anuncios.ts';
import { formatarCentavos, rotuloUnidade } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { EtiquetaStatus } from '@/components/EtiquetaStatus';

export const metadata: Metadata = { title: 'Meus anúncios' };

export default async function PaginaMeusAnuncios({ searchParams }: PageProps<'/anunciante/anuncios'>) {
  const { usuario } = await exigirPapel('anunciante');
  const { criado } = await searchParams;
  const anuncios = listarAnunciosDoAnunciante(await bancoDaRequisicao(), usuario.id);
  const recemCriado = typeof criado === 'string' ? anuncios.find((a) => String(a.id) === criado) : undefined;

  return (
    <>
      <div className="titulo-acao">
        <h1>Meus anúncios</h1>
        <Link href="/anunciante/anuncios/novo" className="botao">
          Novo anúncio
        </Link>
      </div>
      {recemCriado ? (
        <p role="status" className="mensagem mensagem--ok">
          Anúncio “{recemCriado.titulo}” enviado. Ele aparece no catálogo depois da aprovação.
        </p>
      ) : null}
      {anuncios.length === 0 ? (
        <p className="suave">Você ainda não tem anúncios. Comece pelo botão Novo anúncio.</p>
      ) : (
        <ul className="lista-anuncios">
          {anuncios.map((anuncio) => (
            <li key={anuncio.id} className="item-anuncio" data-testid={`meu-anuncio-${anuncio.id}`}>
              <div className="item-anuncio__topo">
                <Link href={`/anuncio/${anuncio.id}`}>{anuncio.titulo}</Link>
                <EtiquetaStatus status={anuncio.status} />
              </div>
              <p className="suave">
                {formatarCentavos(anuncio.precoCentavos)} {rotuloUnidade(anuncio.unidade)}
              </p>
              {anuncio.status === 'rejeitado' && anuncio.motivoRejeicao ? (
                <p className="mensagem mensagem--erro">
                  <strong>Motivo da rejeição:</strong> {anuncio.motivoRejeicao}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

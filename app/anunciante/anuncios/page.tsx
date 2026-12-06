import type { Metadata } from 'next';
import Link from 'next/link';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { listarSetores } from '@/lib/db/consultas.ts';
import { listarAnunciosDoAnunciante } from '@/lib/dominio/anuncios.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { ListaMeusAnuncios } from '@/components/ListaMeusAnuncios';

export const metadata: Metadata = { title: 'Meus anúncios' };

export default async function PaginaMeusAnuncios({ searchParams }: PageProps<'/anunciante/anuncios'>) {
  const { usuario } = await exigirPapel('anunciante');
  const { criado } = await searchParams;
  const db = await bancoDaRequisicao();
  const anuncios = listarAnunciosDoAnunciante(db, usuario.id);
  const nomeSetor = new Map(listarSetores(db).map((setor) => [setor.slug, setor.nome]));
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
        <ListaMeusAnuncios anuncios={anuncios} nomeSetor={nomeSetor} prefixoTestId="meu-anuncio" />
      )}
    </>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChipStatus } from '@/components/ChipStatus';
import { Dinheiro } from '@/components/Dinheiro';
import { IlustracaoSetor } from '@/components/IlustracaoSetor';
import { PilulaSetor } from '@/components/PilulaSetor';
import { listarSetores, type SlugSetor } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { obterAnuncio, podeVerAnuncio, type Anuncio } from '@/lib/dominio/anuncios.ts';
import { rotuloUnidade } from '@/lib/formato.ts';
import { obterSessao } from '@/lib/sessao/index.ts';

const ACAO_POR_SETOR: Record<SlugSetor, string> = {
  comida: 'Comprar',
  servicos: 'Contratar',
  aluguel: 'Reservar',
};

/** Anúncio visível para quem pede, ou `null` (inexistente e oculto respondem igual: 404). */
async function carregar(idTexto: string): Promise<Anuncio | null> {
  const id = Number(idTexto);
  if (!/^\d{1,12}$/.test(idTexto) || !Number.isSafeInteger(id)) return null;
  const anuncio = obterAnuncio(await bancoDaRequisicao(), id);
  if (!anuncio) return null;
  const sessao = await obterSessao();
  return podeVerAnuncio(anuncio, sessao?.usuario ?? null) ? anuncio : null;
}

export async function generateMetadata({ params }: PageProps<'/anuncio/[id]'>): Promise<Metadata> {
  const anuncio = await carregar((await params).id);
  return { title: anuncio?.titulo ?? 'Anúncio não encontrado' };
}

export default async function PaginaAnuncio({ params }: PageProps<'/anuncio/[id]'>) {
  const anuncio = await carregar((await params).id);
  if (!anuncio) notFound();
  const setor = listarSetores(await bancoDaRequisicao()).find((s) => s.slug === anuncio.setor);

  return (
    <article className="anuncio">
      <p>
        <Link href={`/setor/${anuncio.setor}`}>← {setor?.nome ?? 'Catálogo'}</Link>
      </p>
      <div className="anuncio__cartao">
        <div className="anuncio__imagem" data-setor={anuncio.setor}>
          <IlustracaoSetor setor={anuncio.setor} />
        </div>
        <div className="anuncio__corpo">
          <div className="anuncio__topo">
            <PilulaSetor setor={anuncio.setor} rotulo={setor?.nome ?? anuncio.setor} />
            {anuncio.status !== 'aprovado' ? <ChipStatus status={anuncio.status} /> : null}
          </div>
          <h1>{anuncio.titulo}</h1>
          {anuncio.status === 'pendente' ? (
            <p role="status" className="mensagem">
              Aguardando aprovação: só você e a administração veem esta página.
            </p>
          ) : null}
          {anuncio.status === 'rejeitado' ? (
            <p role="status" className="mensagem mensagem--erro">
              <strong>Rejeitado.</strong> Motivo: {anuncio.motivoRejeicao}
            </p>
          ) : null}
          <p className="anuncio__preco">
            <Dinheiro centavos={anuncio.precoCentavos} tamanho="total" />{' '}
            <span className="suave">{rotuloUnidade(anuncio.unidade)}</span>
          </p>
          <p>{anuncio.descricao}</p>
          <p className="suave">Anunciado por {anuncio.anuncianteNome}</p>
          {anuncio.status === 'aprovado' ? (
            <div className="anuncio__acao">
              {anuncio.setor === 'aluguel' ? (
                // Calendário de datas (F4): a rota exige perfil cliente (sem sessão, vai para /entrar).
                <Link href={`/anuncio/${anuncio.id}/reservar`} className="botao">
                  {ACAO_POR_SETOR[anuncio.setor]}
                </Link>
              ) : (
                // Checkout da F3: a rota exige perfil cliente (sem sessão, vai para /entrar).
                <Link href={`/checkout/${anuncio.id}`} className="botao">
                  {ACAO_POR_SETOR[anuncio.setor]}
                </Link>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

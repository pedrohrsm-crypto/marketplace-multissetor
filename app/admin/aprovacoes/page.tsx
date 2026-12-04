import type { Metadata } from 'next';
import Link from 'next/link';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { LIMITES_ANUNCIO, listarPendentes, obterAnuncio } from '@/lib/dominio/anuncios.ts';
import { formatarCentavos, formatarDataHora, rotuloUnidade } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { aprovarAnuncioAcao, rejeitarAnuncioAcao } from '../acoes';

export const metadata: Metadata = { title: 'Aprovações' };

export default async function PaginaAprovacoes({ searchParams }: PageProps<'/admin/aprovacoes'>) {
  await exigirPapel('admin');
  const { resultado, id } = await searchParams;
  const db = await bancoDaRequisicao();
  const pendentes = listarPendentes(db);
  const nomeSetor = new Map(listarSetores(db).map((s) => [s.slug, s.nome]));
  const idAlvo = typeof id === 'string' && /^\d{1,12}$/.test(id) ? Number(id) : null;
  const alvo = idAlvo !== null ? obterAnuncio(db, idAlvo) : null;
  const erroMotivo = resultado === 'erro-motivo';

  return (
    <>
      <h1>Aprovações</h1>
      <p className="suave">
        Anúncios novos ficam fora do catálogo até serem aprovados. A rejeição exige motivo, que o
        anunciante recebe por e-mail.
      </p>
      {resultado === 'aprovado' && alvo ? (
        <p role="status" className="mensagem mensagem--ok">
          “{alvo.titulo}” aprovado e publicado em <Link href={`/setor/${alvo.setor}`}>{nomeSetor.get(alvo.setor)}</Link>.
        </p>
      ) : null}
      {resultado === 'rejeitado' && alvo ? (
        <p role="status" className="mensagem mensagem--ok">
          “{alvo.titulo}” rejeitado. O anunciante foi avisado por e-mail.
        </p>
      ) : null}
      {resultado === 'erro' ? (
        <p role="alert" className="mensagem mensagem--erro">
          Não foi possível moderar o anúncio: ele pode já ter sido moderado. A lista abaixo está atualizada.
        </p>
      ) : null}
      {erroMotivo ? (
        <p role="alert" className="mensagem mensagem--erro">
          Para rejeitar, informe o motivo (de {LIMITES_ANUNCIO.motivoMin} a {LIMITES_ANUNCIO.motivoMax} caracteres).
        </p>
      ) : null}

      {pendentes.length === 0 ? (
        <p className="suave">Nenhum anúncio aguardando aprovação.</p>
      ) : (
        <ul className="lista-anuncios">
          {pendentes.map((anuncio) => {
            const comErro = erroMotivo && idAlvo === anuncio.id;
            return (
              <li key={anuncio.id} className="item-anuncio" data-testid={`pendente-${anuncio.id}`}>
                <div className="item-anuncio__topo">
                  <h2>
                    <Link href={`/anuncio/${anuncio.id}`}>{anuncio.titulo}</Link>
                  </h2>
                  <span className="etiqueta">{nomeSetor.get(anuncio.setor)}</span>
                </div>
                <p>{anuncio.descricao}</p>
                <p className="suave">
                  {formatarCentavos(anuncio.precoCentavos)} {rotuloUnidade(anuncio.unidade)} · por{' '}
                  {anuncio.anuncianteNome} · enviado em {formatarDataHora(anuncio.criadoEm)}
                </p>
                <div className="moderacao">
                  <form action={aprovarAnuncioAcao}>
                    <input type="hidden" name="anuncio_id" value={anuncio.id} />
                    <button type="submit" className="botao">
                      Aprovar
                    </button>
                  </form>
                  <form action={rejeitarAnuncioAcao} className="moderacao__rejeitar">
                    <input type="hidden" name="anuncio_id" value={anuncio.id} />
                    <label htmlFor={`motivo-${anuncio.id}`} className="campo__rotulo">
                      Motivo da rejeição
                    </label>
                    <textarea
                      id={`motivo-${anuncio.id}`}
                      name="motivo"
                      rows={2}
                      minLength={LIMITES_ANUNCIO.motivoMin}
                      maxLength={LIMITES_ANUNCIO.motivoMax}
                      aria-invalid={comErro ? true : undefined}
                      required
                    />
                    <button type="submit" className="botao botao--perigo">
                      Rejeitar
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}

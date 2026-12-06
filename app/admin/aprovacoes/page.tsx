import type { Metadata } from 'next';
import Link from 'next/link';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { LIMITES_ANUNCIO, listarPendentes, obterAnuncio } from '@/lib/dominio/anuncios.ts';
import { formatarDataHora, rotuloUnidade } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { CampoMotivo } from '@/components/CampoMotivo';
import { Dinheiro } from '@/components/Dinheiro';
import { PilulaSetor } from '@/components/PilulaSetor';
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
        <div className="tabela-painel">
          <table className="tabela tabela--empilhada" role="table" data-testid="fila-aprovacao">
            <caption className="so-leitor">Anúncios aguardando aprovação, do mais antigo ao mais novo</caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Anúncio</th>
                <th scope="col" role="columnheader">Setor</th>
                <th scope="col" role="columnheader" className="num">Preço</th>
                <th scope="col" role="columnheader">Enviado em</th>
              </tr>
            </thead>
            {pendentes.map((anuncio) => {
              const comErro = erroMotivo && idAlvo === anuncio.id;
              return (
                <tbody key={anuncio.id} role="rowgroup" className="item-fila" data-testid={`pendente-${anuncio.id}`}>
                  <tr role="row">
                    <th scope="row" role="rowheader" data-rotulo="Anúncio">
                      <Link href={`/anuncio/${anuncio.id}`}>{anuncio.titulo}</Link>
                      <span className="bloco suave">{anuncio.descricao}</span>
                      <span className="bloco suave">por {anuncio.anuncianteNome}</span>
                    </th>
                    <td role="cell" data-rotulo="Setor">
                      <PilulaSetor setor={anuncio.setor} rotulo={nomeSetor.get(anuncio.setor) ?? anuncio.setor} />
                    </td>
                    <td role="cell" data-rotulo="Preço" className="num">
                      <div>
                        <Dinheiro centavos={anuncio.precoCentavos} />
                        <span className="bloco suave">{rotuloUnidade(anuncio.unidade)}</span>
                      </div>
                    </td>
                    <td role="cell" data-rotulo="Enviado em">
                      <span className="mono">{formatarDataHora(anuncio.criadoEm)}</span>
                    </td>
                  </tr>
                  <tr role="row">
                    <td role="cell" colSpan={4} className="celula-decisao">
                      <div className="moderacao">
                        <form action={aprovarAnuncioAcao}>
                          <input type="hidden" name="anuncio_id" value={anuncio.id} />
                          <button type="submit" className="botao">
                            Aprovar
                          </button>
                        </form>
                        <form action={rejeitarAnuncioAcao} className="moderacao__rejeitar">
                          <input type="hidden" name="anuncio_id" value={anuncio.id} />
                          <CampoMotivo
                            sufixo={anuncio.id}
                            min={LIMITES_ANUNCIO.motivoMin}
                            max={LIMITES_ANUNCIO.motivoMax}
                            erro={comErro ? 'Informe o motivo da rejeição.' : null}
                          />
                          <button type="submit" className="botao botao--perigo">
                            Rejeitar
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </>
  );
}

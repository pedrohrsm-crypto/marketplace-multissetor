import type { Metadata } from 'next';
import Link from 'next/link';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { listarDestinatarios, listarEmailsDaCaixa } from '@/lib/email/caixa.ts';
import { formatarDataHora } from '@/lib/formato.ts';

export const metadata: Metadata = { title: 'Caixa de saída de desenvolvimento' };

export default async function PaginaEmails({ searchParams }: PageProps<'/dev/emails'>) {
  const { para } = await searchParams;
  const db = await bancoDaRequisicao();
  const destinatarios = listarDestinatarios(db);
  // Só vale um destinatário que existe na caixa; qualquer outro valor vira "todos".
  const filtro = typeof para === 'string' && destinatarios.includes(para) ? para : null;
  const emails = listarEmailsDaCaixa(db, filtro);

  return (
    <>
      <h1>Caixa de saída de desenvolvimento</h1>
      <p className="suave">
        Todo e-mail transacional do app é gravado aqui em vez de ser enviado. Nenhuma mensagem sai
        deste ambiente.
      </p>
      <form method="get" action="/dev/emails" className="filtro">
        <label htmlFor="filtro-para">Destinatário</label>
        <select id="filtro-para" name="para" defaultValue={filtro ?? ''}>
          <option value="">Todos</option>
          {destinatarios.map((destinatario) => (
            <option key={destinatario} value={destinatario}>
              {destinatario}
            </option>
          ))}
        </select>
        <button type="submit" className="botao botao--secundario">
          Filtrar
        </button>
        {filtro ? <Link href="/dev/emails">Limpar filtro</Link> : null}
      </form>
      {emails.length === 0 ? (
        <p>{filtro ? `Nenhum e-mail para ${filtro}.` : 'Nenhum e-mail na caixa de saída.'}</p>
      ) : (
        <div className="tabela-painel">
          <table className="tabela tabela--empilhada" role="table" data-testid="tabela-emails">
            <caption className="so-leitor">E-mails gravados na caixa de saída, do mais recente ao mais antigo</caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Quando</th>
                <th scope="col" role="columnheader">Para</th>
                <th scope="col" role="columnheader">Assunto</th>
                <th scope="col" role="columnheader">Template</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {emails.map((email) => (
                <tr key={email.id} role="row">
                  <td role="cell" data-rotulo="Quando">
                    <span className="mono">{formatarDataHora(email.criadoEm)}</span>
                  </td>
                  <td role="cell" data-rotulo="Para">
                    <span>{email.para}</span>
                  </td>
                  <td role="cell" data-rotulo="Assunto">
                    <Link href={`/dev/emails/${email.id}`}>{email.assunto}</Link>
                  </td>
                  <td role="cell" data-rotulo="Template">
                    <code className="mono">{email.template}</code>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

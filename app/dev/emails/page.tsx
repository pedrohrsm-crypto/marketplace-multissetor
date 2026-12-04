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
        <div className="tabela-rolavel">
          <table className="tabela">
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Para</th>
                <th scope="col">Assunto</th>
                <th scope="col">Template</th>
              </tr>
            </thead>
            <tbody>
              {emails.map((email) => (
                <tr key={email.id}>
                  <td>{formatarDataHora(email.criadoEm)}</td>
                  <td>{email.para}</td>
                  <td>
                    <Link href={`/dev/emails/${email.id}`}>{email.assunto}</Link>
                  </td>
                  <td>
                    <code>{email.template}</code>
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

import type { Metadata } from 'next';
import Link from 'next/link';
import { listarEmails } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { formatarDataHora } from '@/lib/formato.ts';

export const metadata: Metadata = { title: 'Caixa de saída de desenvolvimento' };

export default async function PaginaEmails() {
  const emails = listarEmails(await bancoDaRequisicao());

  return (
    <>
      <h1>Caixa de saída de desenvolvimento</h1>
      <p className="suave">
        Todo e-mail transacional do app é gravado aqui em vez de ser enviado. Nenhuma mensagem sai
        deste ambiente.
      </p>
      {emails.length === 0 ? (
        <p>Nenhum e-mail na caixa de saída.</p>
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

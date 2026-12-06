import Link from 'next/link';
import { notFound } from 'next/navigation';
import { obterEmail } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { formatarDataHora } from '@/lib/formato.ts';
import { Mail } from 'lucide-react';

export default async function PaginaEmail({ params }: PageProps<'/dev/emails/[id]'>) {
  const { id } = await params;
  const numero = Number(id);
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(numero)) notFound();
  const email = obterEmail(await bancoDaRequisicao(), numero);
  if (!email) notFound();

  return (
    <>
      <p>
        <Link href="/dev/emails">← Caixa de saída de desenvolvimento</Link>
      </p>
      <h1>{email.assunto}</h1>
      <dl className="dados dados--cartao">
        <div>
          <dt>Para</dt>
          <dd>{email.para}</dd>
        </div>
        <div>
          <dt>Template</dt>
          <dd>
            <code className="mono">{email.template}</code>
          </dd>
        </div>
        <div>
          <dt>Gravado em</dt>
          <dd className="mono">{formatarDataHora(email.criadoEm)}</dd>
        </div>
      </dl>
      <h2>HTML</h2>
      <p className="selo-previa">
        <Mail size="1rem" strokeWidth={2} aria-hidden="true" focusable="false" />
        Prévia de desenvolvimento: nenhuma mensagem real foi enviada.
      </p>
      {/* sandbox vazio: o HTML do e-mail não roda script nem navega. */}
      <iframe className="previa-email" title={`Prévia: ${email.assunto}`} sandbox="" srcDoc={email.html} />
      <h2>Texto</h2>
      <pre className="texto-puro">{email.texto}</pre>
    </>
  );
}

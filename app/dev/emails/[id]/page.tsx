import Link from 'next/link';
import { notFound } from 'next/navigation';
import { obterEmail } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { formatarDataHora } from '@/lib/formato.ts';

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
      <dl className="dados">
        <dt>Para</dt>
        <dd>{email.para}</dd>
        <dt>Template</dt>
        <dd>
          <code>{email.template}</code>
        </dd>
        <dt>Gravado em</dt>
        <dd>{formatarDataHora(email.criadoEm)}</dd>
      </dl>
      <h2>HTML</h2>
      {/* sandbox vazio: o HTML do e-mail não roda script nem navega. */}
      <iframe className="previa-email" title={`Prévia: ${email.assunto}`} sandbox="" srcDoc={email.html} />
      <h2>Texto</h2>
      <pre className="texto-puro">{email.texto}</pre>
    </>
  );
}

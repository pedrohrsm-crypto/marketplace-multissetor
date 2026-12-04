// F8: destino das escritas recusadas no modo demo. Fora dele, a página não existe (404).
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { MENSAGEM_DEMO, modoDemo, URL_README_COMO_RODAR } from '@/lib/demo.ts';

export const metadata: Metadata = { title: 'Demonstração somente leitura' };

export default async function PaginaDemoSomenteLeitura() {
  // Decide na requisição (o modo vem do ambiente do servidor, não do build).
  await connection();
  if (!modoDemo()) notFound();
  return (
    <section className="demo-recusa" aria-labelledby="titulo-demo">
      <h1 id="titulo-demo">Demonstração somente leitura</h1>
      <p role="alert" className="alerta">
        {MENSAGEM_DEMO}.
      </p>
      <p>
        Nesta versão online dá para navegar por todas as telas, trocar de perfil e ver a caixa de e-mails
        do seed, mas nada é gravado: criar anúncio, aprovar, mudar taxa, comprar, pagar, reservar e
        bloquear datas ficam para a versão local.
      </p>
      <p>
        <a href={URL_README_COMO_RODAR}>Como rodar localmente (README)</a> · <Link href="/">Voltar ao início</Link>
      </p>
    </section>
  );
}

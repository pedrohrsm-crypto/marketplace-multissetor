import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Cabecalho } from '@/components/Cabecalho';
import { fonteCorpo, fonteMono, fonteTitulo } from '@/app/fonts/fontes';
import { modoDemo, URL_README_COMO_RODAR } from '@/lib/demo.ts';
import './globals.css';

export const metadata: Metadata = {
  title: {
    default: 'Marketplace Multissetor',
    template: '%s · Marketplace Multissetor',
  },
  description:
    'Demonstração de marketplace com três setores: comida, serviços e aluguel por temporada.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`${fonteTitulo.variable} ${fonteCorpo.variable} ${fonteMono.variable}`}>
      <body>
        {modoDemo() ? (
          <p className="faixa-demo" data-testid="faixa-demo">
            <strong>Demonstração somente leitura · dados fictícios</strong>{' '}
            <a href={URL_README_COMO_RODAR}>Rodar localmente</a>
          </p>
        ) : (
          <p className="aviso">
            Ambiente de demonstração: perfis fictícios, pagamentos simulados e nenhum e-mail real.
          </p>
        )}
        <Cabecalho />
        <main className="conteudo">{children}</main>
      </body>
    </html>
  );
}

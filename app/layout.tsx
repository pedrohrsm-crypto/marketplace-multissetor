import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Cabecalho } from '@/components/Cabecalho';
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
    <html lang="pt-BR">
      <body>
        <p className="aviso">
          Ambiente de demonstração: perfis fictícios, pagamentos simulados e nenhum e-mail real.
        </p>
        <Cabecalho />
        <main className="conteudo">{children}</main>
      </body>
    </html>
  );
}

import type { ReactNode } from 'react';
import { CascaPainel } from '@/components/CascaPainel';
import { obterSessao } from '@/lib/sessao/index.ts';

/** Casca do painel só para quem é anunciante; os demais caem na checagem de papel da própria página (403). */
export default async function LayoutAnunciante({ children }: { children: ReactNode }) {
  const sessao = await obterSessao();
  if (sessao?.usuario.papel !== 'anunciante') return children;
  return <CascaPainel papel="anunciante">{children}</CascaPainel>;
}

import type { ReactNode } from 'react';
import { CascaPainel } from '@/components/CascaPainel';
import { obterSessao } from '@/lib/sessao/index.ts';

/** Casca da administração só para o administrador; os demais caem na checagem de papel da página (403). */
export default async function LayoutAdmin({ children }: { children: ReactNode }) {
  const sessao = await obterSessao();
  if (sessao?.usuario.papel !== 'admin') return children;
  return <CascaPainel papel="admin">{children}</CascaPainel>;
}

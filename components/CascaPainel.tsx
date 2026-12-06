import type { ReactNode } from 'react';
import { GavetaNavegacao } from './GavetaNavegacao';
import { NavPainel, type PapelPainel } from './NavPainel';

const TITULO: Record<PapelPainel, string> = { anunciante: 'Painel do anunciante', admin: 'Administração' };

/**
 * Casca dos painéis (anunciante e administrador): barra lateral no desktop e gaveta no celular
 * (mesmo padrão de GavetaNavegacao), com o item da rota atual em roxo. Só apresentação.
 */
export function CascaPainel({ papel, children }: { papel: PapelPainel; children: ReactNode }) {
  return (
    <div className="painel">
      <aside className="painel__lateral">
        <p className="painel__titulo">{TITULO[papel]}</p>
        <GavetaNavegacao rotulo="Seções do painel">
          <NavPainel papel={papel} />
        </GavetaNavegacao>
      </aside>
      <div className="painel__conteudo">{children}</div>
    </div>
  );
}

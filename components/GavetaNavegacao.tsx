'use client';

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Gaveta da navegação no celular: botão com `aria-expanded`, foco no primeiro item ao abrir,
 * Esc fecha e devolve o foco ao botão, seguir um link fecha. Na largura de desktop o botão some
 * e o conteúdo fica sempre à vista (regras em globals.css, seção Cabeçalho).
 */
export function GavetaNavegacao({ children }: { children: ReactNode }) {
  const [aberta, setAberta] = useState(false);
  const id = useId();
  const botao = useRef<HTMLButtonElement>(null);
  const gaveta = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberta) return;
    gaveta.current?.querySelector<HTMLElement>(FOCAVEIS)?.focus();
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key !== 'Escape') return;
      setAberta(false);
      botao.current?.focus();
    }
    document.addEventListener('keydown', aoTeclar);
    return () => document.removeEventListener('keydown', aoTeclar);
  }, [aberta]);

  function aoClicarNaGaveta(evento: MouseEvent<HTMLDivElement>) {
    if ((evento.target as HTMLElement).closest('a')) setAberta(false);
  }

  return (
    <>
      <button
        ref={botao}
        type="button"
        className="botao botao--secundario gaveta__botao"
        aria-expanded={aberta}
        aria-controls={id}
        onClick={() => setAberta((valor) => !valor)}
      >
        {aberta ? (
          <X size={20} strokeWidth={2} aria-hidden="true" focusable="false" />
        ) : (
          <Menu size={20} strokeWidth={2} aria-hidden="true" focusable="false" />
        )}
        Menu
      </button>
      {/* O clique só fecha a gaveta quando atinge um link; o teclado já é coberto pelo próprio link. */}
      <div ref={gaveta} id={id} className="gaveta" data-aberta={aberta ? 'true' : 'false'} onClick={aoClicarNaGaveta}>
        {children}
      </div>
    </>
  );
}

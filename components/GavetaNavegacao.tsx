'use client';

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';

const FOCAVEIS = 'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

/**
 * Gaveta da navegação no celular: botão com `aria-expanded`, foco no primeiro item ao abrir,
 * Esc fecha e devolve o foco ao botão; seguir um link, enviar um formulário (Sair) ou mudar de rota
 * (inclusive voltar/avançar do histórico) fecha. Na largura de desktop o botão some
 * e o conteúdo fica sempre à vista (regras em globals.css, seção Cabeçalho). `rotulo` nomeia o botão
 * quando há mais de uma gaveta na página (a do painel usa "Seções do painel").
 */
export function GavetaNavegacao({ children, rotulo = 'Menu' }: { children: ReactNode; rotulo?: string }) {
  const [aberta, setAberta] = useState(false);
  const id = useId();
  const botao = useRef<HTMLButtonElement>(null);
  const gaveta = useRef<HTMLDivElement>(null);
  // O layout raiz não desmonta entre rotas: a gaveta fecha quando o caminho muda.
  const rota = usePathname();
  const [rotaVista, setRotaVista] = useState(rota);
  if (rota !== rotaVista) {
    setRotaVista(rota);
    setAberta(false);
  }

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
    // Clique com modificador abre outra aba: a gaveta desta continua como está.
    if (evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey || evento.button !== 0) return;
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
          <X size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" />
        ) : (
          <Menu size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" />
        )}
        {rotulo}
      </button>
      {/* O clique só fecha a gaveta quando atinge um link (o Enter num link também dispara click). */}
      <div
        ref={gaveta}
        id={id}
        className="gaveta"
        data-aberta={aberta ? 'true' : 'false'}
        onClick={aoClicarNaGaveta}
        onSubmit={() => setAberta(false)}
      >
        {children}
      </div>
    </>
  );
}

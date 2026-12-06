import type { SlugSetor } from '@/lib/db/consultas.ts';

/**
 * Ilustração plana de cada setor (guia visual: etiquetas, recibos e calendários nas cores do setor).
 * É decorativa: quem lê já tem o rótulo da pílula. As cores vêm de tokens (via `currentColor` e
 * das classes `ilustracao__*`), então acompanham o tema claro e o escuro.
 */
export function IlustracaoSetor({ setor }: { setor: SlugSetor }) {
  return (
    <svg
      className={`ilustracao ilustracao--${setor}`}
      viewBox="0 0 160 96"
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
      focusable="false"
    >
      {setor === 'comida' ? (
        <>
          {/* Etiqueta de preço com furo */}
          <path className="ilustracao__forma" d="M44 22h52l24 26-24 26H44a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8Z" />
          <circle className="ilustracao__furo" cx="52" cy="48" r="5" />
          <rect className="ilustracao__traco" x="64" y="40" width="30" height="5" rx="2.5" />
          <rect className="ilustracao__traco" x="64" y="51" width="20" height="5" rx="2.5" />
        </>
      ) : null}
      {setor === 'servicos' ? (
        <>
          {/* Recibo com borda serrilhada */}
          <path
            className="ilustracao__forma"
            d="M52 10h56a4 4 0 0 1 4 4v72l-8-5-8 5-8-5-8 5-8-5-8 5-8-5-8 5V14a4 4 0 0 1 4-4Z"
          />
          <rect className="ilustracao__traco" x="62" y="24" width="36" height="5" rx="2.5" />
          <rect className="ilustracao__traco" x="62" y="37" width="24" height="5" rx="2.5" />
          <rect className="ilustracao__traco" x="62" y="50" width="30" height="5" rx="2.5" />
          <rect className="ilustracao__destaque" x="62" y="63" width="36" height="6" rx="3" />
        </>
      ) : null}
      {setor === 'aluguel' ? (
        <>
          {/* Calendário com dias marcados */}
          <rect className="ilustracao__forma" x="36" y="18" width="88" height="66" rx="10" />
          <rect className="ilustracao__destaque" x="36" y="18" width="88" height="16" rx="8" />
          <rect className="ilustracao__furo" x="54" y="12" width="6" height="14" rx="3" />
          <rect className="ilustracao__furo" x="100" y="12" width="6" height="14" rx="3" />
          {[0, 1, 2, 3].map((coluna) =>
            [0, 1].map((linha) => (
              <rect
                key={`${coluna}-${linha}`}
                className={coluna + linha * 4 === 2 || coluna + linha * 4 === 3 ? 'ilustracao__destaque' : 'ilustracao__traco'}
                x={46 + coluna * 20}
                y={44 + linha * 18}
                width="14"
                height="10"
                rx="3"
              />
            )),
          )}
        </>
      ) : null}
    </svg>
  );
}

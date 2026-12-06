import { useId, type ReactNode } from 'react';
import { CircleAlert, Tag } from 'lucide-react';

type Props = {
  tipo?: 'vazio' | 'erro';
  titulo: string;
  /** Nível do título dentro da página (padrão h2). */
  nivel?: 1 | 2;
  /** Frase curta. */
  children?: ReactNode;
  /** Uma ação (link ou botão). */
  acao?: ReactNode;
};

/** Estado vazio ou de erro genérico: ícone de etiqueta (ou alerta), frase curta e uma ação. */
export function Estado({ tipo = 'vazio', titulo, nivel = 2, children, acao }: Props) {
  const idTitulo = useId();
  const Icone = tipo === 'erro' ? CircleAlert : Tag;
  const Titulo = nivel === 1 ? 'h1' : 'h2';
  return (
    <section className={`estado estado--${tipo}`} aria-labelledby={idTitulo}>
      <span className="estado__icone">
        <Icone size="1.5rem" strokeWidth={2} aria-hidden="true" focusable="false" />
      </span>
      <Titulo id={idTitulo}>{titulo}</Titulo>
      {children}
      {acao ? <div className="estado__acoes">{acao}</div> : null}
    </section>
  );
}

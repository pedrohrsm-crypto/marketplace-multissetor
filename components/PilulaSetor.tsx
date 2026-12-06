import Link from 'next/link';
import { House, Utensils, Wrench, type LucideIcon } from 'lucide-react';
import type { SlugSetor } from '@/lib/db/consultas.ts';

/** Ícone fixo de cada setor (guia visual): a cor do setor nunca aparece sem ele e sem o rótulo. */
export const ICONE_SETOR: Record<SlugSetor, LucideIcon> = {
  comida: Utensils,
  servicos: Wrench,
  aluguel: House,
};

type Props = {
  setor: SlugSetor;
  /** Nome do setor como vem do banco. */
  rotulo: string;
  /** Com `href`, a pílula vira link (alvo de 44 px); sem, é só etiqueta. */
  href?: string;
  atual?: boolean;
};

/** Pílula de setor: etiqueta de preço com furo, ícone e rótulo. Único lugar que desenha a pílula. */
export function PilulaSetor({ setor, rotulo, href, atual }: Props) {
  const Icone = ICONE_SETOR[setor];
  const classe = `pilula-setor pilula-setor--${setor}`;
  const conteudo = (
    <>
      <Icone size="1rem" strokeWidth={2} aria-hidden="true" focusable="false" />
      <span>{rotulo}</span>
    </>
  );
  if (href) {
    return (
      <Link href={href} className={classe} aria-current={atual ? 'page' : undefined}>
        {conteudo}
      </Link>
    );
  }
  return <span className={classe}>{conteudo}</span>;
}

import { Check, Clock, X, type LucideIcon } from 'lucide-react';
import type { StatusAnuncio } from '@/lib/dominio/anuncios.ts';
import type { StatusPedido } from '@/lib/dominio/pedidos.ts';

export type StatusChip = StatusAnuncio | StatusPedido;

/** Rótulo e ícone de cada status. Nunca só cor: sempre ícone + palavra. Único mapa de rótulos de status. */
const CHIPS: Record<StatusChip, { rotulo: string; Icone: LucideIcon }> = {
  pendente: { rotulo: 'Pendente', Icone: Clock },
  aprovado: { rotulo: 'Aprovado', Icone: Check },
  rejeitado: { rotulo: 'Rejeitado', Icone: X },
  aguardando_pagamento: { rotulo: 'Aguardando pagamento', Icone: Clock },
  pago: { rotulo: 'Pago', Icone: Check },
  cancelado: { rotulo: 'Cancelado', Icone: X },
  expirado: { rotulo: 'Expirado', Icone: X },
};

/** Rótulo de cada status (anúncio e pedido) para quem precisa da palavra fora do chip; o painel do
 *  anunciante (V4) troca o mapa local dele por este. */
export const ROTULO_STATUS = Object.fromEntries(
  Object.entries(CHIPS).map(([status, { rotulo }]) => [status, rotulo]),
) as Record<StatusChip, string>;

type Props = {
  status: StatusChip;
  /** Troca a palavra padrão (ex.: "Pendente de aprovação"); o ícone e o tom continuam os do status. */
  rotulo?: string;
  testId?: string;
};

/** Chip de status: neutro com relógio (pendente), erro com ✕ (rejeitado/cancelado), ✓ (aprovado/pago). */
export function ChipStatus({ status, rotulo, testId }: Props) {
  const { rotulo: padrao, Icone } = CHIPS[status];
  return (
    <span className={`etiqueta etiqueta--${status}`} data-testid={testId}>
      <Icone size="1rem" strokeWidth={2} aria-hidden="true" focusable="false" />
      {rotulo ?? padrao}
    </span>
  );
}

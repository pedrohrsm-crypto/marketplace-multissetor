import type { StatusAnuncio } from '@/lib/dominio/anuncios.ts';
import { ChipStatus } from './ChipStatus';

/** Status do anúncio. O visual (ícone + palavra) mora em ChipStatus. */
export function EtiquetaStatus({ status }: { status: StatusAnuncio }) {
  return <ChipStatus status={status} />;
}

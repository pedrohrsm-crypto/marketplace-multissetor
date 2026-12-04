import type { StatusAnuncio } from '@/lib/dominio/anuncios.ts';

const rotulos: Record<StatusAnuncio, string> = {
  pendente: 'Pendente',
  aprovado: 'Aprovado',
  rejeitado: 'Rejeitado',
};

export function EtiquetaStatus({ status }: { status: StatusAnuncio }) {
  return <span className={`etiqueta etiqueta--${status}`}>{rotulos[status]}</span>;
}

import { formatarCentavos } from '@/lib/formato.ts';

type Props = {
  centavos: number;
  /** `total`: 1,5rem (checkout); `display`: 3rem (valor líquido do painel). */
  tamanho?: 'linha' | 'total' | 'display';
};

/** Valor em reais na monoespaçada com algarismos tabulares. Em tabela, use na célula `.num` (à direita). */
export function Dinheiro({ centavos, tamanho = 'linha' }: Props) {
  const classe = tamanho === 'linha' ? 'dinheiro' : `dinheiro dinheiro--${tamanho}`;
  return <span className={classe}>{formatarCentavos(centavos)}</span>;
}

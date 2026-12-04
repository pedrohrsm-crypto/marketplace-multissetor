// F8 · Guarda de escrita do modo demo para Server Functions (usa o `redirect` do Next).
// A decisão "está no modo demo?" é de lib/demo.ts; aqui só se aplica.
import { redirect } from 'next/navigation';
import { modoDemo, ROTA_AVISO_DEMO } from './demo.ts';

/**
 * Primeira linha de toda Server Function que grava. No modo demo interrompe com redirect para a
 * página de aviso, sem ler o formulário nem tocar no banco; fora dele não faz nada.
 */
export function recusarEscritaNaDemo(): void {
  if (modoDemo()) redirect(ROTA_AVISO_DEMO);
}

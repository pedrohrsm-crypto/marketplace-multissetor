// F8 · Modo demonstração somente leitura (`DEMO_SOMENTE_LEITURA=1`), para publicar as telas num
// host de sistema de arquivos só leitura. A regra mora AQUI: quem grava chama
// `recusarEscritaNaDemo()` antes de tudo; o banco da demo (lib/db/demo.ts) é montado em memória
// a partir das migrations e do seed e fica com `PRAGMA query_only = ON` (segunda barreira).
import { redirect } from 'next/navigation';

/** Liga o modo demo. Só o valor exato "1" liga: um valor digitado errado não abre escrita por engano. */
export function modoDemo(): boolean {
  return process.env.DEMO_SOMENTE_LEITURA?.trim() === '1';
}

/** Página que explica a recusa (com link para rodar localmente). */
export const ROTA_AVISO_DEMO = '/demo-somente-leitura';

export const MENSAGEM_DEMO =
  'Demonstração somente leitura — rode localmente para testar o fluxo completo';

export const URL_README_COMO_RODAR =
  'https://github.com/pedrohrsm-crypto/marketplace-multissetor#como-rodar';

/**
 * Guarda de toda Server Function que grava. No modo demo interrompe com redirect para a página
 * de aviso, sem ler o formulário nem tocar no banco; fora dele não faz nada.
 */
export function recusarEscritaNaDemo(): void {
  if (modoDemo()) redirect(ROTA_AVISO_DEMO);
}

/** Resposta dos Route Handlers que gravam (webhook): 403 no modo demo, `null` fora dele. */
export function respostaRecusaDemo(): Response | null {
  if (!modoDemo()) return null;
  return Response.json({ erro: 'demonstracao_somente_leitura', mensagem: MENSAGEM_DEMO }, { status: 403 });
}

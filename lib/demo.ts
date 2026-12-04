// F8 · Modo demonstração somente leitura (`DEMO_SOMENTE_LEITURA=1`), para publicar as telas num
// host de sistema de arquivos só leitura. A regra "está no modo demo?" mora AQUI, sem dependência do
// Next (lib/sessao/assinatura.ts e lib/pagamentos/index.ts a usam e rodam no Node puro).
// A guarda das Server Functions, que precisa do `redirect` do Next, fica em lib/demo-guarda.ts.
// O banco da demo (lib/db/demo.ts) é montado em memória e fica com `PRAGMA query_only = ON`.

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

/** Resposta dos Route Handlers que gravam (webhook): 403 no modo demo, `null` fora dele. */
export function respostaRecusaDemo(): Response | null {
  if (!modoDemo()) return null;
  return Response.json({ erro: 'demonstracao_somente_leitura', mensagem: MENSAGEM_DEMO }, { status: 403 });
}

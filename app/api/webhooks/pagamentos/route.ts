// Webhook de pagamento: o mesmo para o modo sandbox (provedor real em teste) e o simulado.
// Toda a regra mora em lib/pagamentos/webhook.ts; aqui só se monta as dependências.
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { obterProvedor, segredoWebhook } from '@/lib/pagamentos/index.ts';
import { tratarWebhook } from '@/lib/pagamentos/webhook.ts';

export async function POST(requisicao: Request): Promise<Response> {
  let dependencias;
  try {
    const db = await bancoDaRequisicao();
    dependencias = { db, provedor: obterProvedor(db), segredo: segredoWebhook() };
  } catch (erro) {
    // Banco indisponível ou configuração ausente: 500 para o provedor reenviar depois.
    console.error('webhook de pagamento: falha ao preparar', erro);
    return Response.json({ erro: 'indisponível' }, { status: 500 });
  }
  return tratarWebhook(requisicao, dependencias);
}

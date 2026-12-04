// Assinatura do webhook de pagamento (PLANEJAMENTO §8): cabeçalho `x-signature: ts=<ts>,v1=<hex>`,
// v1 = HMAC-SHA256 (hex) do manifesto `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`.
// O modo simulado assina no MESMO formato, então os dois modos passam pela mesma verificação.
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Janela anti-replay: aviso com `ts` mais de 5 minutos longe do relógio é recusado. */
export const JANELA_WEBHOOK_MS = 5 * 60 * 1000;

/** `data.id` alfanumérico entra no manifesto em minúsculas (ids numéricos não mudam). */
export function normalizarDataId(dataId: string): string {
  return /^[a-z0-9_-]+$/i.test(dataId) ? dataId.toLowerCase() : dataId;
}

export function montarManifesto(dataId: string, requestId: string, ts: string): string {
  return `id:${normalizarDataId(dataId)};request-id:${requestId};ts:${ts};`;
}

function hmacHex(segredo: string, manifesto: string): string {
  return createHmac('sha256', segredo).update(manifesto, 'utf8').digest('hex');
}

/** Valor do cabeçalho `x-signature` para um aviso (usado pelo modo simulado e pelos testes). */
export function assinarWebhook(dados: { dataId: string; requestId: string; ts: string; segredo: string }): string {
  const v1 = hmacHex(dados.segredo, montarManifesto(dados.dataId, dados.requestId, dados.ts));
  return `ts=${dados.ts},v1=${v1}`;
}

export type ResultadoAssinatura = 'valida' | 'ausente' | 'malformada' | 'invalida' | 'expirada';

function lerCabecalho(cabecalho: string): { ts: string; v1: string } | null {
  const partes = new Map<string, string>();
  for (const parte of cabecalho.split(',')) {
    const igual = parte.indexOf('=');
    if (igual <= 0) return null;
    partes.set(parte.slice(0, igual).trim(), parte.slice(igual + 1).trim());
  }
  const ts = partes.get('ts');
  const v1 = partes.get('v1');
  if (!ts || !v1 || !/^\d{1,16}$/.test(ts) || !/^[0-9a-f]{64}$/i.test(v1)) return null;
  return { ts, v1: v1.toLowerCase() };
}

/** `ts` em segundos (10 dígitos, como no exemplo da doc) ou em milissegundos (13 dígitos). */
function tsEmMs(ts: string): number {
  const numero = Number(ts);
  return numero >= 1e12 ? numero : numero * 1000;
}

/**
 * Confere assinatura (comparação em tempo constante) e janela de tempo.
 * A janela só é avaliada depois da assinatura: `ts` não assinado não diz nada.
 */
export function verificarAssinatura(dados: {
  cabecalho: string | null;
  requestId: string | null;
  dataId: string | null;
  segredo: string;
  agoraMs: number;
  janelaMs?: number;
}): ResultadoAssinatura {
  if (!dados.cabecalho || !dados.requestId || !dados.dataId) return 'ausente';
  const lido = lerCabecalho(dados.cabecalho);
  if (!lido) return 'malformada';
  const esperado = Buffer.from(hmacHex(dados.segredo, montarManifesto(dados.dataId, dados.requestId, lido.ts)), 'hex');
  const recebido = Buffer.from(lido.v1, 'hex');
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return 'invalida';
  if (Math.abs(dados.agoraMs - tsEmMs(lido.ts)) > (dados.janelaMs ?? JANELA_WEBHOOK_MS)) return 'expirada';
  return 'valida';
}

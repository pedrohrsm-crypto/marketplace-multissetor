// Escolha do modo de pagamento pelo ambiente. Sem nenhuma variável: modo simulado.
import { randomBytes } from 'node:crypto';
import type { Banco } from '../db/index.ts';
import { modoDemo } from '../demo.ts';
import { criarProvedorMercadoPago } from './mercadopago.ts';
import { criarProvedorSimulado } from './simulado.ts';
import type { NomeProvedor, ProvedorPagamento } from './tipos.ts';

export function modoPagamentos(): NomeProvedor {
  // F8: a demo pública só paga no modo simulado; PAGAMENTOS_MODO e MP_ACCESS_TOKEN são ignorados.
  if (modoDemo()) return 'simulado';
  const modo = process.env.PAGAMENTOS_MODO?.trim() || 'simulado';
  if (modo !== 'simulado' && modo !== 'mercadopago') {
    throw new Error(`PAGAMENTOS_MODO="${modo}" inválido: use "simulado" ou "mercadopago".`);
  }
  return modo;
}

const TAMANHO_MINIMO_SEGREDO = 16;
const globalComSegredo = globalThis as typeof globalThis & { __segredoWebhookSimulado?: string };

/**
 * Segredo do webhook. No modo mercadopago é obrigatório (vem do painel do provedor).
 * No simulado, sem `MP_WEBHOOK_SECRET`, o processo gera um aleatório: quem assina e quem confere
 * é o próprio app, e ninguém de fora consegue forjar um aviso.
 */
export function segredoWebhook(): string {
  const segredo = process.env.MP_WEBHOOK_SECRET?.trim();
  if (segredo) {
    if (segredo.length < TAMANHO_MINIMO_SEGREDO) {
      throw new Error(`MP_WEBHOOK_SECRET precisa de pelo menos ${TAMANHO_MINIMO_SEGREDO} caracteres.`);
    }
    return segredo;
  }
  if (modoPagamentos() === 'mercadopago') {
    throw new Error('MP_WEBHOOK_SECRET é obrigatório no modo mercadopago (veja .env.example).');
  }
  globalComSegredo.__segredoWebhookSimulado ??= randomBytes(32).toString('base64url');
  return globalComSegredo.__segredoWebhookSimulado;
}

export function urlDoApp(): string {
  return (process.env.APP_URL?.trim() || 'http://localhost:3000').replace(/\/+$/, '');
}

export function obterProvedor(db: Banco): ProvedorPagamento {
  if (modoPagamentos() === 'simulado') return criarProvedorSimulado(db);
  const accessToken = process.env.MP_ACCESS_TOKEN?.trim();
  if (!accessToken) throw new Error('MP_ACCESS_TOKEN é obrigatório no modo mercadopago (veja .env.example).');
  if (!accessToken.startsWith('TEST-')) {
    // Portfólio: só credencial de teste. Nada de cobrança real.
    throw new Error('MP_ACCESS_TOKEN precisa ser uma credencial de TESTE (prefixo "TEST-").');
  }
  return criarProvedorMercadoPago({ accessToken, appUrl: urlDoApp() });
}

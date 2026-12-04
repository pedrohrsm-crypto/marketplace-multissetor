import { afterEach, describe, expect, it, vi } from 'vitest';
import { criarPedido, obterPedido } from '../lib/dominio/pedidos.ts';
import { assinarWebhook } from '../lib/pagamentos/assinatura.ts';
import { obterProvedor, segredoWebhook } from '../lib/pagamentos/index.ts';
import { criarProvedorMercadoPago, ErroPrazoPix, normalizarStatus } from '../lib/pagamentos/mercadopago.ts';
import { tratarWebhook } from '../lib/pagamentos/webhook.ts';
import { bancoSemeado } from './ajuda-pedidos.ts';

type Chamada = { url: string; init: RequestInit };

/** `fetch` falso: registra as chamadas e responde pela rota. Nenhuma rede, nenhuma chave real. */
function fetchFalso(rotas: Record<string, (init: RequestInit) => Response>) {
  const chamadas: Chamada[] = [];
  const falso = (async (entrada: string | URL | Request, init: RequestInit = {}) => {
    const url = String(entrada);
    chamadas.push({ url, init });
    const chave = `${init.method ?? 'GET'} ${new URL(url).pathname}`;
    const rota = rotas[chave];
    if (!rota) return new Response('{}', { status: 404 });
    return rota(init);
  }) as typeof fetch;
  return { falso, chamadas };
}

const TOKEN = 'TEST-token-ficticio';
const AGORA = new Date('2026-12-03T12:00:00.000Z');
const agora = () => AGORA;
const PEDIDO = { id: 7, titulo: 'Marmita', valorCentavos: 2890, emailCliente: 'elisa@exemplo.test', expiraEm: '2026-12-03T13:00:00.000Z', chaveIdempotencia: 'pedido-7-pix-tentativa-1' };

afterEach(() => vi.unstubAllEnvs());

describe('provedor sandbox (fetch falso)', () => {
  it('Pix: POST /v1/payments com X-Idempotency-Key, valor em reais e notification_url https', async () => {
    const { falso, chamadas } = fetchFalso({
      'POST /v1/payments': () =>
        Response.json({ id: 5466310457, status: 'pending', point_of_interaction: { transaction_data: { qr_code: '000201', ticket_url: 'https://sandbox.exemplo.test/ticket/1' } } }),
    });
    const provedor = criarProvedorMercadoPago({ accessToken: TOKEN, appUrl: 'https://demo.exemplo.test', fetch: falso, agora });
    const cobranca = await provedor.criarCobranca(PEDIDO, 'pix');
    expect(cobranca).toEqual({ id: '5466310457', redirecionarPara: 'https://sandbox.exemplo.test/ticket/1' });
    const [chamada] = chamadas;
    expect(chamada?.url).toBe('https://api.mercadopago.com/v1/payments');
    const cabecalhos = chamada?.init.headers as Record<string, string>;
    expect(cabecalhos['X-Idempotency-Key']).toBe('pedido-7-pix-tentativa-1');
    expect(cabecalhos.Authorization).toBe(`Bearer ${TOKEN}`);
    expect(JSON.parse(String(chamada?.init.body))).toEqual({
      transaction_amount: 28.9,
      description: 'Marmita',
      payment_method_id: 'pix',
      payer: { email: 'elisa@exemplo.test' },
      external_reference: '7',
      date_of_expiration: '2026-12-03T13:00:00.000Z',
      notification_url: 'https://demo.exemplo.test/api/webhooks/pagamentos',
    });
  });

  it('Cartão: preferência com external_reference e retorno para /pedidos; usa o link de sandbox', async () => {
    const { falso, chamadas } = fetchFalso({
      'POST /checkout/preferences': () =>
        Response.json({ id: 'pref-1', init_point: 'https://prod.exemplo.test/x', sandbox_init_point: 'https://sandbox.exemplo.test/x' }),
    });
    const provedor = criarProvedorMercadoPago({ accessToken: TOKEN, appUrl: 'http://localhost:3000', fetch: falso, agora });
    const cobranca = await provedor.criarCobranca(PEDIDO, 'cartao');
    expect(cobranca.redirecionarPara).toBe('https://sandbox.exemplo.test/x');
    const corpo = JSON.parse(String(chamadas[0]?.init.body));
    expect(corpo).toMatchObject({
      external_reference: '7',
      items: [{ quantity: 1, unit_price: 28.9, currency_id: 'BRL' }],
      back_urls: { success: 'http://localhost:3000/pedidos?pedido=7' },
    });
    // Em http (localhost) não há aviso nem retorno automático: o provedor só aceita https.
    expect(corpo.notification_url).toBeUndefined();
    expect(corpo.auto_return).toBeUndefined();
    // O checkout hospedado vence junto com o pedido.
    expect(corpo).toMatchObject({ expires: true, expiration_date_to: '2026-12-03T13:00:00.000Z' });
  });

  it('Pix com menos de 31 min de prazo não é emitido (o provedor exige no mínimo 30 min)', async () => {
    const { falso, chamadas } = fetchFalso({});
    const provedor = criarProvedorMercadoPago({ accessToken: TOKEN, appUrl: 'https://demo.exemplo.test', fetch: falso, agora });
    await expect(provedor.criarCobranca({ ...PEDIDO, expiraEm: '2026-12-03T12:30:00.000Z' }, 'pix')).rejects.toBeInstanceOf(ErroPrazoPix);
    expect(chamadas).toHaveLength(0);
  });

  it('erro HTTP na criação lança (o checkout mostra erro, não segue com URL vazia)', async () => {
    const { falso } = fetchFalso({ 'POST /v1/payments': () => new Response('{}', { status: 400 }) });
    const provedor = criarProvedorMercadoPago({ accessToken: TOKEN, appUrl: 'https://demo.exemplo.test', fetch: falso, agora });
    await expect(provedor.criarCobranca(PEDIDO, 'pix')).rejects.toThrow(/HTTP 400/);
  });

  it('consulta: normaliza status, converte reais em centavos e recusa id não numérico sem chamar a API', async () => {
    const { falso, chamadas } = fetchFalso({
      'GET /v1/payments/123': () => Response.json({ id: 123, status: 'approved', external_reference: '7', transaction_amount: 28.9, currency_id: 'BRL' }),
    });
    const provedor = criarProvedorMercadoPago({ accessToken: TOKEN, appUrl: 'https://demo.exemplo.test', fetch: falso, agora });
    expect(await provedor.consultarPagamento('123')).toEqual({ id: '123', status: 'aprovado', pedidoId: 7, valorCentavos: 2890 });
    expect(await provedor.consultarPagamento('999')).toBeNull();
    expect(await provedor.consultarPagamento('../users/me')).toBeNull();
    expect(chamadas).toHaveLength(2);
  });

  it('normalizarStatus', () => {
    expect(['approved', 'pending', 'in_process', 'authorized', 'rejected', 'cancelled', 'refunded', 'charged_back', 'x'].map(normalizarStatus)).toEqual([
      'aprovado', 'pendente', 'pendente', 'pendente', 'recusado', 'cancelado', 'cancelado', 'cancelado', 'pendente',
    ]);
  });

  it('webhook no modo sandbox consulta a API antes de mudar o pedido', async () => {
    const { db, elisa, marmita } = bancoSemeado();
    const pedido = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' });
    let statusNaFonte = 'pending';
    const { falso, chamadas } = fetchFalso({
      'GET /v1/payments/555': () => Response.json({ id: 555, status: statusNaFonte, external_reference: String(pedido.id), transaction_amount: 28.9, currency_id: 'BRL' }),
    });
    const provedor = criarProvedorMercadoPago({ accessToken: TOKEN, appUrl: 'https://demo.exemplo.test', fetch: falso, agora });
    const segredo = 'segredo-do-painel-de-teste-0123';
    const avisar = (eventoId: string) => {
      const ts = String(Math.floor(Date.now() / 1000));
      return new Request('https://demo.exemplo.test/api/webhooks/pagamentos?data.id=555&type=payment', {
        method: 'POST',
        headers: { 'x-request-id': `req-${eventoId}`, 'x-signature': assinarWebhook({ dataId: '555', requestId: `req-${eventoId}`, ts, segredo }) },
        body: JSON.stringify({ id: eventoId, type: 'payment', action: 'payment.updated', data: { id: '555' } }),
      });
    };
    expect((await tratarWebhook(avisar('1'), { db, provedor, segredo })).status).toBe(200);
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');
    statusNaFonte = 'approved';
    expect((await tratarWebhook(avisar('2'), { db, provedor, segredo })).status).toBe(200);
    expect(obterPedido(db, pedido.id)?.status).toBe('pago');
    expect(chamadas.map((c) => c.url)).toEqual(['https://api.mercadopago.com/v1/payments/555', 'https://api.mercadopago.com/v1/payments/555']);
  });
});

describe('configuração por ambiente', () => {
  it('sem variável nenhuma: modo simulado e segredo gerado no processo', () => {
    vi.stubEnv('PAGAMENTOS_MODO', '');
    vi.stubEnv('MP_WEBHOOK_SECRET', '');
    const { db } = bancoSemeado();
    expect(obterProvedor(db).nome).toBe('simulado');
    expect(segredoWebhook().length).toBeGreaterThanOrEqual(32);
  });

  it('modo mercadopago exige token de teste e segredo do webhook', () => {
    const { db } = bancoSemeado();
    vi.stubEnv('PAGAMENTOS_MODO', 'mercadopago');
    vi.stubEnv('MP_ACCESS_TOKEN', '');
    vi.stubEnv('MP_WEBHOOK_SECRET', '');
    expect(() => obterProvedor(db)).toThrow(/MP_ACCESS_TOKEN/);
    expect(() => segredoWebhook()).toThrow(/MP_WEBHOOK_SECRET/);
    vi.stubEnv('MP_ACCESS_TOKEN', 'APP_USR-credencial-de-producao');
    expect(() => obterProvedor(db)).toThrow(/TESTE/);
    vi.stubEnv('MP_ACCESS_TOKEN', TOKEN);
    expect(obterProvedor(db).nome).toBe('mercadopago');
  });

  it('modo desconhecido lança', () => {
    vi.stubEnv('PAGAMENTOS_MODO', 'outro');
    const { db } = bancoSemeado();
    expect(() => obterProvedor(db)).toThrow(/inválido/);
  });
});

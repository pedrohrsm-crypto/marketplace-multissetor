import { describe, expect, it, vi } from 'vitest';
import { criarPedido, obterPedido } from '../lib/dominio/pedidos.ts';
import { assinarWebhook, montarManifesto, verificarAssinatura } from '../lib/pagamentos/assinatura.ts';
import { criarProvedorSimulado, decidirCobrancaSimulada } from '../lib/pagamentos/simulado.ts';
import type { ProvedorPagamento } from '../lib/pagamentos/tipos.ts';
import { montarAvisoSimulado, tratarWebhook } from '../lib/pagamentos/webhook.ts';
import { contar } from './ajuda.ts';
import { bancoSemeado } from './ajuda-pedidos.ts';

const SEGREDO = 'segredo-de-teste-do-webhook-0123456789';
const AGORA = new Date('2026-12-03T12:00:00.000Z');

/** Pedido de 1 marmita (2890) com cobrança simulada já decidida. */
async function cenario(decisao: 'aprovado' | 'recusado' | null = 'aprovado') {
  const base = bancoSemeado();
  const pedido = criarPedido(base.db, { anuncioId: base.marmita, clienteId: base.elisa, metodo: 'pix' }, AGORA);
  const provedor = criarProvedorSimulado(base.db);
  const cobranca = await provedor.criarCobranca(
    { id: pedido.id, titulo: pedido.anuncioTitulo, valorCentavos: pedido.subtotalCentavos, emailCliente: 'elisa@exemplo.test', expiraEm: pedido.expiraEm, chaveIdempotencia: 'k' },
    'pix',
  );
  if (decisao) decidirCobrancaSimulada(base.db, cobranca.id, decisao, AGORA);
  return { ...base, pedido, provedor, cobranca };
}

function aviso(pagamentoId: string, opcoes: { segredo?: string; agora?: Date } = {}): Request {
  const segredo = opcoes.segredo ?? SEGREDO;
  return montarAvisoSimulado({
    pagamentoId,
    appUrl: 'http://localhost:3000',
    agora: opcoes.agora ?? AGORA,
    assinar: (dataId, requestId, ts) => assinarWebhook({ dataId, requestId, ts, segredo }),
  });
}

function deps(db: ReturnType<typeof bancoSemeado>['db'], provedor: ProvedorPagamento) {
  return { db, provedor, segredo: SEGREDO, agora: () => AGORA };
}

const eventos = (db: ReturnType<typeof bancoSemeado>['db']) => contar(db, 'SELECT count(*) AS n FROM eventos_webhook');
const emailsDePedido = (db: ReturnType<typeof bancoSemeado>['db']) =>
  contar(db, "SELECT count(*) AS n FROM emails WHERE template IN ('pedido_confirmado', 'nova_venda')");

describe('assinatura do webhook', () => {
  it('manifesto no formato id:<data.id>;request-id:<x-request-id>;ts:<ts>; (data.id alfanumérico em minúsculas)', () => {
    expect(montarManifesto('123456', 'req-1', '1764763200')).toBe('id:123456;request-id:req-1;ts:1764763200;');
    expect(montarManifesto('ABC123', 'req-1', '1')).toBe('id:abc123;request-id:req-1;ts:1;');
  });

  it('confere HMAC-SHA256 conhecido (vetor calculado fora do código)', () => {
    // printf 'id:123456;request-id:req-1;ts:1764763200;' | openssl dgst -sha256 -hmac 'segredo-de-teste-do-webhook-0123456789'
    expect(assinarWebhook({ dataId: '123456', requestId: 'req-1', ts: '1764763200', segredo: SEGREDO })).toBe(
      'ts=1764763200,v1=fa15febcfa4c06eafc96e895de3a989597689f4bf1545db2d72d50fb89d03d87',
    );
  });

  it('janela anti-replay: ts em segundos ou milissegundos', () => {
    const ts = String(AGORA.getTime() / 1000);
    const cabecalho = assinarWebhook({ dataId: '1', requestId: 'r', ts, segredo: SEGREDO });
    const base = { cabecalho, requestId: 'r', dataId: '1', segredo: SEGREDO };
    expect(verificarAssinatura({ ...base, agoraMs: AGORA.getTime() + 4 * 60_000 })).toBe('valida');
    expect(verificarAssinatura({ ...base, agoraMs: AGORA.getTime() + 6 * 60_000 })).toBe('expirada');
    expect(verificarAssinatura({ ...base, agoraMs: AGORA.getTime() - 6 * 60_000 })).toBe('expirada');
    const emMs = assinarWebhook({ dataId: '1', requestId: 'r', ts: String(AGORA.getTime()), segredo: SEGREDO });
    expect(verificarAssinatura({ ...base, cabecalho: emMs, agoraMs: AGORA.getTime() })).toBe('valida');
  });

  it('recusa cabeçalho ausente, malformado ou de outro data.id', () => {
    const cabecalho = assinarWebhook({ dataId: '1', requestId: 'r', ts: '1764763200', segredo: SEGREDO });
    const base = { requestId: 'r', dataId: '1', segredo: SEGREDO, agoraMs: 1764763200_000 };
    expect(verificarAssinatura({ ...base, cabecalho: null })).toBe('ausente');
    expect(verificarAssinatura({ ...base, cabecalho: 'v1=abc' })).toBe('malformada');
    expect(verificarAssinatura({ ...base, cabecalho, dataId: '2' })).toBe('invalida');
    expect(verificarAssinatura({ ...base, cabecalho, requestId: 'outro' })).toBe('invalida');
  });
});

describe('POST /api/webhooks/pagamentos (tratarWebhook)', () => {
  it('assinatura válida + pagamento aprovado na fonte → pedido pago, pagamento gravado, 2 e-mails', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    const resposta = await tratarWebhook(aviso(cobranca.id), deps(db, provedor));
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ desfecho: 'processado' });
    expect(obterPedido(db, pedido.id)).toMatchObject({ status: 'pago', pagoEm: AGORA.toISOString() });
    expect(db.prepare('SELECT provedor, provedor_pagamento_id, status, valor_centavos FROM pagamentos').all()).toEqual([
      { provedor: 'simulado', provedor_pagamento_id: cobranca.id, status: 'aprovado', valor_centavos: 2890 },
    ]);
    expect(emailsDePedido(db)).toBe(2);
  });

  it('assinatura inválida → 401 e nada muda', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    const resposta = await tratarWebhook(aviso(cobranca.id, { segredo: 'outro-segredo-qualquer-0123456789' }), deps(db, provedor));
    expect(resposta.status).toBe(401);
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');
    expect(eventos(db)).toBe(0);
  });

  it('corpo adulterado não paga: o status vem da fonte, não do aviso', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('recusado');
    const original = aviso(cobranca.id);
    const adulterado = new Request(original.url, {
      method: 'POST',
      headers: original.headers,
      body: JSON.stringify({ id: 'ev-x', type: 'payment', data: { id: cobranca.id }, status: 'approved' }),
    });
    const resposta = await tratarWebhook(adulterado, deps(db, provedor));
    expect(resposta.status).toBe(200);
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');
  });

  it('ts fora da janela de 5 min → 401 (replay)', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    const velho = aviso(cobranca.id, { agora: new Date(AGORA.getTime() - 10 * 60_000) });
    const resposta = await tratarWebhook(velho, deps(db, provedor));
    expect(resposta.status).toBe(401);
    expect(await resposta.json()).toEqual({ erro: 'assinatura expirada' });
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');
  });

  it('evento repetido → 200 sem reprocessar (um evento, um par de e-mails)', async () => {
    const { db, provedor, cobranca } = await cenario('aprovado');
    const primeiro = aviso(cobranca.id);
    const repeticao = primeiro.clone();
    const consultar = vi.spyOn(provedor, 'consultarPagamento');
    expect((await tratarWebhook(primeiro, deps(db, provedor))).status).toBe(200);
    const segunda = await tratarWebhook(repeticao, deps(db, provedor));
    expect(segunda.status).toBe(200);
    expect(await segunda.json()).toEqual({ desfecho: 'duplicado' });
    expect(consultar).toHaveBeenCalledTimes(1);
    expect(eventos(db)).toBe(1);
    expect(emailsDePedido(db)).toBe(2);
  });

  it('corrida: 3 cópias do mesmo aviso em paralelo → 1 processado, 2 duplicados, 1 evento, 2 e-mails', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    const original = aviso(cobranca.id);
    const copias = [original.clone(), original.clone(), original];
    // Todas passam pela checagem prévia antes de qualquer gravação (a consulta à fonte é assíncrona);
    // quem decide é a chave única com ON CONFLICT DO NOTHING.
    const respostas = await Promise.all(copias.map((copia) => tratarWebhook(copia, deps(db, provedor))));
    expect(respostas.map((r) => r.status)).toEqual([200, 200, 200]);
    const desfechos = await Promise.all(respostas.map(async (r) => ((await r.json()) as { desfecho: string }).desfecho));
    expect(desfechos.sort()).toEqual(['duplicado', 'duplicado', 'processado']);
    expect(eventos(db)).toBe(1);
    expect(emailsDePedido(db)).toBe(2);
    expect(obterPedido(db, pedido.id)?.status).toBe('pago');
  });

  it('dois avisos diferentes do mesmo pagamento aprovado pagam uma vez só', async () => {
    const { db, provedor, cobranca } = await cenario('aprovado');
    expect((await tratarWebhook(aviso(cobranca.id), deps(db, provedor))).status).toBe(200);
    const segundo = await tratarWebhook(aviso(cobranca.id), deps(db, provedor));
    expect(await segundo.json()).toEqual({ desfecho: 'ja_pago' });
    expect(eventos(db)).toBe(2);
    expect(emailsDePedido(db)).toBe(2);
    expect(contar(db, 'SELECT count(*) AS n FROM pagamentos')).toBe(1);
  });

  it('falha de banco → 500, nada fica gravado, e o reenvio processa', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    const primeiro = aviso(cobranca.id);
    const reenvio = primeiro.clone();
    db.exec("CREATE TRIGGER disco_cheio BEFORE INSERT ON pagamentos BEGIN SELECT RAISE(ABORT, 'disco cheio'); END;");
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resposta = await tratarWebhook(primeiro, deps(db, provedor));
    erro.mockRestore();
    expect(resposta.status).toBe(500);
    expect(eventos(db)).toBe(0);
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');

    db.exec('DROP TRIGGER disco_cheio');
    expect((await tratarWebhook(reenvio, deps(db, provedor))).status).toBe(200);
    expect(obterPedido(db, pedido.id)?.status).toBe('pago');
  });

  it('falha na consulta à fonte → 500 (o provedor reenvia)', async () => {
    const { db, provedor, cobranca } = await cenario('aprovado');
    const quebrado: ProvedorPagamento = { ...provedor, nome: 'simulado', consultarPagamento: async () => { throw new Error('rede'); } };
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resposta = await tratarWebhook(aviso(cobranca.id), deps(db, quebrado));
    erro.mockRestore();
    expect(resposta.status).toBe(500);
    expect(eventos(db)).toBe(0);
  });

  it('pagamento recusado: grava o pagamento e o pedido segue aguardando', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('recusado');
    expect((await tratarWebhook(aviso(cobranca.id), deps(db, provedor))).status).toBe(200);
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');
    expect(db.prepare('SELECT status FROM pagamentos').get()?.status).toBe('recusado');
    expect(emailsDePedido(db)).toBe(0);
  });

  it('valor divergente do pedido não paga', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    const divergente: ProvedorPagamento = {
      ...provedor,
      nome: 'simulado',
      consultarPagamento: async (id) => ({ id, status: 'aprovado', pedidoId: pedido.id, valorCentavos: 1 }),
    };
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resposta = await tratarWebhook(aviso(cobranca.id), deps(db, divergente));
    erro.mockRestore();
    expect(await resposta.json()).toEqual({ desfecho: 'valor_divergente' });
    expect(obterPedido(db, pedido.id)?.status).toBe('aguardando_pagamento');
  });

  it('JSON inválido → 400; data.id do corpo diferente do assinado → 400', async () => {
    const { db, provedor, cobranca } = await cenario('aprovado');
    const original = aviso(cobranca.id);
    const quebrado = new Request(original.url, { method: 'POST', headers: original.headers, body: '{' });
    expect((await tratarWebhook(quebrado, deps(db, provedor))).status).toBe(400);
    const outro = new Request(original.url, {
      method: 'POST',
      headers: original.headers,
      body: JSON.stringify({ id: 'ev', type: 'payment', data: { id: 'sim_outro' } }),
    });
    expect((await tratarWebhook(outro, deps(db, provedor))).status).toBe(400);
  });

  it('pagamento que a fonte ainda não conhece → 404 sem registrar; o reenvio processa', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    let conhece = false;
    const atrasado: ProvedorPagamento = {
      ...provedor,
      nome: 'simulado',
      consultarPagamento: async (id) => (conhece ? provedor.consultarPagamento(id) : null),
    };
    const primeiro = aviso(cobranca.id);
    const reenvio = primeiro.clone();
    expect((await tratarWebhook(primeiro, deps(db, atrasado))).status).toBe(404);
    expect(eventos(db)).toBe(0);
    conhece = true;
    expect((await tratarWebhook(reenvio, deps(db, atrasado))).status).toBe(200);
    expect(obterPedido(db, pedido.id)?.status).toBe('pago');
  });

  it('pagamento aprovado de pedido cancelado: grava o pagamento, não reabre o pedido', async () => {
    const { db, pedido, provedor, cobranca } = await cenario('aprovado');
    db.prepare("UPDATE pedidos SET status = 'cancelado' WHERE id = ?").run(pedido.id);
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resposta = await tratarWebhook(aviso(cobranca.id), deps(db, provedor));
    erro.mockRestore();
    expect(await resposta.json()).toEqual({ desfecho: 'pedido_encerrado' });
    expect(obterPedido(db, pedido.id)?.status).toBe('cancelado');
    expect(db.prepare('SELECT status FROM pagamentos').get()?.status).toBe('aprovado');
    expect(emailsDePedido(db)).toBe(0);
  });

  it('pagamento já ligado a outro pedido → 200 "pedido_divergente", sem 500 em laço', async () => {
    const base = await cenario('aprovado');
    const outro = criarPedido(base.db, { anuncioId: base.marmita, clienteId: base.elisa, metodo: 'pix' }, AGORA);
    base.db
      .prepare("INSERT INTO pagamentos (pedido_id, provedor, provedor_pagamento_id, status, valor_centavos) VALUES (?, 'simulado', ?, 'pendente', 2890)")
      .run(outro.id, base.cobranca.id);
    const erro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const resposta = await tratarWebhook(aviso(base.cobranca.id), deps(base.db, base.provedor));
    erro.mockRestore();
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toEqual({ desfecho: 'pedido_divergente' });
    expect(obterPedido(base.db, base.pedido.id)?.status).toBe('aguardando_pagamento');
  });
});

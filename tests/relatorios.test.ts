import { describe, expect, it } from 'vitest';
import { aceitaPagamento, criarPedido, marcarPedidoPago, obterPedido, transicionarPedido } from '../lib/dominio/pedidos.ts';
import { atualizarTaxaSetor } from '../lib/dominio/taxa.ts';
import {
  intervaloDoMes,
  lerFiltroPedido,
  listarPedidosRecebidos,
  resumoMensal,
} from '../lib/dominio/relatorios.ts';
import { bancoSemeado } from './ajuda-pedidos.ts';

const AGORA = new Date('2026-12-04T15:00:00.000Z');

function pedidoPago(
  ctx: ReturnType<typeof bancoSemeado>,
  anuncioId: number,
  quantidade: number,
  quando: Date = AGORA,
) {
  const pedido = criarPedido(ctx.db, { anuncioId, clienteId: ctx.elisa, metodo: 'pix', quantidade }, quando);
  return marcarPedidoPago(ctx.db, pedido.id, quando);
}

describe('resumoMensal', () => {
  it('soma bruto, taxa e líquido gravados nos pedidos pagos do mês', () => {
    const ctx = bancoSemeado();
    pedidoPago(ctx, ctx.marmita, 3); // 8670 · taxa 1040 (12%) · líquido 7630
    pedidoPago(ctx, ctx.marmita, 1); // 2890 · taxa 347 · líquido 2543
    expect(resumoMensal(ctx.db, ctx.bruno, AGORA)).toEqual({
      mes: '2026-12',
      vendasPagas: 2,
      brutoCentavos: 11560,
      taxaCentavos: 1387,
      liquidoCentavos: 10173,
      aConciliar: 0,
    });
  });

  it('mudar a taxa do setor depois NÃO altera o líquido de pedidos antigos', () => {
    const ctx = bancoSemeado();
    pedidoPago(ctx, ctx.marmita, 3);
    const antes = resumoMensal(ctx.db, ctx.bruno, AGORA);
    const admin = Number(ctx.db.prepare("SELECT id FROM usuarios WHERE papel = 'admin'").get()?.id);
    atualizarTaxaSetor(ctx.db, { setor: 'comida', taxaBps: 3000, adminId: admin });
    expect(resumoMensal(ctx.db, ctx.bruno, AGORA)).toEqual(antes);
    // Pedido novo já nasce com a taxa nova (30%): 2890 → taxa 867, líquido 2023.
    pedidoPago(ctx, ctx.marmita, 1);
    const depois = resumoMensal(ctx.db, ctx.bruno, AGORA);
    expect(depois.liquidoCentavos).toBe(antes.liquidoCentavos + 2023);
    expect(depois.taxaCentavos).toBe(antes.taxaCentavos + 867);
  });

  it('só conta pedido pago: aguardando, cancelado e expirado ficam de fora', () => {
    const ctx = bancoSemeado();
    pedidoPago(ctx, ctx.marmita, 1);
    criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    const cancelado = criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    transicionarPedido(ctx.db, cancelado.id, 'cancelado', AGORA);
    const expirado = criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    transicionarPedido(ctx.db, expirado.id, 'expirado', AGORA);
    expect(resumoMensal(ctx.db, ctx.bruno, AGORA)).toMatchObject({ vendasPagas: 1, brutoCentavos: 2890 });
  });

  it('o mês é o de Brasília: pago às 02:59Z do dia 1º ainda é do mês anterior', () => {
    const ctx = bancoSemeado();
    pedidoPago(ctx, ctx.marmita, 1, new Date('2026-12-01T02:59:00.000Z')); // 30/11 23:59 em Brasília
    pedidoPago(ctx, ctx.marmita, 2, new Date('2026-12-01T03:00:00.000Z')); // 01/12 00:00 em Brasília
    expect(resumoMensal(ctx.db, ctx.bruno, AGORA)).toMatchObject({ mes: '2026-12', vendasPagas: 1, brutoCentavos: 5780 });
    expect(resumoMensal(ctx.db, ctx.bruno, new Date('2026-11-20T12:00:00.000Z'))).toMatchObject({
      mes: '2026-11',
      vendasPagas: 1,
      brutoCentavos: 2890,
    });
  });

  it('anunciante só enxerga os próprios totais', () => {
    const ctx = bancoSemeado();
    pedidoPago(ctx, ctx.marmita, 2);
    const carla = Number(ctx.db.prepare("SELECT id FROM usuarios WHERE email = 'carla.servicos@exemplo.test'").get()?.id);
    expect(resumoMensal(ctx.db, carla, AGORA)).toMatchObject({ vendasPagas: 0, brutoCentavos: 0, taxaCentavos: 0, liquidoCentavos: 0 });
    expect(resumoMensal(ctx.db, ctx.bruno, AGORA).vendasPagas).toBe(1);
  });

  it('conta pagamento aprovado em pedido encerrado como "a conciliar", fora dos totais', () => {
    const ctx = bancoSemeado();
    const pedido = criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    transicionarPedido(ctx.db, pedido.id, 'expirado', AGORA);
    ctx.db
      .prepare(
        `INSERT INTO pagamentos (pedido_id, provedor, provedor_pagamento_id, status, valor_centavos)
         VALUES (?, 'simulado', 'sim_a', 'aprovado', 2890)`,
      )
      .run(pedido.id);
    // Pedido encerrado com cobrança só recusada não é "a conciliar".
    const outro = criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    transicionarPedido(ctx.db, outro.id, 'cancelado', AGORA);
    ctx.db
      .prepare(
        `INSERT INTO pagamentos (pedido_id, provedor, provedor_pagamento_id, status, valor_centavos)
         VALUES (?, 'simulado', 'sim_b', 'recusado', 2890)`,
      )
      .run(outro.id);
    expect(resumoMensal(ctx.db, ctx.bruno, AGORA)).toMatchObject({ vendasPagas: 0, brutoCentavos: 0, aConciliar: 1 });
    const { pedidos } = listarPedidosRecebidos(ctx.db, ctx.bruno, 'a_conciliar');
    expect(pedidos.map((p) => p.id)).toEqual([pedido.id]);
    expect(pedidos[0]?.aConciliar).toBe(true);
  });
});

describe('listarPedidosRecebidos', () => {
  it('só traz pedidos dos anúncios do próprio anunciante', () => {
    const ctx = bancoSemeado();
    const venda = pedidoPago(ctx, ctx.marmita, 1);
    pedidoPago(ctx, ctx.montagem, 1); // anúncio da Carla
    const carla = Number(ctx.db.prepare("SELECT id FROM usuarios WHERE email = 'carla.servicos@exemplo.test'").get()?.id);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno).pedidos.map((p) => p.id)).toEqual([venda.id]);
    const deCarla = listarPedidosRecebidos(ctx.db, carla).pedidos;
    expect(deCarla).toHaveLength(1);
    expect(deCarla[0]?.anuncioTitulo).toBe('Montagem de móveis');
    // Quem não tem anúncio não vê nada, nem com o filtro de outro status.
    expect(listarPedidosRecebidos(ctx.db, ctx.elisa).pedidos).toEqual([]);
  });

  it('filtra por status e devolve snapshot de taxa, taxa e líquido do pedido', () => {
    const ctx = bancoSemeado();
    const pago = pedidoPago(ctx, ctx.marmita, 3);
    criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'cartao' }, AGORA);
    const soPagos = listarPedidosRecebidos(ctx.db, ctx.bruno, 'pago', undefined, AGORA).pedidos;
    expect(soPagos).toHaveLength(1);
    expect(soPagos[0]).toMatchObject({
      id: pago.id,
      clienteNome: 'Elisa Cliente',
      quantidade: 3,
      subtotalCentavos: 8670,
      taxaBps: 1200,
      taxaCentavos: 1040,
      liquidoCentavos: 7630,
      status: 'pago',
      aConciliar: false,
    });
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, 'aguardando_pagamento', undefined, AGORA).pedidos).toHaveLength(1);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, null, undefined, AGORA).pedidos).toHaveLength(2);
  });

  it('limita a lista e avisa quando há mais', () => {
    const ctx = bancoSemeado();
    for (let i = 0; i < 4; i++) pedidoPago(ctx, ctx.marmita, 1);
    const resultado = listarPedidosRecebidos(ctx.db, ctx.bruno, null, 3);
    expect(resultado.pedidos).toHaveLength(3);
    expect(resultado.truncado).toBe(true);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, null, 4).truncado).toBe(false);
  });

  it('aluguel traz as datas do pedido', () => {
    const ctx = bancoSemeado();
    const pedido = criarPedido(
      ctx.db,
      { anuncioId: ctx.chale, clienteId: ctx.elisa, metodo: 'pix', dataInicio: '2027-01-10', dataFim: '2027-01-13' },
      AGORA,
    );
    marcarPedidoPago(ctx.db, pedido.id, AGORA);
    const diego = Number(ctx.db.prepare("SELECT id FROM usuarios WHERE email = 'diego.aluguel@exemplo.test'").get()?.id);
    expect(listarPedidosRecebidos(ctx.db, diego).pedidos[0]).toMatchObject({
      dataInicio: '2027-01-10',
      dataFim: '2027-01-13',
      quantidade: 3,
      unidade: 'noite',
    });
  });
});

describe('filtros e intervalo do mês', () => {
  it('lerFiltroPedido aceita só os status conhecidos e "a_conciliar"', () => {
    expect(lerFiltroPedido('pago')).toBe('pago');
    expect(lerFiltroPedido('a_conciliar')).toBe('a_conciliar');
    for (const invalido of ['', 'PAGO', "pago' OR 1=1 --", undefined, ['pago'], 3]) {
      expect(lerFiltroPedido(invalido)).toBeNull();
    }
  });

  it('intervaloDoMes vira o mês à meia-noite de Brasília e cobre dezembro → janeiro', () => {
    expect(intervaloDoMes(new Date('2026-12-04T15:00:00.000Z'))).toEqual({
      mes: '2026-12',
      inicio: '2026-12-01T03:00:00.000Z',
      fim: '2027-01-01T03:00:00.000Z',
    });
    expect(intervaloDoMes(new Date('2027-01-01T02:59:59.000Z')).mes).toBe('2026-12');
    expect(intervaloDoMes(new Date('2027-01-01T03:00:00.000Z')).mes).toBe('2027-01');
  });
});

describe('pedido vencido no painel', () => {
  it('aguardando_pagamento com prazo vencido aparece como expirado, na lista e no filtro', () => {
    const ctx = bancoSemeado();
    const pedido = criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA); // vence 13:00Z... +60 min
    const depois = new Date(AGORA.getTime() + 61 * 60 * 1000);
    const dentroDoPrazo = new Date(AGORA.getTime() + 30 * 60 * 1000);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, null, 50, dentroDoPrazo).pedidos[0]?.status).toBe('aguardando_pagamento');
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, null, 50, depois).pedidos[0]?.status).toBe('expirado');
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, 'expirado', 50, depois).pedidos.map((p) => p.id)).toEqual([pedido.id]);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, 'aguardando_pagamento', 50, depois).pedidos).toEqual([]);
  });

  it('fronteira: com expira_em == agora o painel concorda com aceitaPagamento (vencido)', () => {
    const ctx = bancoSemeado();
    const pedido = criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    const gravado = obterPedido(ctx.db, pedido.id);
    if (!gravado?.expiraEm) throw new Error('pedido sem prazo');
    const noInstante = new Date(gravado.expiraEm);
    const umMsAntes = new Date(noInstante.getTime() - 1);
    for (const instante of [umMsAntes, noInstante]) {
      const painel = listarPedidosRecebidos(ctx.db, ctx.bruno, null, 50, instante).pedidos[0]?.status;
      expect(painel).toBe(aceitaPagamento(gravado, instante) ? 'aguardando_pagamento' : 'expirado');
    }
    expect(aceitaPagamento(gravado, noInstante)).toBe(false);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, 'expirado', 50, noInstante).pedidos).toHaveLength(1);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, 'aguardando_pagamento', 50, umMsAntes).pedidos).toHaveLength(1);
  });

  it('os filtros por prazo recortam depois da derivação, antes do limite', () => {
    const ctx = bancoSemeado();
    // 1 pedido vencido, 3 ainda no prazo (criados depois, logo mais recentes).
    criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, AGORA);
    const depois = new Date(AGORA.getTime() + 61 * 60 * 1000);
    for (let i = 0; i < 3; i++) criarPedido(ctx.db, { anuncioId: ctx.marmita, clienteId: ctx.elisa, metodo: 'pix' }, depois);
    const consulta = new Date(depois.getTime() + 1000);
    expect(listarPedidosRecebidos(ctx.db, ctx.bruno, 'expirado', 2, consulta).pedidos).toHaveLength(1);
    const aguardando = listarPedidosRecebidos(ctx.db, ctx.bruno, 'aguardando_pagamento', 2, consulta);
    expect(aguardando.pedidos).toHaveLength(2);
    expect(aguardando.truncado).toBe(true);
  });
});

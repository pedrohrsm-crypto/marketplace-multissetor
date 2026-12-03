import { describe, expect, it } from 'vitest';
import {
  aceitaPagamento,
  cancelarPedido,
  exigirPedidoPagavel,
  criarPedido,
  ErroPedido,
  expirarPedidosVencidos,
  marcarPedidoPago,
  obterPedido,
  podeTransicionar,
  STATUS_PEDIDO,
  transicionarPedido,
} from '../lib/dominio/pedidos.ts';
import { contar } from './ajuda.ts';
import { bancoSemeado } from './ajuda-pedidos.ts';

const AGORA = new Date('2026-12-03T12:00:00.000Z');

function codigo(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (erro) {
    if (erro instanceof ErroPedido) return erro.codigo;
    throw erro;
  }
  return undefined;
}

describe('criarPedido', () => {
  it('calcula subtotal, faz snapshot da taxa do setor e nasce aguardando pagamento', () => {
    const { db, elisa, marmita } = bancoSemeado();
    const pedido = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix', quantidade: 3 }, AGORA);
    expect(pedido).toMatchObject({
      status: 'aguardando_pagamento',
      quantidade: 3,
      subtotalCentavos: 8670, // 3 × 2890
      taxaBps: 1200,
      taxaCentavos: 1040, // 8670 × 12% = 1040,4
      liquidoCentavos: 7630,
      metodo: 'pix',
      expiraEm: '2026-12-03T13:00:00.000Z',
      pagoEm: null,
    });
    // Snapshot: mudar a taxa do setor depois não altera o pedido.
    db.prepare("UPDATE setores SET taxa_bps = 3000 WHERE slug = 'comida'").run();
    expect(obterPedido(db, pedido.id)?.taxaBps).toBe(1200);
  });

  it('só anúncio aprovado', () => {
    const { db, elisa, pendente } = bancoSemeado();
    expect(codigo(() => criarPedido(db, { anuncioId: pendente, clienteId: elisa, metodo: 'pix' }))).toBe('anuncio_indisponivel');
    expect(codigo(() => criarPedido(db, { anuncioId: 99999, clienteId: elisa, metodo: 'pix' }))).toBe('anuncio_indisponivel');
  });

  it('só perfil cliente', () => {
    const { db, bruno, marmita } = bancoSemeado();
    expect(codigo(() => criarPedido(db, { anuncioId: marmita, clienteId: bruno, metodo: 'pix' }))).toBe('cliente_invalido');
  });

  it('valida quantidade e método', () => {
    const { db, elisa, marmita } = bancoSemeado();
    for (const quantidade of [0, -1, 1.5, 21]) {
      expect(codigo(() => criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix', quantidade }))).toBe('quantidade_invalida');
    }
    expect(codigo(() => criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'boleto' as 'pix' }))).toBe('metodo_invalido');
    expect(contar(db, 'SELECT count(*) AS n FROM pedidos')).toBe(0);
  });

  it('aluguel: quantidade = noites pelas datas (fim exclusivo); datas fora do aluguel são recusadas', () => {
    const { db, elisa, chale, marmita } = bancoSemeado();
    const pedido = criarPedido(db, { anuncioId: chale, clienteId: elisa, metodo: 'cartao', dataInicio: '2027-01-10', dataFim: '2027-01-13' }, AGORA);
    expect(pedido).toMatchObject({ quantidade: 3, subtotalCentavos: 126000, taxaBps: 1000, taxaCentavos: 12600, dataInicio: '2027-01-10', dataFim: '2027-01-13' });
    expect(codigo(() => criarPedido(db, { anuncioId: chale, clienteId: elisa, metodo: 'pix' }))).toBe('datas_invalidas');
    expect(codigo(() => criarPedido(db, { anuncioId: chale, clienteId: elisa, metodo: 'pix', dataInicio: '2027-02-30', dataFim: '2027-03-02' }))).toBe('datas_invalidas');
    expect(codigo(() => criarPedido(db, { anuncioId: chale, clienteId: elisa, metodo: 'pix', dataInicio: '2027-01-13', dataFim: '2027-01-13' }))).toBe('datas_invalidas');
    expect(codigo(() => criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix', dataInicio: '2027-01-10', dataFim: '2027-01-11' }))).toBe('datas_invalidas');
  });
});

describe('máquina de status do pedido', () => {
  it('permite só aguardando_pagamento → pago | cancelado | expirado', () => {
    const permitidas = STATUS_PEDIDO.flatMap((de) => STATUS_PEDIDO.filter((para) => podeTransicionar(de, para)).map((para) => `${de}→${para}`));
    expect(permitidas).toEqual(['aguardando_pagamento→pago', 'aguardando_pagamento→cancelado', 'aguardando_pagamento→expirado']);
  });

  it('pago é final: qualquer transição depois lança e não muda o banco', () => {
    const { db, elisa, marmita } = bancoSemeado();
    const { id } = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    const pago = transicionarPedido(db, id, 'pago', AGORA);
    expect(pago).toMatchObject({ status: 'pago', pagoEm: AGORA.toISOString() });
    for (const para of STATUS_PEDIDO) {
      expect(codigo(() => transicionarPedido(db, id, para))).toBe('transicao_invalida');
    }
    expect(obterPedido(db, id)?.status).toBe('pago');
  });

  it('cancelado e expirado também são finais', () => {
    const { db, elisa, marmita } = bancoSemeado();
    const a = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    const b = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    transicionarPedido(db, a.id, 'cancelado');
    transicionarPedido(db, b.id, 'expirado');
    expect(codigo(() => transicionarPedido(db, a.id, 'pago'))).toBe('transicao_invalida');
    expect(codigo(() => transicionarPedido(db, b.id, 'pago'))).toBe('transicao_invalida');
  });

  it('cancelarPedido só pelo dono', () => {
    const { db, elisa, fabio, marmita } = bancoSemeado();
    const { id } = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    expect(codigo(() => cancelarPedido(db, id, fabio))).toBe('nao_e_dono');
    expect(cancelarPedido(db, id, elisa).status).toBe('cancelado');
  });

  it('expira só os vencidos do cliente', () => {
    const { db, elisa, fabio, marmita } = bancoSemeado();
    const velho = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, new Date('2026-12-03T10:59:59Z'));
    const novo = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    const outro = criarPedido(db, { anuncioId: marmita, clienteId: fabio, metodo: 'pix' }, new Date('2026-12-03T10:00:00Z'));
    expect(expirarPedidosVencidos(db, elisa, AGORA)).toBe(1);
    expect(obterPedido(db, velho.id)?.status).toBe('expirado');
    expect(obterPedido(db, novo.id)?.status).toBe('aguardando_pagamento');
    expect(obterPedido(db, outro.id)?.status).toBe('aguardando_pagamento');
  });

  it('aceitaPagamento: só aguardando e dentro do prazo (regra única do prazo)', () => {
    const base = { status: 'aguardando_pagamento' as const, expiraEm: '2026-12-03T12:00:00.000Z' };
    expect(aceitaPagamento(base, new Date('2026-12-03T11:59:59.999Z'))).toBe(true);
    expect(aceitaPagamento(base, new Date('2026-12-03T12:00:00.000Z'))).toBe(false);
    expect(aceitaPagamento({ ...base, status: 'pago' }, new Date('2026-12-03T11:00:00Z'))).toBe(false);
    expect(aceitaPagamento({ ...base, status: 'cancelado' }, new Date('2026-12-03T11:00:00Z'))).toBe(false);
  });

  it('exigirPedidoPagavel recusa pedido vencido mesmo antes de ser marcado expirado', () => {
    const { db, elisa, marmita } = bancoSemeado();
    const { id } = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    expect(exigirPedidoPagavel(db, id, elisa, new Date('2026-12-03T12:59:00Z')).id).toBe(id);
    expect(codigo(() => exigirPedidoPagavel(db, id, elisa, new Date('2026-12-03T13:00:00Z')))).toBe('transicao_invalida');
  });

  it('marcarPedidoPago grava e-mail ao cliente e ao anunciante na mesma transação', () => {
    const { db, elisa, marmita } = bancoSemeado();
    const { id } = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix', quantidade: 2 }, AGORA);
    marcarPedidoPago(db, id, AGORA);
    const emails = db.prepare("SELECT para, template, texto FROM emails WHERE template IN ('pedido_confirmado', 'nova_venda') ORDER BY id").all();
    expect(emails.map((e) => [e.para, e.template])).toEqual([
      ['elisa@exemplo.test', 'pedido_confirmado'],
      ['bruno.comida@exemplo.test', 'nova_venda'],
    ]);
    expect(String(emails[1]?.texto)).toMatch(/Você recebe R\$\s50,86/); // líquido: 5780 − 694
  });

  it('se o e-mail falhar, o pedido não fica pago (tudo ou nada)', () => {
    const { db, elisa, marmita } = bancoSemeado();
    const { id } = criarPedido(db, { anuncioId: marmita, clienteId: elisa, metodo: 'pix' }, AGORA);
    db.exec("CREATE TRIGGER falha_email BEFORE INSERT ON emails BEGIN SELECT RAISE(ABORT, 'falha simulada'); END;");
    expect(() => marcarPedidoPago(db, id, AGORA)).toThrow(/falha simulada/);
    expect(obterPedido(db, id)?.status).toBe('aguardando_pagamento');
  });
});

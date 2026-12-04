import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { abrirBanco, emTransacao, type Banco } from '../lib/db/index.ts';
import { aplicarMigracoes } from '../lib/db/migracoes.ts';
import { semear } from '../lib/db/seed.ts';
import {
  bloquearPeriodo,
  desbloquearPeriodo,
  disponibilidade,
  ErroCalendario,
  estadoDasNoites,
  fimDoMes,
  hojeEmBrasilia,
  noitesEntre,
  periodoLivre,
  reservar,
  somarDias,
  somarMeses,
  validarPeriodo,
  type CodigoErroCalendario,
} from '../lib/dominio/calendario.ts';
import {
  aceitaPagamento,
  cancelarPedido,
  criarPedido,
  ErroPedido,
  marcarPedidoPago,
  obterPedido,
  PRAZO_PAGAMENTO_MS,
} from '../lib/dominio/pedidos.ts';
import { assinarWebhook } from '../lib/pagamentos/assinatura.ts';
import { criarProvedorSimulado, decidirCobrancaSimulada } from '../lib/pagamentos/simulado.ts';
import { montarAvisoSimulado, tratarWebhook } from '../lib/pagamentos/webhook.ts';
import { bancoSemeado } from './ajuda-pedidos.ts';
import { contar } from './ajuda.ts';

// "Agora" fixo: 04/12/2026 12:00 em Brasília. O chalé do seed tem bloqueio manual em 24–27/12.
const AGORA = new Date('2026-12-04T15:00:00Z');
const MAIS_DE_UMA_HORA = new Date(AGORA.getTime() + PRAZO_PAGAMENTO_MS + 60_000);

function diego(db: Banco): number {
  return Number(db.prepare("SELECT id FROM usuarios WHERE email = 'diego.aluguel@exemplo.test'").get()?.id);
}

function codigoDoErro(fn: () => unknown): CodigoErroCalendario | 'sem erro' {
  try {
    fn();
    return 'sem erro';
  } catch (erro) {
    if (erro instanceof ErroCalendario) return erro.codigo;
    throw erro;
  }
}

/** Pedido de aluguel em aguardando_pagamento (reserva gravada junto). */
function pedirAluguel(
  ctx: ReturnType<typeof bancoSemeado>,
  inicio: string,
  fim: string,
  agora: Date = AGORA,
  clienteId: number = ctx.elisa,
) {
  return criarPedido(ctx.db, { anuncioId: ctx.chale, clienteId, metodo: 'pix', dataInicio: inicio, dataFim: fim }, agora);
}

describe('datas puras', () => {
  it('conta noites, soma dias e meses, e acha o fim do mês', () => {
    expect(noitesEntre('2026-12-10', '2026-12-13')).toBe(3);
    expect(somarDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(fimDoMes('2026-12')).toBe('2027-01-01');
    expect(fimDoMes('2026-02')).toBe('2026-03-01');
    expect(somarMeses('2026-11', 3)).toBe('2027-02');
    expect(somarMeses('2027-01', -1)).toBe('2026-12');
  });

  it('hoje é o dia de Brasília, não o de UTC', () => {
    // 01:30 UTC de 5/12 ainda é 4/12 às 22:30 em Brasília.
    expect(hojeEmBrasilia(new Date('2026-12-05T01:30:00Z'))).toBe('2026-12-04');
    expect(hojeEmBrasilia(new Date('2026-12-05T03:00:00Z'))).toBe('2026-12-05');
  });
});

describe('validarPeriodo', () => {
  it('aceita a partir de hoje e devolve as noites', () => {
    expect(validarPeriodo('2026-12-04', '2026-12-05', AGORA)).toBe(1);
    expect(validarPeriodo('2026-12-10', '2026-12-13', AGORA)).toBe(3);
  });

  it.each([
    ['saída igual à entrada (zero noite)', '2026-12-10', '2026-12-10', 'minimo_uma_noite'],
    ['saída antes da entrada', '2026-12-10', '2026-12-09', 'minimo_uma_noite'],
    ['entrada no passado', '2026-12-03', '2026-12-05', 'no_passado'],
    ['data inexistente', '2026-02-30', '2026-03-02', 'datas_invalidas'],
    ['formato solto', '10/12/2026', '2026-12-13', 'datas_invalidas'],
    ['31 noites', '2026-12-10', '2027-01-10', 'maximo_de_noites'],
    ['mais de 1 ano à frente', '2027-12-06', '2027-12-08', 'muito_distante'],
  ] as const)('recusa %s', (_nome, inicio, fim, codigo) => {
    expect(codigoDoErro(() => validarPeriodo(inicio, fim, AGORA))).toBe(codigo);
  });

  it('o limite de 30 noites e o de 365 dias ainda passam', () => {
    expect(validarPeriodo('2026-12-10', '2027-01-09', AGORA)).toBe(30);
    expect(validarPeriodo('2027-12-04', '2027-12-05', AGORA)).toBe(1);
  });
});

describe('reservar e sobreposição (bordas)', () => {
  it('saída de uma reserva = entrada de outra é permitido; qualquer encosto dentro, não', () => {
    const ctx = bancoSemeado();
    pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    const tentativa = (inicio: string, fim: string) =>
      codigoDoErro(() => pedirAluguel(ctx, inicio, fim, AGORA, ctx.fabio));

    expect(tentativa('2027-01-13', '2027-01-15')).toBe('sem erro'); // check-in no dia do check-out
    expect(tentativa('2027-01-08', '2027-01-10')).toBe('sem erro'); // check-out no dia do check-in
    expect(tentativa('2027-01-12', '2027-01-14')).toBe('indisponivel'); // invade a última noite
    expect(tentativa('2027-01-09', '2027-01-11')).toBe('indisponivel'); // invade a primeira noite
    expect(tentativa('2027-01-11', '2027-01-12')).toBe('indisponivel'); // dentro
    expect(tentativa('2027-01-09', '2027-01-14')).toBe('indisponivel'); // engloba
    expect(tentativa('2027-01-10', '2027-01-13')).toBe('indisponivel'); // idêntica
  });

  it('a recusa não deixa pedido nem bloqueio para trás', () => {
    const ctx = bancoSemeado();
    pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    const pedidos = contar(ctx.db, 'SELECT count(*) AS n FROM pedidos');
    const bloqueios = contar(ctx.db, 'SELECT count(*) AS n FROM bloqueios_calendario');
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-11', '2027-01-14', AGORA, ctx.fabio))).toBe('indisponivel');
    expect(contar(ctx.db, 'SELECT count(*) AS n FROM pedidos')).toBe(pedidos);
    expect(contar(ctx.db, 'SELECT count(*) AS n FROM bloqueios_calendario')).toBe(bloqueios);
  });

  it('o pedido de aluguel grava a reserva ligada a ele, com as noites e o valor', () => {
    const ctx = bancoSemeado();
    const pedido = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    expect(pedido.quantidade).toBe(3);
    expect(pedido.subtotalCentavos).toBe(3 * 42000);
    const bloqueio = ctx.db.prepare('SELECT * FROM bloqueios_calendario WHERE pedido_id = ?').get(pedido.id);
    expect(bloqueio).toMatchObject({ anuncio_id: ctx.chale, data_inicio: '2027-01-10', data_fim: '2027-01-13', motivo: 'reserva' });
  });

  it('recusa data passada e menos de uma noite mesmo pelo pedido', () => {
    const ctx = bancoSemeado();
    expect(codigoDoErro(() => pedirAluguel(ctx, '2026-12-01', '2026-12-03'))).toBe('no_passado');
    // Zero noite: o pedido (F3) já recusa antes de chegar ao calendário.
    expect(() => pedirAluguel(ctx, '2027-01-10', '2027-01-10')).toThrow(ErroPedido);
    expect(contar(ctx.db, 'SELECT count(*) AS n FROM pedidos')).toBe(0);
  });

  it('só anúncio de aluguel aprovado aceita reserva', () => {
    const ctx = bancoSemeado();
    const pedido = pedirAluguel(ctx, '2027-01-10', '2027-01-12');
    const reservarEm = (anuncioId: number) =>
      codigoDoErro(() => reservar(ctx.db, { anuncioId, inicio: '2027-02-10', fim: '2027-02-12', pedidoId: pedido.id }, AGORA));
    expect(reservarEm(ctx.marmita)).toBe('anuncio_invalido');
    expect(reservarEm(ctx.pendente)).toBe('anuncio_invalido');
    expect(reservarEm(999_999)).toBe('anuncio_invalido');
  });

  it('o bloqueio manual do seed (24–27/12) impede reservar o intervalo e libera o dia 27', () => {
    const ctx = bancoSemeado();
    expect(codigoDoErro(() => pedirAluguel(ctx, '2026-12-26', '2026-12-28'))).toBe('indisponivel');
    expect(codigoDoErro(() => pedirAluguel(ctx, '2026-12-27', '2026-12-29'))).toBe('sem erro');
  });
});

describe('disponibilidade do mês', () => {
  it('marca passado, livre, bloqueado, pendente e reservado (pago vence pendente)', () => {
    const ctx = bancoSemeado();
    pedirAluguel(ctx, '2026-12-08', '2026-12-10'); // pendente
    const pago = pedirAluguel(ctx, '2026-12-12', '2026-12-14', AGORA, ctx.fabio);
    marcarPedidoPago(ctx.db, pago.id, AGORA);

    const dias = new Map(disponibilidade(ctx.db, ctx.chale, '2026-12', AGORA).map((d) => [d.data, d.estado]));
    expect(dias.size).toBe(31);
    expect(dias.get('2026-12-03')).toBe('passado');
    expect(dias.get('2026-12-04')).toBe('livre'); // hoje ainda é reservável
    expect(dias.get('2026-12-08')).toBe('pendente');
    expect(dias.get('2026-12-09')).toBe('pendente');
    expect(dias.get('2026-12-10')).toBe('livre'); // noite da saída fica livre
    expect(dias.get('2026-12-12')).toBe('reservado');
    expect(dias.get('2026-12-13')).toBe('reservado');
    expect(dias.get('2026-12-14')).toBe('livre');
    expect(dias.get('2026-12-24')).toBe('bloqueado');
    expect(dias.get('2026-12-26')).toBe('bloqueado');
    expect(dias.get('2026-12-27')).toBe('livre');
  });

  it('recusa mês malformado', () => {
    const ctx = bancoSemeado();
    expect(codigoDoErro(() => disponibilidade(ctx.db, ctx.chale, '2026-13', AGORA))).toBe('datas_invalidas');
  });

  it('um período que atravessa meses sai numa consulta só', () => {
    const ctx = bancoSemeado();
    const dias = estadoDasNoites(ctx.db, ctx.chale, '2026-12-30', '2027-01-03', AGORA);
    expect(dias.map((d) => d.data)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
  });
});

describe('bloqueio manual do anunciante', () => {
  it('bloquear impede o cliente de reservar; desbloquear devolve as datas', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    bloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio: '2027-01-10', fim: '2027-01-15' }, AGORA);
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-12', '2027-01-14'))).toBe('indisponivel');

    desbloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio: '2027-01-10', fim: '2027-01-15' }, AGORA);
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-12', '2027-01-14'))).toBe('sem erro');
  });

  it('só o dono mexe no calendário (outro anunciante e cliente são recusados)', () => {
    const ctx = bancoSemeado();
    for (const outro of [ctx.bruno, ctx.elisa]) {
      expect(
        codigoDoErro(() =>
          bloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: outro, inicio: '2027-01-10', fim: '2027-01-12' }, AGORA),
        ),
      ).toBe('nao_e_dono');
      expect(
        codigoDoErro(() =>
          desbloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: outro, inicio: '2026-12-24', fim: '2026-12-26' }, AGORA),
        ),
      ).toBe('nao_e_dono');
    }
  });

  it('não bloqueia por cima de reserva nem de outro bloqueio', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    const bloquear = (inicio: string, fim: string) =>
      codigoDoErro(() => bloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio, fim }, AGORA));
    expect(bloquear('2027-01-12', '2027-01-15')).toBe('indisponivel');
    expect(bloquear('2026-12-25', '2026-12-29')).toBe('indisponivel'); // bloqueio do seed
    expect(bloquear('2027-01-13', '2027-01-15')).toBe('sem erro'); // encosta na saída: ok
  });

  it('não bloqueia no passado nem menos de uma noite', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    const bloquear = (inicio: string, fim: string) =>
      codigoDoErro(() => bloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio, fim }, AGORA));
    expect(bloquear('2026-12-01', '2026-12-03')).toBe('no_passado');
    expect(bloquear('2027-01-10', '2027-01-10')).toBe('minimo_uma_noite');
  });

  it('desbloquear parte de um bloqueio corta e mantém as pontas', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    // Seed: 24–27/12. Libera só a noite de 25/12.
    desbloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio: '2026-12-25', fim: '2026-12-26' }, AGORA);
    const dias = new Map(disponibilidade(ctx.db, ctx.chale, '2026-12', AGORA).map((d) => [d.data, d.estado]));
    expect(dias.get('2026-12-24')).toBe('bloqueado');
    expect(dias.get('2026-12-25')).toBe('livre');
    expect(dias.get('2026-12-26')).toBe('bloqueado');
  });

  it('não desbloqueia dia com reserva paga (nem com reserva aguardando pagamento)', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    const paga = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    marcarPedidoPago(ctx.db, paga.id, AGORA);
    pedirAluguel(ctx, '2027-01-20', '2027-01-22', AGORA, ctx.fabio);
    const desbloquear = (inicio: string, fim: string) =>
      codigoDoErro(() => desbloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio, fim }, AGORA));
    expect(desbloquear('2027-01-11', '2027-01-12')).toBe('reserva_paga');
    expect(desbloquear('2027-01-09', '2027-01-14')).toBe('reserva_paga');
    expect(desbloquear('2027-01-20', '2027-01-21')).toBe('reserva_pendente');
    expect(estadoDasNoites(ctx.db, ctx.chale, '2027-01-10', '2027-01-13', AGORA).map((d) => d.estado)).toEqual([
      'reservado',
      'reservado',
      'reservado',
    ]);
  });

  it('desbloquear data livre ou só parcialmente bloqueada é recusado', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    const desbloquear = (inicio: string, fim: string) =>
      codigoDoErro(() => desbloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio, fim }, AGORA));
    expect(desbloquear('2027-03-01', '2027-03-03')).toBe('nao_bloqueado');
    expect(desbloquear('2026-12-26', '2026-12-29')).toBe('nao_bloqueado'); // 27 e 28 já eram livres
  });
});

describe('expiração e cancelamento liberam as datas; pagamento mantém', () => {
  it('pedido aguardando pagamento ocupa até o prazo e libera depois, mesmo sem ninguém expirar', () => {
    const ctx = bancoSemeado();
    pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    const antes = new Date(AGORA.getTime() + PRAZO_PAGAMENTO_MS - 1000);
    expect(estadoDasNoites(ctx.db, ctx.chale, '2027-01-10', '2027-01-11', antes)[0]?.estado).toBe('pendente');
    expect(estadoDasNoites(ctx.db, ctx.chale, '2027-01-10', '2027-01-11', MAIS_DE_UMA_HORA)[0]?.estado).toBe('livre');
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-11', '2027-01-12', MAIS_DE_UMA_HORA, ctx.fabio))).toBe('sem erro');
  });

  it('pedido sem prazo (expira_em NULL) continua segurando as datas: é a mesma regra de aceitaPagamento', () => {
    const ctx = bancoSemeado();
    const pedido = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    ctx.db.prepare('UPDATE pedidos SET expira_em = NULL WHERE id = ?').run(pedido.id);
    expect(aceitaPagamento({ status: 'aguardando_pagamento', expiraEm: null }, MAIS_DE_UMA_HORA)).toBe(true);
    expect(estadoDasNoites(ctx.db, ctx.chale, '2027-01-10', '2027-01-11', MAIS_DE_UMA_HORA)[0]?.estado).toBe('pendente');
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-11', '2027-01-12', MAIS_DE_UMA_HORA, ctx.fabio))).toBe('indisponivel');
  });

  it('cancelar libera as datas na hora', () => {
    const ctx = bancoSemeado();
    const pedido = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-10', '2027-01-13', AGORA, ctx.fabio))).toBe('indisponivel');
    cancelarPedido(ctx.db, pedido.id, ctx.elisa, AGORA);
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-10', '2027-01-13', AGORA, ctx.fabio))).toBe('sem erro');
  });

  it('pago mantém as datas ocupadas, inclusive depois do prazo original', () => {
    const ctx = bancoSemeado();
    const pedido = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    marcarPedidoPago(ctx.db, pedido.id, AGORA);
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-11', '2027-01-12', MAIS_DE_UMA_HORA, ctx.fabio))).toBe('indisponivel');
    expect(estadoDasNoites(ctx.db, ctx.chale, '2027-01-10', '2027-01-11', MAIS_DE_UMA_HORA)[0]?.estado).toBe('reservado');
  });

  it('pagar a reserva manda o e-mail "reserva confirmada" com as datas, não o de pedido comum', () => {
    const ctx = bancoSemeado();
    const pedido = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    marcarPedidoPago(ctx.db, pedido.id, AGORA);
    const emails = ctx.db.prepare('SELECT template, texto FROM emails WHERE template IN (?, ?, ?)').all('reserva_confirmada', 'pedido_confirmado', 'nova_venda');
    expect(emails.map((e) => e.template).sort()).toEqual(['nova_venda', 'reserva_confirmada']);
    const texto = String(emails.find((e) => e.template === 'reserva_confirmada')?.texto);
    expect(texto).toContain('10/01/2027');
    expect(texto).toContain('13/01/2027');
    expect(texto).toContain('3 noite(s)');
    expect(texto).toMatch(/1\.260,00/); // 3 × R$ 420,00 vindos de totalCentavos
  });
});

describe('reserva concorrente (duas conexões, duas transações)', () => {
  let pasta: string | null = null;
  const abertos: Banco[] = [];
  afterEach(() => {
    for (const db of abertos.splice(0)) if (db.isOpen) db.close();
    if (pasta) rmSync(pasta, { recursive: true, force: true });
    pasta = null;
  });

  function doisBancos(): { a: Banco; b: Banco; anuncio: number; pedidoA: number; pedidoB: number } {
    pasta = mkdtempSync(join(tmpdir(), 'calendario-'));
    const caminho = join(pasta, 'teste.db');
    const a = abrirBanco(caminho);
    abertos.push(a);
    aplicarMigracoes(a);
    semear(a);
    const anuncio = Number(a.prepare("SELECT id FROM anuncios WHERE titulo LIKE 'Chalé%'").get()?.id);
    const elisa = Number(a.prepare("SELECT id FROM usuarios WHERE email = 'elisa@exemplo.test'").get()?.id);
    const fabio = Number(a.prepare("SELECT id FROM usuarios WHERE email = 'fabio@exemplo.test'").get()?.id);
    const novoPedido = (clienteId: number) =>
      Number(
        a
          .prepare(
            `INSERT INTO pedidos (cliente_id, anuncio_id, quantidade, data_inicio, data_fim, subtotal_centavos,
               taxa_bps, taxa_centavos, liquido_centavos, status, metodo, criado_em, atualizado_em, expira_em)
             VALUES (?, ?, 3, '2027-01-10', '2027-01-13', 126000, 1000, 12600, 113400,
               'aguardando_pagamento', 'pix', ?, ?, ?)`,
          )
          .run(clienteId, anuncio, AGORA.toISOString(), AGORA.toISOString(), new Date(AGORA.getTime() + PRAZO_PAGAMENTO_MS).toISOString())
          .lastInsertRowid,
      );
    const pedidoA = novoPedido(elisa);
    const pedidoB = novoPedido(fabio);
    const b = abrirBanco(caminho);
    abertos.push(b);
    return { a, b, anuncio, pedidoA, pedidoB };
  }

  it('com a transação da primeira aberta, a segunda não passa; depois do commit, é recusada por indisponibilidade', () => {
    const { a, b, anuncio, pedidoA, pedidoB } = doisBancos();
    b.exec('PRAGMA busy_timeout = 0;'); // sem espera: o bloqueio da primeira aparece na hora

    let erroDaSegunda: unknown = null;
    emTransacao(a, () => {
      reservar(a, { anuncioId: anuncio, inicio: '2027-01-10', fim: '2027-01-13', pedidoId: pedidoA }, AGORA);
      // A primeira ainda não deu COMMIT: a segunda não consegue nem abrir a escrita.
      try {
        reservar(b, { anuncioId: anuncio, inicio: '2027-01-10', fim: '2027-01-13', pedidoId: pedidoB }, AGORA);
      } catch (erro) {
        erroDaSegunda = erro;
      }
    });
    expect(erroDaSegunda).toBeInstanceOf(Error);
    expect((erroDaSegunda as Error).message).toMatch(/locked|busy/i);
    expect(b.isTransaction).toBe(false);

    // Com a primeira confirmada, a segunda enxerga a reserva e é recusada pela regra.
    expect(codigoDoErro(() => reservar(b, { anuncioId: anuncio, inicio: '2027-01-10', fim: '2027-01-13', pedidoId: pedidoB }, AGORA))).toBe('indisponivel');
    expect(contar(a, "SELECT count(*) AS n FROM bloqueios_calendario WHERE motivo = 'reserva'")).toBe(1);
  });

  it('a outra conexão tenta reservar ENTRE a checagem e o INSERT da primeira: sobra 1 reserva (checar + gravar é uma transação)', () => {
    const { a, b, anuncio, pedidoA, pedidoB } = doisBancos();
    b.exec('PRAGMA busy_timeout = 0;');

    // Gancho: no instante em que A prepara o INSERT (a checagem de A já passou), B tenta reservar as mesmas datas.
    const prepararOriginal = a.prepare.bind(a);
    let erroDeB: unknown = null;
    let interceptou = false;
    (a as { prepare: Banco['prepare'] }).prepare = ((sql: string) => {
      if (!interceptou && sql.includes('INSERT INTO bloqueios_calendario')) {
        interceptou = true;
        try {
          reservar(b, { anuncioId: anuncio, inicio: '2027-01-10', fim: '2027-01-13', pedidoId: pedidoB }, AGORA);
        } catch (erro) {
          erroDeB = erro;
        }
      }
      return prepararOriginal(sql);
    }) as Banco['prepare'];

    reservar(a, { anuncioId: anuncio, inicio: '2027-01-10', fim: '2027-01-13', pedidoId: pedidoA }, AGORA);

    expect(interceptou).toBe(true);
    expect(erroDeB).toBeInstanceOf(Error); // B não consegue nem abrir a escrita enquanto A decide
    expect(contar(a, "SELECT count(*) AS n FROM bloqueios_calendario WHERE motivo = 'reserva'")).toBe(1);
  });

  it('duas reservas encostadas (saída = entrada) passam as duas, uma depois da outra', () => {
    const { a, b, anuncio, pedidoA, pedidoB } = doisBancos();
    reservar(a, { anuncioId: anuncio, inicio: '2027-01-10', fim: '2027-01-13', pedidoId: pedidoA }, AGORA);
    reservar(b, { anuncioId: anuncio, inicio: '2027-01-13', fim: '2027-01-15', pedidoId: pedidoB }, AGORA);
    expect(contar(a, "SELECT count(*) AS n FROM bloqueios_calendario WHERE motivo = 'reserva'")).toBe(2);
  });
});

describe('limites do bloqueio manual e leitura da tela', () => {
  it('o anunciante bloqueia uma temporada de 45 noites; mais de um ano é recusado com código próprio', () => {
    const ctx = bancoSemeado();
    const dono = diego(ctx.db);
    const bloquear = (inicio: string, fim: string) =>
      codigoDoErro(() => bloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio, fim }, AGORA));
    expect(bloquear('2027-02-01', '2027-03-18')).toBe('sem erro'); // 45 noites
    expect(bloquear('2027-04-01', '2028-05-01')).toBe('periodo_muito_longo');
    expect(
      codigoDoErro(() =>
        desbloquearPeriodo(ctx.db, { anuncioId: ctx.chale, anuncianteId: dono, inicio: '2027-02-01', fim: '2028-03-01' }, AGORA),
      ),
    ).toBe('periodo_muito_longo');
  });

  it('periodoLivre: só passa se toda noite do período estiver livre', () => {
    const estados = new Map([
      ['2027-01-10', 'livre'],
      ['2027-01-11', 'reservado'],
    ] as const);
    expect(periodoLivre(estados, '2027-01-10', '2027-01-11')).toBe(true);
    expect(periodoLivre(estados, '2027-01-10', '2027-01-12')).toBe(false);
    expect(periodoLivre(estados, '2027-01-09', '2027-01-10')).toBe(false); // noite desconhecida não é livre
  });
});

describe('webhook com aviso de pagamento tardio (aluguel)', () => {
  const SEGREDO = 'segredo-de-teste-do-webhook-0123456789';

  async function avisoAprovado(ctx: ReturnType<typeof bancoSemeado>, pedidoId: number, valor: number, quando: Date) {
    const provedor = criarProvedorSimulado(ctx.db);
    const cobranca = await provedor.criarCobranca(
      { id: pedidoId, titulo: 'Chalé', valorCentavos: valor, emailCliente: 'elisa@exemplo.test', expiraEm: null, chaveIdempotencia: `k${pedidoId}` },
      'pix',
    );
    decidirCobrancaSimulada(ctx.db, cobranca.id, 'aprovado', quando);
    const requisicao = montarAvisoSimulado({
      pagamentoId: cobranca.id,
      appUrl: 'http://localhost:3000',
      agora: quando,
      assinar: (dataId, requestId, ts) => assinarWebhook({ dataId, requestId, ts, segredo: SEGREDO }),
    });
    const resposta = await tratarWebhook(requisicao, { db: ctx.db, provedor, segredo: SEGREDO, agora: () => quando });
    return (await resposta.json()) as { desfecho: string };
  }

  it('se outra pessoa já reservou as datas liberadas pelo prazo, o aviso tardio NÃO paga (conciliação)', async () => {
    const ctx = bancoSemeado();
    const a = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    const b = pedirAluguel(ctx, '2027-01-10', '2027-01-13', MAIS_DE_UMA_HORA, ctx.fabio);

    expect(await avisoAprovado(ctx, a.id, a.subtotalCentavos, MAIS_DE_UMA_HORA)).toEqual({ desfecho: 'pedido_encerrado' });
    expect(obterPedido(ctx.db, a.id)?.status).toBe('aguardando_pagamento');
    expect(obterPedido(ctx.db, b.id)?.status).toBe('aguardando_pagamento');
    expect(contar(ctx.db, "SELECT count(*) AS n FROM pedidos WHERE status = 'pago'")).toBe(0);
  });

  it('sem concorrente, o aviso tardio ainda paga (regra da F3) e as datas ficam do pedido', async () => {
    const ctx = bancoSemeado();
    const a = pedirAluguel(ctx, '2027-01-10', '2027-01-13');
    expect(await avisoAprovado(ctx, a.id, a.subtotalCentavos, MAIS_DE_UMA_HORA)).toEqual({ desfecho: 'processado' });
    expect(obterPedido(ctx.db, a.id)?.status).toBe('pago');
    expect(codigoDoErro(() => pedirAluguel(ctx, '2027-01-11', '2027-01-12', MAIS_DE_UMA_HORA, ctx.fabio))).toBe('indisponivel');
  });
});

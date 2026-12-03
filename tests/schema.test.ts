import { describe, expect, it } from 'vitest';
import { inserir } from '../lib/db/index.ts';
import { semear } from '../lib/db/seed.ts';
import { bancoMigrado } from './ajuda.ts';

describe('restrições do schema', () => {
  it('recusa e-mail de usuário fora do domínio .test', () => {
    const db = bancoMigrado();
    expect(() =>
      db.prepare("INSERT INTO usuarios (nome, email, papel) VALUES ('X', 'x@example.com', 'cliente')").run(),
    ).toThrow(/CHECK/);
  });

  it('recusa evento de webhook repetido para o mesmo provedor (idempotência)', () => {
    const db = bancoMigrado();
    const sql = `INSERT INTO eventos_webhook (provedor, evento_id, tipo, payload)
                 VALUES ('simulado', 'ev-1', 'payment', '{}')`;
    db.prepare(sql).run();
    expect(() => db.prepare(sql).run()).toThrow(/UNIQUE/);
  });

  it('recusa pedido cuja taxa + líquido não fecha com o subtotal', () => {
    const db = bancoMigrado();
    semear(db);
    expect(() =>
      inserir(
        db,
        `INSERT INTO pedidos (cliente_id, anuncio_id, quantidade, subtotal_centavos, taxa_bps,
                              taxa_centavos, liquido_centavos, metodo)
         VALUES (5, 1, 1, 1000, 1200, 120, 881, 'pix')`,
        {},
        'pedido inconsistente',
      ),
    ).toThrow(/CHECK/);
  });

  it('recusa bloqueio com fim antes do início e reserva sem pedido', () => {
    const db = bancoMigrado();
    semear(db);
    expect(() =>
      db
        .prepare(
          "INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo) VALUES (9, '2027-01-05', '2027-01-03', 'manual')",
        )
        .run(),
    ).toThrow(/CHECK/);
    expect(() =>
      db
        .prepare(
          "INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo) VALUES (9, '2027-01-05', '2027-01-07', 'reserva')",
        )
        .run(),
    ).toThrow(/CHECK/);
  });

  it('recusa anúncio de aluguel cobrado por item', () => {
    const db = bancoMigrado();
    semear(db);
    expect(() =>
      db
        .prepare(
          "INSERT INTO anuncios (anunciante_id, setor, titulo, descricao, preco_centavos, unidade) VALUES (4, 'aluguel', 'T', 'D', 100, 'item')",
        )
        .run(),
    ).toThrow(/CHECK/);
  });

  it('recusa datas inexistentes ou fora do formato AAAA-MM-DD', () => {
    const db = bancoMigrado();
    semear(db);
    const sql =
      "INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo) VALUES (9, ?, ?, 'manual')";
    expect(() => db.prepare(sql).run('2027-02-30', '2027-03-02')).toThrow(/CHECK/);
    expect(() => db.prepare(sql).run('2027-1-9', '2027-1-10')).toThrow(/CHECK/);
    expect(db.prepare(sql).run('2027-03-01', '2027-03-03').changes).toBe(1);
  });

  it('recusa anúncio moderado sem registrar quem moderou', () => {
    const db = bancoMigrado();
    semear(db);
    expect(() =>
      db
        .prepare(
          "UPDATE anuncios SET status = 'aprovado', moderado_em = '2026-12-03T00:00:00.000Z', moderado_por = NULL WHERE status = 'pendente'",
        )
        .run(),
    ).toThrow(/CHECK/);
  });
});

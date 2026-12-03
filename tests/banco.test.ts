import { describe, expect, it } from 'vitest';
import { emTransacao, exigirMudancas } from '../lib/db/index.ts';
import { bancoMigrado, contar } from './ajuda.ts';

describe('helpers de banco', () => {
  it('exigirMudancas lança quando o número de linhas afetadas difere', () => {
    const db = bancoMigrado();
    const resultado = db.prepare("UPDATE usuarios SET nome = 'x' WHERE id = 999").run();
    expect(() => exigirMudancas(resultado, 1, 'atualizar usuário')).toThrow(
      'atualizar usuário: esperava 1 linha(s) afetada(s), obteve 0.',
    );
  });

  it('emTransacao desfaz tudo quando a função lança', () => {
    const db = bancoMigrado();
    expect(() =>
      emTransacao(db, () => {
        db.prepare("INSERT INTO usuarios (nome, email, papel) VALUES ('A', 'a@exemplo.test', 'cliente')").run();
        throw new Error('falha no meio');
      }),
    ).toThrow('falha no meio');
    expect(contar(db, 'SELECT count(*) AS n FROM usuarios')).toBe(0);
    expect(db.isTransaction).toBe(false);
  });
});

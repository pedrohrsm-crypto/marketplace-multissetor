import { afterEach, describe, expect, it, vi } from 'vitest';
import { obterEmail } from '../lib/db/consultas.ts';
import { enviarEmail } from '../lib/email/index.ts';
import { bancoMigrado, contar } from './ajuda.ts';

describe('enviarEmail (modo dev)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('grava o e-mail renderizado na caixa de saída e devolve o id', () => {
    const db = bancoMigrado();
    const gravado = enviarEmail(
      { para: 'elisa@exemplo.test', template: 'boas_vindas', dados: { nome: 'Elisa', papel: 'cliente' } },
      db,
    );
    expect(gravado.id).toBeGreaterThan(0);
    const email = obterEmail(db, gravado.id);
    expect(email).toMatchObject({
      para: 'elisa@exemplo.test',
      template: 'boas_vindas',
      assunto: 'Boas-vindas, Elisa',
    });
    expect(email?.html).toContain('Olá, Elisa!');
    expect(email?.texto).toContain('Olá, Elisa!');
  });

  it('escapa HTML dos dados', () => {
    const db = bancoMigrado();
    const { id } = enviarEmail(
      {
        para: 'a@exemplo.test',
        template: 'anuncio_recebido',
        dados: { nome: '<script>alert(1)</script>', titulo: 'Bolo & "doce"' },
      },
      db,
    );
    const email = obterEmail(db, id);
    expect(email?.html).not.toContain('<script>');
    expect(email?.html).toContain('&lt;script&gt;');
    expect(email?.html).toContain('Bolo &amp; &quot;doce&quot;');
  });

  it('recusa destinatário fora do domínio .test e não grava nada', () => {
    const db = bancoMigrado();
    expect(() =>
      enviarEmail({ para: 'alguem@example.com', template: 'boas_vindas', dados: { nome: 'X', papel: 'cliente' } }, db),
    ).toThrow(/CHECK/);
    expect(contar(db, 'SELECT count(*) AS n FROM emails')).toBe(0);
  });

  it('recusa modo de e-mail diferente de dev', () => {
    vi.stubEnv('EMAIL_MODO', 'smtp');
    const db = bancoMigrado();
    expect(() =>
      enviarEmail({ para: 'a@exemplo.test', template: 'boas_vindas', dados: { nome: 'X', papel: 'cliente' } }, db),
    ).toThrow(/só existe o modo "dev"/);
  });
});

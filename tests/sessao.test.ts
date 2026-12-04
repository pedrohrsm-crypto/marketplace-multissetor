import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  assinarSessao,
  DURACAO_SESSAO_S,
  obterSegredoSessao,
  SEGREDO_DE_EXEMPLO,
  verificarSessao,
} from '../lib/sessao/assinatura.ts';

const SEGREDO = 'segredo-de-teste-com-mais-de-32-caracteres';
const AGORA = 1_796_000_000;

function trocarCaractere(texto: string, indice: number): string {
  const atual = texto[indice];
  return texto.slice(0, indice) + (atual === 'A' ? 'B' : 'A') + texto.slice(indice + 1);
}

describe('cookie de sessão assinado', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('aceita o cookie que ele mesmo assinou', () => {
    const valor = assinarSessao({ usuarioId: 3, emitidaEm: AGORA }, SEGREDO);
    expect(verificarSessao(valor, SEGREDO, AGORA + 10)).toEqual({ usuarioId: 3, emitidaEm: AGORA });
  });

  it('rejeita payload adulterado (troca de usuário mantendo a assinatura)', () => {
    const valor = assinarSessao({ usuarioId: 3, emitidaEm: AGORA }, SEGREDO);
    const [, assinatura] = valor.split('.');
    const forjado = Buffer.from(JSON.stringify({ u: 1, t: AGORA })).toString('base64url');
    expect(verificarSessao(`${forjado}.${assinatura}`, SEGREDO, AGORA)).toBeNull();
  });

  it('rejeita assinatura adulterada', () => {
    const valor = assinarSessao({ usuarioId: 3, emitidaEm: AGORA }, SEGREDO);
    expect(verificarSessao(trocarCaractere(valor, valor.length - 2), SEGREDO, AGORA)).toBeNull();
  });

  it('rejeita cookie assinado com outro segredo', () => {
    const valor = assinarSessao({ usuarioId: 3, emitidaEm: AGORA }, `${SEGREDO}-outro`);
    expect(verificarSessao(valor, SEGREDO, AGORA)).toBeNull();
  });

  it('rejeita cookie vencido e cookie emitido no futuro', () => {
    const valor = assinarSessao({ usuarioId: 3, emitidaEm: AGORA }, SEGREDO);
    expect(verificarSessao(valor, SEGREDO, AGORA + DURACAO_SESSAO_S + 1)).toBeNull();
    expect(verificarSessao(valor, SEGREDO, AGORA - 3600)).toBeNull();
  });

  it('rejeita valores malformados', () => {
    for (const valor of [undefined, '', 'abc', 'a.b.c', '.', 'eyJ1IjoxfQ.']) {
      expect(verificarSessao(valor, SEGREDO, AGORA)).toBeNull();
    }
  });

  it('rejeita payload assinado mas com usuário inválido', () => {
    const payload = Buffer.from(JSON.stringify({ u: -1, t: AGORA })).toString('base64url');
    const valor = assinarSessao({ usuarioId: 1, emitidaEm: AGORA }, SEGREDO);
    const comPayloadRuim = `${payload}.${valor.split('.')[1]}`;
    expect(verificarSessao(comPayloadRuim, SEGREDO, AGORA)).toBeNull();
  });

  it('lança (não engole) payload ilegível com assinatura válida', () => {
    const payload = Buffer.from('não é json').toString('base64url');
    const assinatura = createHmac('sha256', SEGREDO).update(payload).digest('base64url');
    expect(() => verificarSessao(`${payload}.${assinatura}`, SEGREDO, AGORA)).toThrow(/payload ilegível/);
  });

  it('exige SESSION_SECRET em produção e com tamanho mínimo', () => {
    vi.stubEnv('SESSION_SECRET', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => obterSegredoSessao()).toThrow(/obrigatório em produção/);
    vi.stubEnv('SESSION_SECRET', 'curto');
    expect(() => obterSegredoSessao()).toThrow(/32 caracteres/);
    vi.stubEnv('SESSION_SECRET', SEGREDO);
    expect(obterSegredoSessao()).toBe(SEGREDO);
  });

  it('em produção recusa o valor de exemplo do .env.example (também com espaços ao redor)', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SESSION_SECRET', SEGREDO_DE_EXEMPLO);
    expect(() => obterSegredoSessao()).toThrow(/valor de exemplo/);
    vi.stubEnv('SESSION_SECRET', `  ${SEGREDO_DE_EXEMPLO}  `);
    expect(() => obterSegredoSessao()).toThrow(/valor de exemplo/);
  });

  it('fora de produção aceita o valor de exemplo (desenvolvimento local)', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('SESSION_SECRET', SEGREDO_DE_EXEMPLO);
    expect(obterSegredoSessao()).toBe(SEGREDO_DE_EXEMPLO);
  });

  it('o valor de exemplo exportado é o mesmo do .env.example', () => {
    const exemplo = readFileSync(new URL('../.env.example', import.meta.url), 'utf8');
    expect(exemplo).toContain(`SESSION_SECRET=${SEGREDO_DE_EXEMPLO}`);
  });
});

// Assinatura e verificação do cookie de sessão de demonstração (HMAC-SHA256).
// Módulo puro (sem Next): testável no Vitest e usado por lib/sessao/index.ts.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { modoDemo } from '../demo.ts';

export const NOME_COOKIE_SESSAO = 'sessao_demo';
/** Validade da sessão: 7 dias. */
export const DURACAO_SESSAO_S = 60 * 60 * 24 * 7;
const TAMANHO_MINIMO_SEGREDO = 32;
/** Valor de `SESSION_SECRET` do `.env.example`: público no repositório, nunca serve em produção. */
export const SEGREDO_DE_EXEMPLO = 'troque-por-um-texto-aleatorio-longo';

export type DadosSessao = {
  usuarioId: number;
  /** Instante de emissão, em segundos desde a época Unix. */
  emitidaEm: number;
};

function hmac(conteudo: string, segredo: string): Buffer {
  return createHmac('sha256', segredo).update(conteudo).digest();
}

/** Gera o valor do cookie: `<payload base64url>.<hmac base64url>`. */
export function assinarSessao(dados: DadosSessao, segredo: string): string {
  const payload = Buffer.from(JSON.stringify({ u: dados.usuarioId, t: dados.emitidaEm })).toString(
    'base64url',
  );
  return `${payload}.${hmac(payload, segredo).toString('base64url')}`;
}

/**
 * Confere assinatura (em tempo constante), formato e validade.
 * Devolve `null` para qualquer cookie ausente, adulterado, malformado ou vencido.
 */
export function verificarSessao(
  valor: string | undefined,
  segredo: string,
  agoraS: number = Math.floor(Date.now() / 1000),
): DadosSessao | null {
  if (!valor) return null;
  const partes = valor.split('.');
  if (partes.length !== 2) return null;
  const [payload, assinatura] = partes as [string, string];

  const esperada = hmac(payload, segredo);
  const recebida = Buffer.from(assinatura, 'base64url');
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) {
    return null;
  }

  let bruto: unknown;
  try {
    bruto = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch (erro) {
    // A assinatura confere, então o payload veio de quem tem o segredo: JSON inválido aqui
    // é defeito nosso (ou segredo vazado), não cookie adulterado. Não engolir.
    throw new Error('Cookie de sessão com assinatura válida e payload ilegível.', { cause: erro });
  }
  if (typeof bruto !== 'object' || bruto === null) return null;
  const { u, t } = bruto as { u?: unknown; t?: unknown };
  if (!Number.isSafeInteger(u) || (u as number) <= 0) return null;
  if (!Number.isSafeInteger(t)) return null;
  const emitidaEm = t as number;
  // Vencida, ou emitida no futuro (relógio adulterado): rejeita.
  if (emitidaEm > agoraS + 60 || agoraS - emitidaEm > DURACAO_SESSAO_S) return null;

  return { usuarioId: u as number, emitidaEm };
}

const globalComSegredo = globalThis as typeof globalThis & { __segredoSessaoDev?: string };

/** Produção e modo demo (F8, publicado) exigem um `SESSION_SECRET` próprio, nunca o de exemplo. */
function exigeSegredoProprio(): boolean {
  return process.env.NODE_ENV === 'production' || modoDemo();
}

/**
 * Segredo do cookie. Em produção e no modo demo, `SESSION_SECRET` é obrigatório (mínimo 32 caracteres).
 * Fora de produção, sem a variável, usa um segredo aleatório do processo: as sessões
 * caem quando o servidor reinicia, o que é aceitável em desenvolvimento.
 */
export function obterSegredoSessao(): string {
  const segredo = process.env.SESSION_SECRET?.trim();
  if (segredo) {
    if (segredo.length < TAMANHO_MINIMO_SEGREDO) {
      throw new Error(`SESSION_SECRET precisa de pelo menos ${TAMANHO_MINIMO_SEGREDO} caracteres.`);
    }
    if (exigeSegredoProprio() && segredo === SEGREDO_DE_EXEMPLO) {
      throw new Error('SESSION_SECRET está com o valor de exemplo do .env.example: gere um segredo próprio.');
    }
    return segredo;
  }
  if (exigeSegredoProprio()) {
    throw new Error('SESSION_SECRET é obrigatório em produção e no modo demo (veja .env.example).');
  }
  globalComSegredo.__segredoSessaoDev ??= randomBytes(32).toString('base64url');
  return globalComSegredo.__segredoSessaoDev;
}

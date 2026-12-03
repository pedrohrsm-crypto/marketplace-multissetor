// Sessão de demonstração no servidor: cookie assinado, httpOnly, SameSite=Lax.
// Só para Server Components, Server Functions e Route Handlers (usa next/headers).
import { cookies } from 'next/headers';
import { forbidden, redirect } from 'next/navigation';
import { bancoDaRequisicao } from '../db/requisicao.ts';
import { obterUsuario, type Papel, type Usuario } from '../db/consultas.ts';
import {
  assinarSessao,
  DURACAO_SESSAO_S,
  NOME_COOKIE_SESSAO,
  obterSegredoSessao,
  verificarSessao,
} from './assinatura.ts';

export type Sessao = { usuario: Usuario; emitidaEm: number };

/** Sessão do pedido atual, ou `null` (sem cookie, cookie inválido ou usuário inexistente). */
export async function obterSessao(): Promise<Sessao | null> {
  const loja = await cookies();
  const dados = verificarSessao(loja.get(NOME_COOKIE_SESSAO)?.value, obterSegredoSessao());
  if (!dados) return null;
  const usuario = obterUsuario(await bancoDaRequisicao(), dados.usuarioId);
  if (!usuario) return null;
  return { usuario, emitidaEm: dados.emitidaEm };
}

/**
 * Exige um dos papéis. Sem sessão → redireciona para /entrar; papel errado → 403 (forbidden()).
 * Chame no caminho de renderização (página, layout, Server Function ou Route Handler).
 */
export async function exigirPapel(...papeis: [Papel, ...Papel[]]): Promise<Sessao> {
  const sessao = await obterSessao();
  if (!sessao) redirect('/entrar');
  if (!papeis.includes(sessao.usuario.papel)) forbidden();
  return sessao;
}

/**
 * `Secure` segue o esquema de `APP_URL`; sem ela, liga em produção.
 * (O e2e roda `next start` em http://localhost com APP_URL http, por isso não basta NODE_ENV.)
 */
function cookieSeguro(): boolean {
  const url = process.env.APP_URL?.trim();
  if (url) return url.startsWith('https://');
  return process.env.NODE_ENV === 'production';
}

/** Abre a sessão do usuário (só em Server Function ou Route Handler). */
export async function iniciarSessao(usuarioId: number): Promise<void> {
  const valor = assinarSessao(
    { usuarioId, emitidaEm: Math.floor(Date.now() / 1000) },
    obterSegredoSessao(),
  );
  const loja = await cookies();
  loja.set(NOME_COOKIE_SESSAO, valor, {
    httpOnly: true,
    sameSite: 'lax',
    secure: cookieSeguro(),
    path: '/',
    maxAge: DURACAO_SESSAO_S,
  });
}

/**
 * Encerra a sessão no navegador (só em Server Function ou Route Handler).
 * Sem revogação no servidor: um valor copiado antes do "Sair" vale até vencer (7 dias).
 * Aceito para o login de demonstração, que não protege dado real.
 */
export async function encerrarSessao(): Promise<void> {
  const loja = await cookies();
  loja.delete(NOME_COOKIE_SESSAO);
}

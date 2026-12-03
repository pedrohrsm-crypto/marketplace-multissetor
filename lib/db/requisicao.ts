// Banco para Server Components, Server Functions e Route Handlers.
// node:sqlite é síncrono: sem `connection()`, o Next executa a consulta durante a
// pré-renderização do build (quando o banco nem existe no CI). Aguardar `connection()`
// adia a leitura para a requisição. Telas e componentes usam ESTA função, nunca
// `obterBanco()` direto (regra de lint em eslint.config.mjs).
import { connection } from 'next/server';
import { obterBanco, type Banco } from './index.ts';

export async function bancoDaRequisicao(): Promise<Banco> {
  await connection();
  return obterBanco();
}

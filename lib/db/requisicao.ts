// Banco para Server Components, Server Functions e Route Handlers.
// node:sqlite é síncrono: sem `connection()`, o Next executa a consulta durante a
// pré-renderização do build (quando o banco nem existe no CI). Aguardar `connection()`
// adia a leitura para a requisição. Telas e componentes usam ESTA função, nunca
// `obterBanco()` direto (regra de lint em eslint.config.mjs).
// F8: no modo demo (`DEMO_SOMENTE_LEITURA=1`) o banco é o da memória, só leitura (lib/db/demo.ts).
import { connection } from 'next/server';
import { modoDemo } from '../demo.ts';
import { obterBancoDemo } from './demo.ts';
import { obterBanco, type Banco } from './index.ts';

export async function bancoDaRequisicao(): Promise<Banco> {
  await connection();
  return modoDemo() ? obterBancoDemo() : obterBanco();
}

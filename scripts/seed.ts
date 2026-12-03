// npm run db:seed — semeia os dados de demonstração (banco migrado e vazio).
import { abrirBanco, caminhoDoBanco } from '../lib/db/index.ts';
import { semear } from '../lib/db/seed.ts';

const caminho = caminhoDoBanco();
const db = abrirBanco(caminho);
try {
  const resumo = semear(db);
  console.log(`Seed aplicado em ${caminho}:`, resumo);
} finally {
  db.close();
}

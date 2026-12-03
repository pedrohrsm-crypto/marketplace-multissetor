// npm run db:reset — apaga o arquivo do banco, aplica todas as migrations e semeia do zero.
import { rmSync } from 'node:fs';
import { abrirBanco, caminhoDoBanco } from '../lib/db/index.ts';
import { aplicarMigracoes } from '../lib/db/migracoes.ts';
import { semear } from '../lib/db/seed.ts';

const caminho = caminhoDoBanco();
if (caminho !== ':memory:') {
  for (const sufixo of ['', '-wal', '-shm', '-journal']) {
    rmSync(`${caminho}${sufixo}`, { force: true });
  }
}
const db = abrirBanco(caminho);
try {
  const aplicadas = aplicarMigracoes(db);
  const resumo = semear(db);
  console.log(`Banco recriado em ${caminho}. Migrations: ${aplicadas.join(', ')}. Seed:`, resumo);
} finally {
  db.close();
}

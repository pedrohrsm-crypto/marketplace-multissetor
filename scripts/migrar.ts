// npm run db:migrar — aplica as migrations pendentes no banco de DATABASE_PATH.
import { abrirBanco, caminhoDoBanco } from '../lib/db/index.ts';
import { aplicarMigracoes } from '../lib/db/migracoes.ts';

const caminho = caminhoDoBanco();
const db = abrirBanco(caminho);
try {
  const aplicadas = aplicarMigracoes(db);
  console.log(
    aplicadas.length
      ? `Migrations aplicadas em ${caminho}: ${aplicadas.join(', ')}`
      : `Nenhuma migration pendente em ${caminho}.`,
  );
} finally {
  db.close();
}

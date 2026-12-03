import type { Banco } from '../lib/db/index.ts';
import { semear } from '../lib/db/seed.ts';
import { bancoMigrado } from './ajuda.ts';

/** Banco em memória migrado e semeado, com ids úteis do seed. */
export function bancoSemeado(): {
  db: Banco;
  elisa: number;
  fabio: number;
  bruno: number;
  marmita: number;
  montagem: number;
  chale: number;
  pendente: number;
} {
  const db = bancoMigrado();
  semear(db);
  const usuario = (email: string) => Number(db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)?.id);
  const anuncio = (titulo: string) => Number(db.prepare('SELECT id FROM anuncios WHERE titulo = ?').get(titulo)?.id);
  return {
    db,
    elisa: usuario('elisa@exemplo.test'),
    fabio: usuario('fabio@exemplo.test'),
    bruno: usuario('bruno.comida@exemplo.test'),
    marmita: anuncio('Marmita de frango com legumes'),
    montagem: anuncio('Montagem de móveis'),
    chale: anuncio('Chalé na serra para 4 pessoas'),
    pendente: anuncio('Kit sopa da semana'),
  };
}

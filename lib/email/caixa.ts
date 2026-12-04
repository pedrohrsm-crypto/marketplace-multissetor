// Leitura da caixa de saída de desenvolvimento com filtro por destinatário (F5, /dev/emails).
import type { Banco } from '../db/index.ts';
import { inteiro, texto } from '../db/consultas.ts';

/** Destinatários distintos que já receberam algo, em ordem alfabética. */
export function listarDestinatarios(db: Banco): string[] {
  return db
    .prepare('SELECT DISTINCT para FROM emails ORDER BY para')
    .all()
    .map((linha) => texto(linha, 'para'));
}

export type EmailDaCaixa = { id: number; para: string; assunto: string; template: string; criadoEm: string };

/** E-mails mais recentes primeiro; `para` (igualdade exata) restringe a um destinatário. */
export function listarEmailsDaCaixa(db: Banco, para: string | null, limite = 100): EmailDaCaixa[] {
  const linhas =
    para === null
      ? db
          .prepare(
            `SELECT id, para, assunto, template, criado_em FROM emails
             ORDER BY criado_em DESC, id DESC LIMIT ?`,
          )
          .all(limite)
      : db
          .prepare(
            `SELECT id, para, assunto, template, criado_em FROM emails WHERE para = ?
             ORDER BY criado_em DESC, id DESC LIMIT ?`,
          )
          .all(para, limite);
  return linhas.map((linha) => ({
    id: inteiro(linha, 'id'),
    para: texto(linha, 'para'),
    assunto: texto(linha, 'assunto'),
    template: texto(linha, 'template'),
    criadoEm: texto(linha, 'criado_em'),
  }));
}

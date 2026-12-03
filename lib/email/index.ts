// Adaptador de e-mail. Único modo: `dev` — grava na tabela `emails` (caixa de saída de
// desenvolvimento, visível em /dev/emails). Nenhum envio real existe neste projeto.
import { inserir, obterBanco, type Banco } from '../db/index.ts';
import { templatesEmail, type DadosTemplate, type NomeTemplate } from './templates.ts';

export type EntradaEmail<T extends NomeTemplate> = {
  para: string;
  template: T;
  dados: DadosTemplate<T>;
};

export type EmailGravado = { id: number; para: string; assunto: string; template: NomeTemplate };

function modoEmail(): 'dev' {
  const modo = process.env.EMAIL_MODO?.trim() || 'dev';
  if (modo !== 'dev') {
    throw new Error(`EMAIL_MODO="${modo}" não é suportado: só existe o modo "dev" (caixa de saída local).`);
  }
  return modo;
}

/**
 * Renderiza o template e grava o e-mail na caixa de saída, conferindo a escrita.
 * `db` é opcional: o app usa a conexão compartilhada; testes e seed passam a sua.
 */
export function enviarEmail<T extends NomeTemplate>(
  entrada: EntradaEmail<T>,
  db: Banco = obterBanco(),
): EmailGravado {
  modoEmail();
  const renderizar = templatesEmail[entrada.template] as (dados: DadosTemplate<T>) => {
    assunto: string;
    html: string;
    texto: string;
  };
  const { assunto, html, texto } = renderizar(entrada.dados);
  const id = inserir(
    db,
    `INSERT INTO emails (para, assunto, html, texto, template)
     VALUES (:para, :assunto, :html, :texto, :template)`,
    { para: entrada.para, assunto, html, texto, template: entrada.template },
    `gravar e-mail "${entrada.template}"`,
  );
  return { id, para: entrada.para, assunto, template: entrada.template };
}

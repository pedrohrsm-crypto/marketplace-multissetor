// Moldura única dos e-mails transacionais (F5): HTML simples e texto puro saem da MESMA estrutura,
// então o texto nunca diverge do HTML. Marca genérica do produto, nada de marca real.
// Cores: e-mail não herda o CSS do app, então os tokens são declarados no próprio documento,
// com par claro/escuro (`prefers-color-scheme`). Tamanhos em rem/em.

export type EmailRenderizado = { assunto: string; html: string; texto: string };

/** Escapa texto para HTML. Todo dado variável passa por aqui antes de entrar no HTML. */
export function escaparHtml(valor: string): string {
  return valor
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export const NOME_PRODUTO = 'Marketplace Multissetor';
const AVISO_DEMO = 'Mensagem de demonstração do Marketplace Multissetor. Nenhum e-mail real foi enviado.';

/** Realce opcional logo abaixo do texto de abertura (ex.: motivo da rejeição). */
export type DestaqueEmail = { tom: 'ok' | 'aviso' | 'erro'; rotulo?: string; texto: string };

export type EstruturaEmail = {
  assunto: string;
  /** Título (h1) do corpo; costuma repetir o assunto. */
  titulo: string;
  /** Primeiro parágrafo: a saudação e o fato principal. */
  abertura: string;
  destaque?: DestaqueEmail;
  /** Pares rótulo/valor mostrados como tabela de dados (valor já formatado, sem HTML). */
  detalhes?: readonly (readonly [rotulo: string, valor: string])[];
  /** Parágrafos finais (próximos passos). */
  fecho?: readonly string[];
};

// Clientes de e-mail (Gmail, Outlook) ignoram variáveis CSS: os valores vão literais nas regras.
// Os dois conjuntos abaixo são os tokens de cor do e-mail, claro e escuro.
const CLARO = {
  fundo: 'hsl(40 33% 96%)', cartao: 'hsl(0 0% 100%)', texto: 'hsl(220 20% 14%)', suave: 'hsl(220 10% 36%)',
  borda: 'hsl(220 12% 82%)', marca: 'hsl(168 76% 24%)', marcaTexto: 'hsl(0 0% 100%)',
  okFundo: 'hsl(145 50% 93%)', ok: 'hsl(145 63% 24%)', avisoFundo: 'hsl(45 100% 90%)', aviso: 'hsl(35 80% 20%)',
  erroFundo: 'hsl(0 80% 96%)', erro: 'hsl(0 70% 38%)',
} as const;
const ESCURO: { [K in keyof typeof CLARO]: string } = {
  fundo: 'hsl(222 22% 10%)', cartao: 'hsl(222 18% 14%)', texto: 'hsl(40 20% 94%)', suave: 'hsl(220 12% 72%)',
  borda: 'hsl(222 12% 30%)', marca: 'hsl(168 60% 52%)', marcaTexto: 'hsl(222 30% 8%)',
  okFundo: 'hsl(145 35% 16%)', ok: 'hsl(145 55% 66%)', avisoFundo: 'hsl(40 50% 18%)', aviso: 'hsl(45 90% 82%)',
  erroFundo: 'hsl(0 40% 18%)', erro: 'hsl(0 80% 72%)',
};

function regrasDeCor(c: { [K in keyof typeof CLARO]: string }): string {
  return [
    `body{background:${c.fundo};color:${c.texto}}`,
    `.cartao{background:${c.cartao};border-color:${c.borda}}`,
    `.marca{background:${c.marca};color:${c.marcaTexto}}`,
    `.destaque--ok{background:${c.okFundo};color:${c.ok}}`,
    `.destaque--aviso{background:${c.avisoFundo};color:${c.aviso}}`,
    `.destaque--erro{background:${c.erroFundo};color:${c.erro}}`,
    `th,td{border-color:${c.borda}}`,
    `th{color:${c.suave}}`,
    `.rodape{border-color:${c.borda};color:${c.suave}}`,
  ].join('\n');
}

const ESTILO = `
body{margin:0;padding:1rem;font:1rem/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
.cartao{max-width:36rem;margin:0 auto;border:.0625rem solid;border-radius:.5rem;overflow:hidden}
.marca{margin:0;padding:.75rem 1.25rem;font-weight:700}
.corpo{padding:1.25rem}
h1{margin:0 0 .75rem;font-size:1.375rem;line-height:1.25}
p{margin:0 0 .75rem}
.destaque{margin:0 0 1rem;padding:.75rem 1rem;border-radius:.5rem;border-left:.25rem solid currentColor}
table{width:100%;border-collapse:collapse;margin:0 0 1rem}
th,td{padding:.375rem 0;border-bottom:.0625rem solid;text-align:left;vertical-align:top}
th{width:40%;padding-right:.75rem;font-weight:600}
.rodape{margin:0;padding:.75rem 1.25rem;border-top:.0625rem solid;font-size:.875rem}
${regrasDeCor(CLARO)}
@media (prefers-color-scheme:dark){
${regrasDeCor(ESCURO)}
}
`.trim();

export function montarEmail(e: EstruturaEmail): EmailRenderizado {
  const destaque = e.destaque
    ? `<p class="destaque destaque--${e.destaque.tom}">${e.destaque.rotulo ? `<strong>${escaparHtml(e.destaque.rotulo)}:</strong> ` : ''}${escaparHtml(e.destaque.texto)}</p>`
    : '';
  const detalhes =
    e.detalhes && e.detalhes.length > 0
      ? `<table>${e.detalhes
          .map(([rotulo, valor]) => `<tr><th scope="row">${escaparHtml(rotulo)}</th><td>${escaparHtml(valor)}</td></tr>`)
          .join('')}</table>`
      : '';
  const fecho = (e.fecho ?? []).map((p) => `<p>${escaparHtml(p)}</p>`).join('\n');
  const html = [
    '<!doctype html>',
    '<html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    `<title>${escaparHtml(e.assunto)}</title>`,
    `<style>${ESTILO}</style></head>`,
    `<body><div class="cartao"><p class="marca">${NOME_PRODUTO}</p>`,
    `<div class="corpo"><h1>${escaparHtml(e.titulo)}</h1>`,
    `<p>${escaparHtml(e.abertura)}</p>`,
    destaque,
    detalhes,
    fecho,
    '</div>',
    `<p class="rodape">${AVISO_DEMO}</p></div></body></html>`,
  ]
    .filter((parte) => parte !== '')
    .join('\n');

  const texto = [
    e.titulo,
    '',
    e.abertura,
    ...(e.destaque ? ['', e.destaque.rotulo ? `${e.destaque.rotulo}: ${e.destaque.texto}` : e.destaque.texto] : []),
    ...(e.detalhes && e.detalhes.length > 0 ? ['', ...e.detalhes.map(([rotulo, valor]) => `${rotulo}: ${valor}`)] : []),
    ...(e.fecho && e.fecho.length > 0 ? ['', ...e.fecho] : []),
    '',
    '--',
    AVISO_DEMO,
  ].join('\n');
  return { assunto: e.assunto, html, texto };
}

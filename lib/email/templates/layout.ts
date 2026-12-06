// Moldura única dos e-mails transacionais (F5): HTML simples e texto puro saem da MESMA estrutura,
// então o texto nunca diverge do HTML. Marca genérica do produto, nada de marca real.
// Cores: e-mail não herda o CSS do app, então os tokens são declarados no próprio documento,
// com par claro/escuro (`prefers-color-scheme`). Tamanhos em rem/em. Cabeçalho (V4): faixa tricolor de 4 px
// e, quando o setor é informado, a pílula do setor.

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
  /** Setor do anúncio: quando informado, o cabeçalho mostra a pílula do setor ao lado da marca. */
  setor?: SetorEmail;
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
// Os dois conjuntos abaixo são os tokens de cor do e-mail, claro e escuro, com os valores do guia visual
// (docs/GUIA-VISUAL.md). É o único lugar do e-mail onde cor é escrita; o resto usa estas constantes.
const CLARO = {
  fundo: '#fbf7f0', cartao: '#ffffff', texto: '#1b1f2a', suave: '#4a5263',
  borda: '#e3dccf', marca: '#4b2fbf', marcaTexto: '#ffffff',
  okFundo: '#eeeafb', ok: '#4b2fbf', avisoFundo: '#f3eee4', aviso: '#1b1f2a',
  erroFundo: '#fbeae8', erro: '#b3261e',
  comida: '#b93a0e', servicos: '#0b6a86', aluguel: '#23744a', setorTexto: '#fbf7f0',
} as const;
const ESCURO: { [K in keyof typeof CLARO]: string } = {
  fundo: '#14161f', cartao: '#1e2130', texto: '#f5f1e8', suave: '#b4bac8',
  borda: '#2c3042', marca: '#b9a8ff', marcaTexto: '#14161f',
  okFundo: '#262840', ok: '#b9a8ff', avisoFundo: '#2a2d3e', aviso: '#f5f1e8',
  erroFundo: '#3a1f25', erro: '#ff8a8a',
  comida: '#ff8f66', servicos: '#5cc6e4', aluguel: '#6cd19a', setorTexto: '#14161f',
};

/** Setores que o cabeçalho do e-mail sabe desenhar: pílula com o nome do setor (cor + rótulo, nunca só cor). */
export const SETORES_EMAIL = {
  comida: 'Comida',
  servicos: 'Serviços',
  aluguel: 'Aluguel por temporada',
} as const;
export type SetorEmail = keyof typeof SETORES_EMAIL;

function regrasDeCor(c: { [K in keyof typeof CLARO]: string }): string {
  return [
    `body{background:${c.fundo};color:${c.texto}}`,
    `.cartao{background:${c.cartao};border-color:${c.borda}}`,
    `.marca{background:${c.marca};color:${c.marcaTexto}}`,
    `.faixa .f1{background:${c.comida}}`,
    `.faixa .f2{background:${c.servicos}}`,
    `.faixa .f3{background:${c.aluguel}}`,
    `.pilula{color:${c.setorTexto}}`,
    `.pilula--comida{background:${c.comida}}`,
    `.pilula--servicos{background:${c.servicos}}`,
    `.pilula--aluguel{background:${c.aluguel}}`,
    `.destaque--ok::before{content:'✓ '}`,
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
.faixa{display:block;font-size:0;line-height:0;white-space:nowrap}
.faixa span{display:inline-block;width:33.333%;height:.25rem}
.marca{margin:0;padding:.75rem 1.25rem;font-weight:700}
.pilula{display:inline-block;margin-left:.75rem;padding:.125rem .75rem;border-radius:62.5rem;font-size:.8125rem;font-weight:600;vertical-align:middle}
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
  const pilula = e.setor ? `<span class="pilula pilula--${e.setor}">${escaparHtml(SETORES_EMAIL[e.setor])}</span>` : '';
  const fecho = (e.fecho ?? []).map((p) => `<p>${escaparHtml(p)}</p>`).join('\n');
  const html = [
    '<!doctype html>',
    '<html lang="pt-BR"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="color-scheme" content="light dark">',
    `<title>${escaparHtml(e.assunto)}</title>`,
    `<style>${ESTILO}</style></head>`,
    `<body><div class="cartao"><div class="faixa"><span class="f1"></span><span class="f2"></span><span class="f3"></span></div>`,
    `<p class="marca">${NOME_PRODUTO}${pilula}</p>`,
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

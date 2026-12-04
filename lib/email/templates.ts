// Templates de e-mail transacional. Cada template declara o tipo dos seus dados;
// `enviarEmail` só aceita um nome daqui com os dados certos (framework 05 §6).
// Frentes seguintes acrescentam templates neste mapa.

// F5: o tipo e o escape de HTML moram em templates/layout.ts (uma definição só).
import { escaparHtml, type EmailRenderizado } from './templates/layout.ts';
import { anuncioAprovado, anuncioRejeitado } from './templates/anuncio.ts';
import { novaVenda, pedidoConfirmado } from './templates/pedido.ts';
import { reservaConfirmada } from './templates/reserva.ts';

export { escaparHtml, type EmailRenderizado };

function envelope(titulo: string, paragrafos: string[]): string {
  const corpo = paragrafos.map((p) => `<p>${escaparHtml(p)}</p>`).join('\n');
  return [
    '<!doctype html>',
    '<html lang="pt-BR"><head><meta charset="utf-8">',
    `<title>${escaparHtml(titulo)}</title></head>`,
    `<body><h1>${escaparHtml(titulo)}</h1>`,
    corpo,
    '<p><small>Mensagem de demonstração do Marketplace Multissetor. Nenhum e-mail real foi enviado.</small></p>',
    '</body></html>',
  ].join('\n');
}

function renderizar(assunto: string, paragrafos: string[]): EmailRenderizado {
  return {
    assunto,
    html: envelope(assunto, paragrafos),
    texto: [...paragrafos, '', 'Mensagem de demonstração. Nenhum e-mail real foi enviado.'].join('\n'),
  };
}

const templatesBase = {
  boas_vindas: (dados: { nome: string; papel: string }) =>
    renderizar(`Boas-vindas, ${dados.nome}`, [
      `Olá, ${dados.nome}! Seu perfil de demonstração (${dados.papel}) está pronto.`,
      'Use a página Entrar para trocar de perfil a qualquer momento.',
    ]),
  anuncio_recebido: (dados: { nome: string; titulo: string }) =>
    renderizar(`Anúncio recebido: ${dados.titulo}`, [
      `Olá, ${dados.nome}. Recebemos o anúncio "${dados.titulo}".`,
      'Ele fica pendente até a aprovação do administrador.',
    ]),
} satisfies Record<string, (dados: never) => EmailRenderizado>;

// F5 painel-anunciante: modelos HTML+texto completos (templates/). Mesmos nomes e dados das
// chamadas existentes a `enviarEmail` (os genéricos de moderação e de pedido foram removidos de
// `templatesBase`). `reserva_confirmada` é chamado pela F4.
export const templatesEmail = {
  ...templatesBase,
  anuncio_aprovado: anuncioAprovado,
  anuncio_rejeitado: anuncioRejeitado,
  pedido_confirmado: pedidoConfirmado,
  nova_venda: novaVenda,
  reserva_confirmada: reservaConfirmada,
} satisfies Record<string, (dados: never) => EmailRenderizado>;

export type NomeTemplate = keyof typeof templatesEmail;
export type DadosTemplate<T extends NomeTemplate> = Parameters<(typeof templatesEmail)[T]>[0];

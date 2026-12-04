// Templates de e-mail transacional. Cada template declara o tipo dos seus dados;
// `enviarEmail` só aceita um nome daqui com os dados certos (framework 05 §6).
// Frentes seguintes acrescentam templates neste mapa.

import { formatarCentavos, formatarDataIso } from '../formato.ts';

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

export const templatesEmail = {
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
  anuncio_aprovado: (dados: { nome: string; titulo: string }) =>
    renderizar(`Anúncio aprovado: ${dados.titulo}`, [
      `Olá, ${dados.nome}. O anúncio "${dados.titulo}" foi aprovado pela administração.`,
      'Ele já aparece no catálogo do setor.',
    ]),
  anuncio_rejeitado: (dados: { nome: string; titulo: string; motivo: string }) =>
    renderizar(`Anúncio rejeitado: ${dados.titulo}`, [
      `Olá, ${dados.nome}. O anúncio "${dados.titulo}" não foi aprovado.`,
      `Motivo: ${dados.motivo}`,
      'Ajuste o que foi apontado e cadastre o anúncio de novo.',
    ]),
  // Checkout (F3, #3): enviados na mesma transação que muda o pedido para "pago".
  pedido_confirmado: (dados: { nome: string; titulo: string; pedidoId: number; total: string }) =>
    renderizar(`Pedido nº ${dados.pedidoId} confirmado`, [
      `Olá, ${dados.nome}. Recebemos o pagamento do pedido nº ${dados.pedidoId}.`,
      `Anúncio: ${dados.titulo}. Total pago: ${dados.total}.`,
      'Acompanhe seus pedidos na página Meus pedidos.',
    ]),
  nova_venda: (dados: { nome: string; titulo: string; pedidoId: number; total: string; liquido: string }) =>
    renderizar(`Nova venda: pedido nº ${dados.pedidoId}`, [
      `Olá, ${dados.nome}. O pedido nº ${dados.pedidoId} de "${dados.titulo}" foi pago.`,
      `Valor da venda: ${dados.total}. Você recebe ${dados.liquido}, já descontada a taxa da plataforma.`,
    ]),
  // F4 calendario: reserva de aluguel paga (modelo genérico; o visual é da F5). Contrato fixado pelo PM:
  // datas ISO `AAAA-MM-DD` como as colunas do pedido, total em centavos.
  reserva_confirmada: (dados: {
    nome: string;
    pedidoId: number;
    tituloAnuncio: string;
    dataInicio: string;
    dataFim: string;
    noites: number;
    totalCentavos: number;
  }) =>
    renderizar(`Reserva confirmada: ${dados.tituloAnuncio}`, [
      `Olá, ${dados.nome}. Recebemos o pagamento do pedido nº ${dados.pedidoId}: sua reserva está confirmada.`,
      `Entrada em ${formatarDataIso(dados.dataInicio)} e saída em ${formatarDataIso(dados.dataFim)} (${dados.noites} noite(s)). Total pago: ${formatarCentavos(dados.totalCentavos)}.`,
      'Acompanhe seus pedidos na página Meus pedidos.',
    ]),
} satisfies Record<string, (dados: never) => EmailRenderizado>;

export type NomeTemplate = keyof typeof templatesEmail;
export type DadosTemplate<T extends NomeTemplate> = Parameters<(typeof templatesEmail)[T]>[0];

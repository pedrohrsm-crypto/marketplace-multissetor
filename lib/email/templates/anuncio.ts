// E-mails de moderação de anúncio (F2 chama; modelo visual da F5).
import { montarEmail, type EmailRenderizado } from './layout.ts';

export function anuncioAprovado(dados: { nome: string; titulo: string }): EmailRenderizado {
  return montarEmail({
    assunto: `Anúncio aprovado: ${dados.titulo}`,
    titulo: 'Seu anúncio foi aprovado',
    abertura: `Olá, ${dados.nome}. O anúncio "${dados.titulo}" foi aprovado pela administração.`,
    destaque: { tom: 'ok', rotulo: 'Situação', texto: 'Aprovado — já aparece no catálogo do setor.' },
    detalhes: [['Anúncio', dados.titulo]],
    fecho: ['Acompanhe as vendas no seu painel de anunciante.'],
  });
}

export function anuncioRejeitado(dados: { nome: string; titulo: string; motivo: string }): EmailRenderizado {
  return montarEmail({
    assunto: `Anúncio rejeitado: ${dados.titulo}`,
    titulo: 'Seu anúncio não foi aprovado',
    abertura: `Olá, ${dados.nome}. O anúncio "${dados.titulo}" não foi aprovado.`,
    destaque: { tom: 'erro', rotulo: 'Motivo', texto: dados.motivo },
    detalhes: [['Anúncio', dados.titulo]],
    fecho: ['Ajuste o que foi apontado e cadastre o anúncio de novo.'],
  });
}

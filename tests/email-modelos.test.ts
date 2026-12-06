import { describe, expect, it } from 'vitest';
import { obterEmail } from '../lib/db/consultas.ts';
import { listarDestinatarios, listarEmailsDaCaixa } from '../lib/email/caixa.ts';
import { enviarEmail } from '../lib/email/index.ts';
import { templatesEmail } from '../lib/email/templates.ts';
import { montarEmail } from '../lib/email/templates/layout.ts';
import { bancoMigrado } from './ajuda.ts';

// Campos obrigatórios de cada modelo: precisam aparecer no HTML e no texto.
const CASOS = [
  {
    nome: 'anuncio_aprovado',
    dados: { nome: 'Bruno', titulo: 'Bolo de cenoura' },
    campos: ['Bruno', 'Bolo de cenoura', 'aprovado'],
    assunto: 'Anúncio aprovado: Bolo de cenoura',
  },
  {
    nome: 'anuncio_rejeitado',
    dados: { nome: 'Carla', titulo: 'Faço de tudo', motivo: 'Descrição insuficiente.' },
    campos: ['Carla', 'Faço de tudo', 'Descrição insuficiente.', 'Motivo'],
    assunto: 'Anúncio rejeitado: Faço de tudo',
  },
  {
    nome: 'pedido_confirmado',
    dados: { nome: 'Elisa', titulo: 'Marmita de frango', pedidoId: 42, total: 'R$ 57,80' },
    campos: ['Elisa', 'Marmita de frango', '42', 'R$ 57,80'],
    assunto: 'Pedido nº 42 confirmado',
  },
  {
    nome: 'nova_venda',
    dados: { nome: 'Bruno', titulo: 'Marmita de frango', pedidoId: 42, total: 'R$ 57,80', liquido: 'R$ 50,86' },
    campos: ['Bruno', 'Marmita de frango', '42', 'R$ 57,80', 'R$ 50,86'],
    assunto: 'Nova venda: pedido nº 42',
  },
  {
    nome: 'reserva_confirmada',
    dados: {
      nome: 'Elisa',
      tituloAnuncio: 'Chalé na serra',
      pedidoId: 7,
      dataInicio: '2026-12-24',
      dataFim: '2026-12-27',
      noites: 3,
      totalCentavos: 126000,
    },
    campos: ['Elisa', 'Chalé na serra', '7', '24/12/2026', '27/12/2026', '3', '1.260,00'],
    assunto: 'Reserva confirmada: Chalé na serra',
  },
] as const;

describe('modelos de e-mail (F5)', () => {
  it.each(CASOS)('$nome: HTML e texto trazem todos os campos obrigatórios', ({ nome, dados, campos, assunto }) => {
    const render = templatesEmail[nome] as (d: typeof dados) => { assunto: string; html: string; texto: string };
    const email = render(dados);
    expect(email.assunto).toBe(assunto);
    for (const campo of campos) {
      expect(email.html, `html sem "${campo}"`).toContain(campo);
      expect(email.texto, `texto sem "${campo}"`).toContain(campo);
    }
    // Marca genérica do produto e aviso de demonstração nos dois formatos.
    expect(email.html).toContain('Marketplace Multissetor');
    expect(email.texto).toContain('Nenhum e-mail real foi enviado');
    // HTML completo e simples: documento, idioma, par claro/escuro, sem script e sem imagem externa.
    expect(email.html).toContain('<!doctype html>');
    expect(email.html).toContain('lang="pt-BR"');
    expect(email.html).toContain('prefers-color-scheme:dark');
    expect(email.html).not.toContain('var(');
    expect(email.html).not.toMatch(/<script|<img|<link|https?:\/\//i);
    // Nenhum HTML vaza para o texto puro.
    expect(email.texto).not.toMatch(/<[a-z!/]/i);
  });

  it('todo dado variável é escapado no HTML e fica cru no texto', () => {
    const email = templatesEmail.anuncio_rejeitado({
      nome: '<b>Ana</b>',
      titulo: 'Bolo & "doce"',
      motivo: "<script>alert('x')</script>",
    });
    expect(email.html).not.toContain('<script>');
    expect(email.html).not.toContain('<b>Ana</b>');
    expect(email.html).toContain('&lt;script&gt;');
    expect(email.html).toContain('Bolo &amp; &quot;doce&quot;');
    expect(email.texto).toContain('<script>alert');
  });

  it.each(CASOS)('$nome: nenhum campo de texto livre vira HTML cru (título e nome vêm do anunciante)', ({ nome, dados }) => {
    const hostil = Object.fromEntries(
      Object.entries(dados).map(([chave, valor]) => [chave, typeof valor === 'string' && !/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `<b>${valor}</b>` : valor]),
    );
    const render = templatesEmail[nome] as unknown as (d: typeof hostil) => { html: string; texto: string };
    const email = render(hostil);
    expect(email.html).not.toContain('<b>');
    expect(email.html).toContain('&lt;b&gt;');
    expect(email.texto).toContain('<b>'); // texto puro não escapa
  });

  it.each(CASOS)('$nome: a marca do produto está no cabeçalho do HTML', ({ nome, dados }) => {
    const render = templatesEmail[nome] as (d: typeof dados) => { html: string };
    expect(render(dados).html).toContain('<p class="marca">Marketplace Multissetor</p>');
  });

  it('o motivo da rejeição aparece destacado no HTML', () => {
    const { html } = templatesEmail.anuncio_rejeitado({ nome: 'Carla', titulo: 'X', motivo: 'Sem foto.' });
    expect(html).toMatch(/destaque--erro"><strong>Motivo:<\/strong> Sem foto\./);
  });

  it('montarEmail sem detalhes nem destaque ainda gera um documento válido', () => {
    const { html, texto } = montarEmail({ assunto: 'A', titulo: 'T', abertura: 'Olá.' });
    expect(html).not.toContain('<table');
    expect(html).not.toContain('class="destaque');
    expect(texto.startsWith('T\n\nOlá.')).toBe(true);
  });

  it('enviarEmail grava o modelo novo e a reserva confirmada sem mudar a assinatura', () => {
    const db = bancoMigrado();
    const gravado = enviarEmail(
      {
        para: 'elisa@exemplo.test',
        template: 'reserva_confirmada',
        dados: { nome: 'Elisa', tituloAnuncio: 'Chalé', pedidoId: 1, dataInicio: '2026-12-24', dataFim: '2026-12-27', noites: 3, totalCentavos: 100 },
      },
      db,
    );
    expect(obterEmail(db, gravado.id)).toMatchObject({ template: 'reserva_confirmada', assunto: 'Reserva confirmada: Chalé' });
  });
});

describe('caixa de saída: filtro por destinatário', () => {
  it('lista só os e-mails do destinatário e os destinatários distintos', () => {
    const db = bancoMigrado();
    for (const para of ['bruno@exemplo.test', 'elisa@exemplo.test', 'bruno@exemplo.test']) {
      enviarEmail({ para, template: 'boas_vindas', dados: { nome: 'X', papel: 'cliente' } }, db);
    }
    expect(listarDestinatarios(db)).toEqual(['bruno@exemplo.test', 'elisa@exemplo.test']);
    expect(listarEmailsDaCaixa(db, null)).toHaveLength(3);
    const doBruno = listarEmailsDaCaixa(db, 'bruno@exemplo.test');
    expect(doBruno).toHaveLength(2);
    expect(doBruno.every((e) => e.para === 'bruno@exemplo.test')).toBe(true);
    expect(listarEmailsDaCaixa(db, "x' OR '1'='1")).toEqual([]);
  });
});

describe('cabeçalho do e-mail (V4)', () => {
  const base = { assunto: 'A', titulo: 'T', abertura: 'Olá.' };

  it('traz a faixa tricolor com os três setores', () => {
    const { html } = montarEmail(base);
    expect(html).toContain('class="faixa"');
    for (const setor of ['f1', 'f2', 'f3']) expect(html).toContain(`<span class="${setor}"></span>`);
  });

  it('mostra a pílula do setor (cor + rótulo) só quando o setor é informado', () => {
    expect(montarEmail(base).html).not.toContain('class="pilula pilula--');
    const { html, texto } = montarEmail({ ...base, setor: 'aluguel' });
    expect(html).toContain('<span class="pilula pilula--aluguel">Aluguel por temporada</span>');
    // O texto puro não muda com o cabeçalho.
    expect(texto).toBe(montarEmail(base).texto);
  });

  it('as cores do e-mail vêm dos valores do guia, nos dois temas', () => {
    const { html } = montarEmail(base);
    expect(html).toContain('background:#fbf7f0');
    expect(html).toContain('@media (prefers-color-scheme:dark)');
    expect(html).toContain('background:#14161f');
  });
});

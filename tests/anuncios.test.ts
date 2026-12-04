import { describe, expect, it } from 'vitest';
import {
  buscarAnunciosAprovados,
  criarAnuncio,
  lerPrecoEmCentavos,
  listarAnunciosDoAnunciante,
  listarPendentes,
  moderarAnuncio,
  obterAnuncio,
  podeVerAnuncio,
  setorDoAnunciante,
  transicionarAnuncio,
  validarMotivo,
  validarNovoAnuncio,
} from '../lib/dominio/anuncios.ts';
import { listarEmails } from '../lib/db/consultas.ts';
import { semear } from '../lib/db/seed.ts';
import type { Banco } from '../lib/db/index.ts';
import { bancoMigrado, contar } from './ajuda.ts';

function bancoSemeado(): Banco {
  const db = bancoMigrado();
  semear(db);
  return db;
}

function idDe(db: Banco, email: string): number {
  return Number(db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email)?.id);
}

function idAnuncio(db: Banco, titulo: string): number {
  return Number(db.prepare('SELECT id FROM anuncios WHERE titulo = ?').get(titulo)?.id);
}

describe('transicionarAnuncio (única regra de status)', () => {
  it('pendente → aprovado', () => {
    expect(transicionarAnuncio('pendente', { decisao: 'aprovar' })).toEqual({
      status: 'aprovado',
      motivoRejeicao: null,
    });
  });

  it('pendente → rejeitado com motivo aparado', () => {
    expect(transicionarAnuncio('pendente', { decisao: 'rejeitar', motivo: '  Fotos ausentes.  ' })).toEqual({
      status: 'rejeitado',
      motivoRejeicao: 'Fotos ausentes.',
    });
  });

  it.each(['', '   ', 'curt'])('rejeitar sem motivo suficiente ("%s") lança', (motivo) => {
    expect(() => transicionarAnuncio('pendente', { decisao: 'rejeitar', motivo })).toThrow(/motivo/);
  });

  it.each(['aprovado', 'rejeitado'] as const)('%s não pode ser moderado de novo', (atual) => {
    expect(() => transicionarAnuncio(atual, { decisao: 'aprovar' })).toThrow(/só anúncio pendente/);
    expect(() => transicionarAnuncio(atual, { decisao: 'rejeitar', motivo: 'Motivo qualquer' })).toThrow(
      /só anúncio pendente/,
    );
  });

  it('validarMotivo limita o tamanho', () => {
    expect(validarMotivo('x'.repeat(301)).ok).toBe(false);
    expect(validarMotivo('x'.repeat(300)).ok).toBe(true);
  });
});

describe('podeVerAnuncio', () => {
  const dono = { id: 7, papel: 'anunciante' as const };
  const outro = { id: 8, papel: 'anunciante' as const };
  const cliente = { id: 9, papel: 'cliente' as const };
  const admin = { id: 1, papel: 'admin' as const };

  it('aprovado é público', () => {
    expect(podeVerAnuncio({ status: 'aprovado', anuncianteId: 7 }, null)).toBe(true);
  });

  it.each(['pendente', 'rejeitado'] as const)('%s: só o dono e o admin', (status) => {
    const anuncio = { status, anuncianteId: 7 };
    expect(podeVerAnuncio(anuncio, null)).toBe(false);
    expect(podeVerAnuncio(anuncio, cliente)).toBe(false);
    expect(podeVerAnuncio(anuncio, outro)).toBe(false);
    expect(podeVerAnuncio(anuncio, dono)).toBe(true);
    expect(podeVerAnuncio(anuncio, admin)).toBe(true);
  });
});

describe('lerPrecoEmCentavos', () => {
  it.each([
    ['28,90', 2890],
    ['28.90', 2890],
    ['28,9', 2890],
    ['28', 2800],
    ['R$ 45', 4500],
    ['1.234,56', 123456],
    ['1.234', 123400],
    ['0,01', 1],
    [' 19,99 ', 1999],
    ['1.234.567,89', 123456789],
  ])('"%s" → %i', (texto, centavos) => {
    expect(lerPrecoEmCentavos(texto)).toBe(centavos);
  });

  it.each(['', 'abc', '12,345', '1,2,3', '-5', '1e3', '12,', '1.50,00', '1.2,50', '12.34.56', '1.234.56', null, 12])('recusa %s', (texto) => {
    expect(lerPrecoEmCentavos(texto)).toBeNull();
  });
});

describe('validarNovoAnuncio', () => {
  const valido = { setor: 'comida', titulo: 'Torta de limão', descricao: 'Torta inteira, 8 fatias.', preco: '39,90' };

  it('aceita o formulário válido', () => {
    expect(validarNovoAnuncio(valido, null)).toEqual({
      ok: true,
      dados: { setor: 'comida', titulo: 'Torta de limão', descricao: 'Torta inteira, 8 fatias.', precoCentavos: 3990 },
    });
  });

  it('aponta cada campo inválido', () => {
    const resultado = validarNovoAnuncio({ setor: 'jogos', titulo: 'ab', descricao: 'curta', preco: '0' }, null);
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(Object.keys(resultado.erros).sort()).toEqual(['descricao', 'preco', 'setor', 'titulo']);
    }
  });

  it('com setor fixo, ignora a ausência do campo e recusa outro setor', () => {
    const semCampo = validarNovoAnuncio({ ...valido, setor: null }, 'servicos');
    expect(semCampo.ok && semCampo.dados.setor).toBe('servicos');
    const outro = validarNovoAnuncio({ ...valido, setor: 'aluguel' }, 'servicos');
    expect(outro.ok).toBe(false);
  });

  it('conta a quebra de linha do navegador (CRLF) como um caractere', () => {
    // 595 letras + 5 quebras = 600 na tela (maxLength), mas 605 no corpo do POST.
    const descricao = Array.from({ length: 6 }, () => 'x'.repeat(99)).join('\r\n') + 'x';
    expect(descricao.length).toBe(605);
    const resultado = validarNovoAnuncio({ ...valido, descricao }, null);
    expect(resultado.ok && resultado.dados.descricao).toBe(descricao.replaceAll('\r\n', '\n'));
  });

  it('recusa preço acima de R$ 100.000,00', () => {
    expect(validarNovoAnuncio({ ...valido, preco: '100000,01' }, null).ok).toBe(false);
  });
});

describe('criarAnuncio', () => {
  it('entra como pendente, na unidade do setor, e grava "anúncio recebido"', () => {
    const db = bancoSemeado();
    const bruno = idDe(db, 'bruno.comida@exemplo.test');
    const emailsAntes = contar(db, 'SELECT count(*) AS n FROM emails');
    const id = criarAnuncio(db, bruno, {
      setor: 'comida',
      titulo: 'Torta de limão',
      descricao: 'Torta inteira, 8 fatias.',
      precoCentavos: 3990,
    });
    expect(obterAnuncio(db, id)).toMatchObject({ status: 'pendente', unidade: 'item', anuncianteNome: 'Bruno da Cozinha' });
    expect(buscarAnunciosAprovados(db, 'comida').anuncios.some((a) => a.id === id)).toBe(false);
    expect(contar(db, 'SELECT count(*) AS n FROM emails')).toBe(emailsAntes + 1);
    expect(listarEmails(db)[0]).toMatchObject({ para: 'bruno.comida@exemplo.test', template: 'anuncio_recebido' });
  });

  it('recusa outro setor que não o do anunciante', () => {
    const db = bancoSemeado();
    const bruno = idDe(db, 'bruno.comida@exemplo.test');
    expect(setorDoAnunciante(db, bruno)).toBe('comida');
    expect(() =>
      criarAnuncio(db, bruno, { setor: 'aluguel', titulo: 'Casa', descricao: 'Casa grande na praia.', precoCentavos: 100 }),
    ).toThrow(/publica em comida/);
  });

  it('recusa quem não é anunciante e não deixa nada pela metade', () => {
    const db = bancoSemeado();
    const elisa = idDe(db, 'elisa@exemplo.test');
    const anuncios = contar(db, 'SELECT count(*) AS n FROM anuncios');
    expect(() =>
      criarAnuncio(db, elisa, { setor: 'comida', titulo: 'Bolo', descricao: 'Bolo de fubá caseiro.', precoCentavos: 100 }),
    ).toThrow(/papel anunciante/);
    expect(contar(db, 'SELECT count(*) AS n FROM anuncios')).toBe(anuncios);
  });
});

describe('moderarAnuncio', () => {
  it('aprovar publica no catálogo e grava o e-mail de aprovação', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    const id = idAnuncio(db, 'Kit sopa da semana');
    expect(listarPendentes(db).map((a) => a.id)).toContain(id);
    moderarAnuncio(db, id, admin, { decisao: 'aprovar' });
    expect(obterAnuncio(db, id)).toMatchObject({ status: 'aprovado', motivoRejeicao: null });
    expect(buscarAnunciosAprovados(db, 'comida').anuncios.some((a) => a.id === id)).toBe(true);
    expect(listarEmails(db)[0]).toMatchObject({ para: 'bruno.comida@exemplo.test', template: 'anuncio_aprovado' });
  });

  it('rejeitar grava o motivo e o anunciante vê na própria lista', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    const id = idAnuncio(db, 'Estúdio no centro histórico');
    moderarAnuncio(db, id, admin, { decisao: 'rejeitar', motivo: 'Faltam fotos do banheiro.' });
    const diego = idDe(db, 'diego.aluguel@exemplo.test');
    expect(listarAnunciosDoAnunciante(db, diego).find((a) => a.id === id)).toMatchObject({
      status: 'rejeitado',
      motivoRejeicao: 'Faltam fotos do banheiro.',
    });
    expect(listarEmails(db)[0]).toMatchObject({ template: 'anuncio_rejeitado' });
  });

  it('rejeitar sem motivo não muda nada', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    const id = idAnuncio(db, 'Kit sopa da semana');
    const emails = contar(db, 'SELECT count(*) AS n FROM emails');
    expect(() => moderarAnuncio(db, id, admin, { decisao: 'rejeitar', motivo: ' ' })).toThrow(/motivo/);
    expect(obterAnuncio(db, id)?.status).toBe('pendente');
    expect(contar(db, 'SELECT count(*) AS n FROM emails')).toBe(emails);
  });

  it('não modera duas vezes', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    const id = idAnuncio(db, 'Kit sopa da semana');
    moderarAnuncio(db, id, admin, { decisao: 'aprovar' });
    expect(() => moderarAnuncio(db, id, admin, { decisao: 'rejeitar', motivo: 'Mudei de ideia.' })).toThrow(
      /só anúncio pendente/,
    );
  });

  it('recusa quem não é administrador (segunda barreira, no domínio)', () => {
    const db = bancoSemeado();
    const id = idAnuncio(db, 'Kit sopa da semana');
    for (const email of ['bruno.comida@exemplo.test', 'elisa@exemplo.test']) {
      expect(() => moderarAnuncio(db, id, idDe(db, email), { decisao: 'aprovar' })).toThrow(/papel admin/);
    }
    expect(obterAnuncio(db, id)?.status).toBe('pendente');
  });
});

describe('buscarAnunciosAprovados', () => {
  it('ignora acento e caixa fora do ASCII ("água" acha "Água", "agua" também)', () => {
    const db = bancoSemeado();
    const admin = idDe(db, 'admin@exemplo.test');
    const bruno = idDe(db, 'bruno.comida@exemplo.test');
    const id = criarAnuncio(db, bruno, {
      setor: 'comida',
      titulo: 'Água de coco 1 L',
      descricao: 'Garrafa de água de coco natural.',
      precoCentavos: 1200,
    });
    moderarAnuncio(db, id, admin, { decisao: 'aprovar' });
    for (const termo of ['água', 'ÁGUA', 'agua', 'Agua de COCO']) {
      expect(buscarAnunciosAprovados(db, 'comida', termo).anuncios.map((a) => a.id)).toEqual([id]);
    }
  });

  it('avisa quando o resultado passa do limite', () => {
    const db = bancoSemeado();
    expect(buscarAnunciosAprovados(db, 'comida', '', 2)).toMatchObject({ truncado: true });
    expect(buscarAnunciosAprovados(db, 'comida', '', 2).anuncios).toHaveLength(2);
    expect(buscarAnunciosAprovados(db, 'comida', '', 3).truncado).toBe(false);
  });

  it('filtra por título sem diferenciar maiúsculas e trata % e _ como texto', () => {
    const db = bancoSemeado();
    const titulos = (termo: string) => buscarAnunciosAprovados(db, 'comida', termo).anuncios.map((a) => a.titulo);
    expect(titulos('LASANHA')).toEqual(['Lasanha de berinjela']);
    expect(titulos('%')).toEqual([]);
    expect(titulos('_')).toEqual([]);
    expect(titulos('')).toHaveLength(3);
  });

  it('não mostra pendente nem rejeitado', () => {
    const db = bancoSemeado();
    const titulos = buscarAnunciosAprovados(db, 'servicos').anuncios.map((a) => a.titulo);
    expect(titulos).not.toContain('Serviço sem descrição clara');
    expect(buscarAnunciosAprovados(db, 'comida').anuncios.map((a) => a.titulo)).not.toContain('Kit sopa da semana');
  });
});

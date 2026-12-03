// Seed de demonstração: perfis, taxas, anúncios e bloqueios fictícios. Nenhuma marca real,
// nenhum dado pessoal; e-mails só no domínio reservado .test. Roda sobre banco vazio
// (o `npm run db:reset` apaga o arquivo antes), numa transação só.
import { enviarEmail } from '../email/index.ts';
import { emTransacao, inserir, type Banco } from './index.ts';
import type { Papel, SlugSetor, Unidade } from './consultas.ts';
import { rotuloPapel } from '../formato.ts';

type UsuarioSeed = { chave: string; nome: string; email: string; papel: Papel };
type AnuncioSeed = {
  anunciante: string;
  setor: SlugSetor;
  titulo: string;
  descricao: string;
  precoCentavos: number;
  unidade: Unidade;
  status: 'pendente' | 'aprovado' | 'rejeitado';
  motivoRejeicao?: string;
};

export const USUARIOS_SEED: UsuarioSeed[] = [
  { chave: 'admin', nome: 'Ana Admin', email: 'admin@exemplo.test', papel: 'admin' },
  { chave: 'comida', nome: 'Bruno da Cozinha', email: 'bruno.comida@exemplo.test', papel: 'anunciante' },
  { chave: 'servicos', nome: 'Carla Serviços', email: 'carla.servicos@exemplo.test', papel: 'anunciante' },
  { chave: 'aluguel', nome: 'Diego Temporada', email: 'diego.aluguel@exemplo.test', papel: 'anunciante' },
  { chave: 'cliente1', nome: 'Elisa Cliente', email: 'elisa@exemplo.test', papel: 'cliente' },
  { chave: 'cliente2', nome: 'Fábio Cliente', email: 'fabio@exemplo.test', papel: 'cliente' },
];

export const SETORES_SEED: { slug: SlugSetor; nome: string; taxaBps: number }[] = [
  { slug: 'comida', nome: 'Comida', taxaBps: 1200 },
  { slug: 'servicos', nome: 'Serviços', taxaBps: 1500 },
  { slug: 'aluguel', nome: 'Aluguel por temporada', taxaBps: 1000 },
];

export const ANUNCIOS_SEED: AnuncioSeed[] = [
  // Comida — cobra por item
  { anunciante: 'comida', setor: 'comida', titulo: 'Marmita de frango com legumes', descricao: 'Peito de frango grelhado, arroz integral e legumes da estação. 450 g.', precoCentavos: 2890, unidade: 'item', status: 'aprovado' },
  { anunciante: 'comida', setor: 'comida', titulo: 'Lasanha de berinjela', descricao: 'Porção individual, molho de tomate caseiro e queijo gratinado.', precoCentavos: 3450, unidade: 'item', status: 'aprovado' },
  { anunciante: 'comida', setor: 'comida', titulo: 'Bolo de cenoura com cobertura', descricao: 'Bolo inteiro para 10 fatias, cobertura de chocolate meio amargo.', precoCentavos: 4500, unidade: 'item', status: 'aprovado' },
  { anunciante: 'comida', setor: 'comida', titulo: 'Kit sopa da semana', descricao: 'Cinco potes de 500 ml com sabores variados, congelados.', precoCentavos: 8990, unidade: 'item', status: 'pendente' },
  // Serviços — cobra por hora
  { anunciante: 'servicos', setor: 'servicos', titulo: 'Montagem de móveis', descricao: 'Montagem e desmontagem de móveis de caixa, com ferramentas próprias.', precoCentavos: 8000, unidade: 'hora', status: 'aprovado' },
  { anunciante: 'servicos', setor: 'servicos', titulo: 'Pequenos reparos elétricos', descricao: 'Troca de tomadas, interruptores e luminárias residenciais.', precoCentavos: 9500, unidade: 'hora', status: 'aprovado' },
  { anunciante: 'servicos', setor: 'servicos', titulo: 'Aula particular de violão', descricao: 'Aulas para iniciantes, presenciais ou on-line.', precoCentavos: 7000, unidade: 'hora', status: 'aprovado' },
  { anunciante: 'servicos', setor: 'servicos', titulo: 'Serviço sem descrição clara', descricao: 'Faço de tudo.', precoCentavos: 5000, unidade: 'hora', status: 'rejeitado', motivoRejeicao: 'Descrição insuficiente: informe o que está incluído no serviço.' },
  // Aluguel por temporada — cobra por noite
  { anunciante: 'aluguel', setor: 'aluguel', titulo: 'Chalé na serra para 4 pessoas', descricao: 'Dois quartos, lareira e varanda com vista para o vale.', precoCentavos: 42000, unidade: 'noite', status: 'aprovado' },
  { anunciante: 'aluguel', setor: 'aluguel', titulo: 'Apartamento a 200 m da praia', descricao: 'Um quarto, cozinha equipada e vaga de garagem.', precoCentavos: 31000, unidade: 'noite', status: 'aprovado' },
  { anunciante: 'aluguel', setor: 'aluguel', titulo: 'Casa de campo com piscina', descricao: 'Três quartos, churrasqueira e piscina, para até 8 pessoas.', precoCentavos: 68000, unidade: 'noite', status: 'aprovado' },
  { anunciante: 'aluguel', setor: 'aluguel', titulo: 'Estúdio no centro histórico', descricao: 'Estúdio compacto perto de museus e restaurantes.', precoCentavos: 22000, unidade: 'noite', status: 'pendente' },
];

/** Datas fixas para o seed ser reproduzível. Fim exclusivo. */
export const BLOQUEIOS_SEED: { titulo: string; dataInicio: string; dataFim: string }[] = [
  { titulo: 'Chalé na serra para 4 pessoas', dataInicio: '2026-12-24', dataFim: '2026-12-27' },
  { titulo: 'Apartamento a 200 m da praia', dataInicio: '2026-12-30', dataFim: '2027-01-02' },
];

export type ResumoSeed = {
  usuarios: number;
  setores: number;
  anuncios: number;
  bloqueios: number;
  emails: number;
};

export function semear(db: Banco): ResumoSeed {
  return emTransacao(db, () => {
    const existentes = Number(db.prepare('SELECT count(*) AS n FROM usuarios').get()?.n ?? 0);
    if (existentes > 0) {
      throw new Error('O banco já tem dados. Use "npm run db:reset" para recriar do zero.');
    }

    const idPorChave = new Map<string, number>();
    for (const usuario of USUARIOS_SEED) {
      const id = inserir(
        db,
        'INSERT INTO usuarios (nome, email, papel) VALUES (:nome, :email, :papel)',
        { nome: usuario.nome, email: usuario.email, papel: usuario.papel },
        `seed usuário ${usuario.chave}`,
      );
      idPorChave.set(usuario.chave, id);
    }
    const idAdmin = idPorChave.get('admin');
    if (idAdmin === undefined) throw new Error('Seed sem administrador.');

    for (const setor of SETORES_SEED) {
      inserir(
        db,
        `INSERT INTO setores (slug, nome, taxa_bps, atualizado_por)
         VALUES (:slug, :nome, :taxa_bps, :atualizado_por)`,
        { slug: setor.slug, nome: setor.nome, taxa_bps: setor.taxaBps, atualizado_por: idAdmin },
        `seed setor ${setor.slug}`,
      );
    }

    const idPorTitulo = new Map<string, number>();
    ANUNCIOS_SEED.forEach((anuncio, indice) => {
      const anuncianteId = idPorChave.get(anuncio.anunciante);
      if (anuncianteId === undefined) throw new Error(`Seed: anunciante ${anuncio.anunciante} ausente.`);
      const moderado = anuncio.status !== 'pendente';
      // Instantes fixos e crescentes: a ordem de exibição fica estável entre execuções.
      const criadoEm = `2026-12-01T${String(8 + indice).padStart(2, '0')}:00:00.000Z`;
      const id = inserir(
        db,
        `INSERT INTO anuncios (anunciante_id, setor, titulo, descricao, preco_centavos, unidade,
                               status, motivo_rejeicao, moderado_em, moderado_por, criado_em, atualizado_em)
         VALUES (:anunciante_id, :setor, :titulo, :descricao, :preco_centavos, :unidade,
                 :status, :motivo_rejeicao, :moderado_em, :moderado_por, :criado_em, :criado_em)`,
        {
          anunciante_id: anuncianteId,
          setor: anuncio.setor,
          titulo: anuncio.titulo,
          descricao: anuncio.descricao,
          preco_centavos: anuncio.precoCentavos,
          unidade: anuncio.unidade,
          status: anuncio.status,
          motivo_rejeicao: anuncio.motivoRejeicao ?? null,
          moderado_em: moderado ? '2026-12-02T12:00:00.000Z' : null,
          moderado_por: moderado ? idAdmin : null,
          criado_em: criadoEm,
        },
        `seed anúncio ${anuncio.titulo}`,
      );
      idPorTitulo.set(anuncio.titulo, id);
    });

    for (const bloqueio of BLOQUEIOS_SEED) {
      const anuncioId = idPorTitulo.get(bloqueio.titulo);
      if (anuncioId === undefined) throw new Error(`Seed: anúncio ${bloqueio.titulo} ausente.`);
      inserir(
        db,
        `INSERT INTO bloqueios_calendario (anuncio_id, data_inicio, data_fim, motivo)
         VALUES (:anuncio_id, :data_inicio, :data_fim, 'manual')`,
        { anuncio_id: anuncioId, data_inicio: bloqueio.dataInicio, data_fim: bloqueio.dataFim },
        `seed bloqueio ${bloqueio.titulo}`,
      );
    }

    // Caixa de saída começa com as boas-vindas de cada perfil (demonstra /dev/emails).
    for (const usuario of USUARIOS_SEED) {
      enviarEmail(
        { para: usuario.email, template: 'boas_vindas', dados: { nome: usuario.nome, papel: rotuloPapel(usuario.papel) } },
        db,
      );
    }

    return {
      usuarios: USUARIOS_SEED.length,
      setores: SETORES_SEED.length,
      anuncios: ANUNCIOS_SEED.length,
      bloqueios: BLOQUEIOS_SEED.length,
      emails: USUARIOS_SEED.length,
    };
  });
}

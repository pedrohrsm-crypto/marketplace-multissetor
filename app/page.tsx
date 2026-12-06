import Link from 'next/link';
import { CartaoAnuncio } from '@/components/CartaoAnuncio';
import { IlustracaoSetor } from '@/components/IlustracaoSetor';
import { PilulaSetor } from '@/components/PilulaSetor';
import { listarSetores, type SlugSetor } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { buscarAnunciosAprovados } from '@/lib/dominio/anuncios.ts';
import { formatarBps } from '@/lib/formato.ts';

const DESTAQUES_POR_SETOR = 4;

/** Frase de cada entrada do início (texto de apresentação, sem número). */
const FRASE_DO_SETOR: Record<SlugSetor, string> = {
  comida: 'Pratos e encomendas de quem cozinha por perto.',
  servicos: 'Profissionais para consertos, aulas e pequenos trabalhos.',
  aluguel: 'Casas e quartos para reservar por datas.',
};

export default async function PaginaInicial() {
  const db = await bancoDaRequisicao();
  const setores = listarSetores(db).map((setor) => ({
    ...setor,
    anuncios: buscarAnunciosAprovados(db, setor.slug, '', DESTAQUES_POR_SETOR).anuncios,
  }));

  return (
    <>
      <section className="heroi" aria-labelledby="titulo-heroi">
        <div className="heroi__texto">
          <h1 id="titulo-heroi">Encontre comida, serviços e lugares para ficar</h1>
          <p className="suave">
            Três setores, um só lugar. Anúncios revisados pela administração antes de aparecer aqui.{' '}
            <Link href="/entrar">Escolha um perfil de demonstração</Link> para começar.
          </p>
        </div>
        <div className="heroi__arte" aria-hidden="true">
          {setores.map((setor) => (
            <IlustracaoSetor key={setor.slug} setor={setor.slug} />
          ))}
        </div>
      </section>

      <nav aria-label="Entrar por setor" className="entradas">
        <ul className="entradas__lista">
          {setores.map((setor) => (
            <li key={setor.slug}>
              <Link href={`/setor/${setor.slug}`} className="entrada">
                <PilulaSetor setor={setor.slug} rotulo={setor.nome} />
                <span className="entrada__frase">{FRASE_DO_SETOR[setor.slug]}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      <div className="setores">
        {setores.map((setor) => (
          <section
            key={setor.slug}
            id={setor.slug}
            className="setor"
            aria-labelledby={`titulo-${setor.slug}`}
            data-testid={`setor-${setor.slug}`}
          >
            <div className="setor__cabecalho">
              {/* Um link por setor: o da entrada no topo. O título não repete o mesmo destino. */}
              <h2 id={`titulo-${setor.slug}`}>{setor.nome}</h2>
              <span className="suave">Taxa vigente da plataforma: {formatarBps(setor.taxaBps)}</span>
            </div>
            {setor.anuncios.length === 0 ? (
              <p className="suave">Nenhum anúncio aprovado neste setor ainda.</p>
            ) : (
              <ul className="grade">
                {setor.anuncios.map((anuncio) => (
                  <li key={anuncio.id}>
                    <CartaoAnuncio anuncio={anuncio} nomeSetor={setor.nome} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

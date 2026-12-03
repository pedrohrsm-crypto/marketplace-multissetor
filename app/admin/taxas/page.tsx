import type { Metadata } from 'next';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { ehSlugSetor, listarTaxasSetores, TAXA_BPS_MAX, TAXA_BPS_MIN, validarTaxaBps } from '@/lib/dominio/taxa.ts';
import { formatarBps, formatarDataHora } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { salvarTaxaAcao } from '../acoes';

export const metadata: Metadata = { title: 'Taxas por setor' };

export default async function PaginaTaxas({ searchParams }: PageProps<'/admin/taxas'>) {
  await exigirPapel('admin');
  const { resultado, setor, valor } = await searchParams;
  const taxas = listarTaxasSetores(await bancoDaRequisicao());
  const setorAlvo = ehSlugSetor(setor) ? setor : null;
  const nomeAlvo = taxas.find((t) => t.slug === setorAlvo)?.nome;
  const erroValidacao =
    resultado === 'invalida' ? validarTaxaBps(typeof valor === 'string' ? valor : '') : null;

  return (
    <>
      <h1>Taxas por setor</h1>
      <p className="suave">
        A taxa é cobrada sobre o subtotal de cada pedido, em pontos-base (100 bps = 1%), de {TAXA_BPS_MIN} a{' '}
        {TAXA_BPS_MAX} bps. Pedidos já criados guardam a taxa do momento da compra.
      </p>
      {resultado === 'salva' && nomeAlvo ? (
        <p role="status" className="mensagem mensagem--ok">
          Taxa de {nomeAlvo} atualizada.
        </p>
      ) : null}
      {erroValidacao && !erroValidacao.ok ? (
        <p role="alert" className="mensagem mensagem--erro">
          {nomeAlvo ? `${nomeAlvo}: ` : ''}
          {erroValidacao.erro}
        </p>
      ) : null}
      {resultado === 'erro' ? (
        <p role="alert" className="mensagem mensagem--erro">
          Não foi possível salvar a taxa. Tente de novo.
        </p>
      ) : null}
      <ul className="lista-anuncios">
        {taxas.map((taxa) => {
          const comErro = resultado === 'invalida' && setorAlvo === taxa.slug;
          return (
            <li key={taxa.slug} className="item-anuncio" data-testid={`taxa-${taxa.slug}`}>
              <div className="item-anuncio__topo">
                <h2>{taxa.nome}</h2>
                <span className="etiqueta">{formatarBps(taxa.taxaBps)}</span>
              </div>
              <p className="suave">
                Alterada em {formatarDataHora(taxa.atualizadoEm)}
                {taxa.atualizadoPor ? ` por ${taxa.atualizadoPor}` : ''}.
              </p>
              <form action={salvarTaxaAcao} className="taxa-form">
                <input type="hidden" name="setor" value={taxa.slug} />
                <label htmlFor={`taxa-${taxa.slug}-bps`} className="campo__rotulo">
                  Nova taxa de {taxa.nome} (bps)
                </label>
                <div className="busca__linha">
                  <input
                    id={`taxa-${taxa.slug}-bps`}
                    name="taxa_bps"
                    type="number"
                    inputMode="numeric"
                    min={TAXA_BPS_MIN}
                    max={TAXA_BPS_MAX}
                    step={1}
                    defaultValue={comErro && typeof valor === 'string' ? valor : taxa.taxaBps}
                    aria-invalid={comErro ? true : undefined}
                    required
                  />
                  <button type="submit" className="botao">
                    Salvar
                  </button>
                </div>
              </form>
            </li>
          );
        })}
      </ul>
    </>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { finalizarCompra } from '@/app/checkout/acoes';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { obterOfertaParaCheckout, QUANTIDADE_MAXIMA, type CodigoErroPedido } from '@/lib/dominio/pedidos.ts';
import { formatarCentavos, rotuloUnidade } from '@/lib/formato.ts';
import { modoPagamentos } from '@/lib/pagamentos/index.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';

export const metadata: Metadata = { title: 'Finalizar pedido' };

const mensagensErro: Partial<Record<CodigoErroPedido, string>> = {
  anuncio_indisponivel: 'Este anúncio não está mais disponível.',
  quantidade_invalida: `Escolha uma quantidade entre 1 e ${QUANTIDADE_MAXIMA}.`,
  metodo_invalido: 'Escolha Pix ou cartão.',
};

const rotuloQuantidade = { item: 'Quantidade', hora: 'Horas', noite: 'Noites' } as const;

export default async function PaginaCheckout({ params, searchParams }: PageProps<'/checkout/[anuncioId]'>) {
  const { anuncioId } = await params;
  const { erro } = await searchParams;
  await exigirPapel('cliente');
  const id = Number(anuncioId);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const oferta = obterOfertaParaCheckout(await bancoDaRequisicao(), id);
  if (!oferta) notFound();
  const mensagem = typeof erro === 'string' ? mensagensErro[erro as CodigoErroPedido] ?? 'Não foi possível criar o pedido.' : null;

  return (
    <>
      <h1>Finalizar pedido</h1>
      <article className="cartao checkout" aria-labelledby="titulo-oferta">
        <div className="cartao__corpo">
          <span className="suave">{oferta.setorNome}</span>
          <h2 id="titulo-oferta">{oferta.titulo}</h2>
          <p className="suave">{oferta.descricao}</p>
          <p>
            <span className="preco">{formatarCentavos(oferta.precoCentavos)}</span>{' '}
            <span className="suave">{rotuloUnidade(oferta.unidade)}</span>
          </p>
        </div>
      </article>

      {mensagem ? (
        <p role="alert" className="alerta">
          {mensagem}
        </p>
      ) : null}

      {oferta.setor === 'aluguel' ? (
        <p className="aviso-bloco">
          Reservas de aluguel por temporada escolhem as datas no calendário do anúncio (em breve).
        </p>
      ) : (
        <form action={finalizarCompra.bind(null, oferta.id)} className="formulario">
          <label className="campo">
            <span>{rotuloQuantidade[oferta.unidade]}</span>
            <input type="number" name="quantidade" min={1} max={QUANTIDADE_MAXIMA} defaultValue={1} required />
          </label>
          <fieldset className="campo">
            <legend>Forma de pagamento</legend>
            <label className="opcao">
              <input type="radio" name="metodo" value="pix" defaultChecked /> Pix
            </label>
            <label className="opcao">
              <input type="radio" name="metodo" value="cartao" /> Cartão de crédito
            </label>
          </fieldset>
          <p className="suave">
            {modoPagamentos() === 'simulado'
              ? 'Modo de demonstração: o pagamento é simulado e nenhum valor é cobrado.'
              : 'Modo sandbox: você vai para o ambiente de teste do provedor. Nenhum valor real é cobrado.'}
          </p>
          <div className="acoes">
            <button type="submit" className="botao">
              Ir para o pagamento
            </button>
            <Link href="/" className="botao botao--secundario">
              Voltar
            </Link>
          </div>
        </form>
      )}
    </>
  );
}

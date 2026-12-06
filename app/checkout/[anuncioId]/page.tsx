import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { finalizarCompra } from '@/app/checkout/acoes';
import { Estado } from '@/components/Estado';
import { PilulaSetor } from '@/components/PilulaSetor';
import { QuantidadeETotal } from './QuantidadeETotal';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { obterOfertaParaCheckout, QUANTIDADE_MAXIMA, type CodigoErroPedido } from '@/lib/dominio/pedidos.ts';
import { rotuloUnidade } from '@/lib/formato.ts';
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
  // Aluguel escolhe datas no calendário do anúncio (F4), não neste formulário de quantidade.
  if (oferta.setor === 'aluguel') redirect(`/anuncio/${oferta.id}/reservar`);
  const codigo = typeof erro === 'string' ? erro : null;
  const mensagem = codigo ? mensagensErro[codigo as CodigoErroPedido] ?? 'Não foi possível criar o pedido.' : null;
  // Erro de campo aparece junto do campo; o resto (ex.: anúncio indisponível) vira estado de erro no topo.
  const erroQuantidade = codigo === 'quantidade_invalida' ? mensagem : null;
  const erroMetodo = codigo === 'metodo_invalido' ? mensagem : null;
  const erroGeral = mensagem && !erroQuantidade && !erroMetodo ? mensagem : null;

  return (
    <>
      <h1>Finalizar pedido</h1>
      {erroGeral ? (
        <div role="alert" className="compra__estado">
          <Estado
            tipo="erro"
            titulo="Não foi possível criar o pedido"
            acao={
              <Link href="/" className="botao botao--secundario">
                Ver anúncios
              </Link>
            }
          >
            <p>{erroGeral}</p>
          </Estado>
        </div>
      ) : null}

      <article className="painel-compra checkout" aria-labelledby="titulo-oferta">
        <div className="checkout__item">
          <PilulaSetor setor={oferta.setor} rotulo={oferta.setorNome} />
          <h2 id="titulo-oferta">{oferta.titulo}</h2>
          <p className="suave">{oferta.descricao}</p>
        </div>

        <form action={finalizarCompra.bind(null, oferta.id)} className="formulario checkout__formulario">
          <QuantidadeETotal
            precoCentavos={oferta.precoCentavos}
            unidade={rotuloUnidade(oferta.unidade)}
            rotuloQuantidade={rotuloQuantidade[oferta.unidade]}
            maximo={QUANTIDADE_MAXIMA}
            erro={erroQuantidade}
          />
          <fieldset className="campo" aria-describedby={erroMetodo ? 'erro-metodo' : undefined}>
            <legend>Forma de pagamento</legend>
            <label className="opcao">
              <input type="radio" name="metodo" value="pix" defaultChecked /> Pix
            </label>
            <label className="opcao">
              <input type="radio" name="metodo" value="cartao" /> Cartão de crédito
            </label>
            {erroMetodo ? (
              <p id="erro-metodo" className="campo__erro" role="alert">
                {erroMetodo}
              </p>
            ) : null}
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
      </article>
    </>
  );
}

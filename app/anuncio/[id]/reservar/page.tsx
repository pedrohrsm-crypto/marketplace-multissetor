import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { finalizarCompra } from '@/app/checkout/acoes';
import { CalendarioMensal, type AlvoCalendario } from '@/components/CalendarioMensal';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { obterAnuncio } from '@/lib/dominio/anuncios.ts';
import {
  dataValida,
  estadoDasNoites,
  fimDoMes,
  hojeEmBrasilia,
  MENSAGENS_CALENDARIO,
  mesValido,
  NOITES_MAXIMAS,
  noitesEntre,
  primeiroDiaDoMes,
  somarDias,
  somarMeses,
} from '@/lib/dominio/calendario.ts';
import { expirarAlugueisVencidos } from '@/lib/dominio/pedidos.ts';
import { calcularTaxa } from '@/lib/dominio/taxa.ts';
import { formatarBps, formatarCentavos, formatarDataIso, rotuloUnidade } from '@/lib/formato.ts';
import { modoPagamentos } from '@/lib/pagamentos/index.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';

export const metadata: Metadata = { title: 'Reservar datas' };

const MENSAGENS_PEDIDO: Record<string, string> = {
  anuncio_indisponivel: 'Este anúncio não está mais disponível.',
  metodo_invalido: 'Escolha Pix ou cartão.',
  datas_invalidas: 'Escolha a entrada e a saída no calendário.',
  quantidade_invalida: 'Escolha a entrada e a saída no calendário.',
};

function texto(valor: string | string[] | undefined): string {
  return typeof valor === 'string' ? valor : '';
}

export default async function PaginaReservar({ params, searchParams }: PageProps<'/anuncio/[id]/reservar'>) {
  const { id: idTexto } = await params;
  const consulta = await searchParams;
  await exigirPapel('cliente');
  const id = Number(idTexto);
  if (!/^\d{1,12}$/.test(idTexto) || !Number.isSafeInteger(id)) notFound();
  const db = await bancoDaRequisicao();
  const anuncio = obterAnuncio(db, id);
  if (!anuncio || anuncio.setor !== 'aluguel' || anuncio.status !== 'aprovado') notFound();

  const agora = new Date();
  const hoje = hojeEmBrasilia(agora);
  const mesMinimo = hoje.slice(0, 7);
  const mesMaximo = somarMeses(mesMinimo, 12);

  // Seleção que veio na URL: o que não fizer sentido é descartado em silêncio (o servidor revalida na reserva).
  const entradaBruta = texto(consulta.entrada);
  const saidaBruta = texto(consulta.saida);
  const entrada = dataValida(entradaBruta) && entradaBruta >= hoje && noitesEntre(hoje, entradaBruta) <= 365 ? entradaBruta : null;
  const saida =
    entrada && dataValida(saidaBruta) && saidaBruta > entrada && noitesEntre(entrada, saidaBruta) <= NOITES_MAXIMAS
      ? saidaBruta
      : null;

  const mesPedido = texto(consulta.mes);
  const mesPadrao = (entrada ?? hoje).slice(0, 7);
  const mesBruto = mesValido(mesPedido) ? mesPedido : mesPadrao;
  const mes = mesBruto < mesMinimo ? mesMinimo : mesBruto > mesMaximo ? mesMaximo : mesBruto;

  expirarAlugueisVencidos(db, agora);
  const de = entrada && entrada < primeiroDiaDoMes(mes) ? entrada : primeiroDiaDoMes(mes);
  const ate = [fimDoMes(mes), saida ?? '', entrada ?? ''].reduce((maior, data) => (data > maior ? data : maior));
  const estados = new Map(estadoDasNoites(db, id, de, ate, agora).map((dia) => [dia.data, dia.estado]));

  const href = (alvo: AlvoCalendario): string => {
    const parametros = new URLSearchParams({ mes: alvo.mes });
    if (alvo.entrada) parametros.set('entrada', alvo.entrada);
    if (alvo.saida) parametros.set('saida', alvo.saida);
    return `/anuncio/${id}/reservar?${parametros.toString()}`;
  };

  const codigoErro = texto(consulta.erro);
  const mensagemErro = codigoErro
    ? (MENSAGENS_CALENDARIO as Record<string, string>)[codigoErro] ?? MENSAGENS_PEDIDO[codigoErro] ?? 'Não foi possível reservar.'
    : null;

  const noites = entrada && saida ? noitesEntre(entrada, saida) : 0;
  let periodoLivre = false;
  if (entrada && saida) {
    periodoLivre = true;
    for (let dia = entrada; dia < saida; dia = somarDias(dia, 1)) {
      if (estados.get(dia) !== 'livre') periodoLivre = false;
    }
  }
  const subtotal = anuncio.precoCentavos * noites;
  const taxaBps = listarSetores(db).find((setor) => setor.slug === 'aluguel')?.taxaBps ?? 0;
  const taxa = noites > 0 ? calcularTaxa(subtotal, taxaBps) : null;

  return (
    <>
      <p>
        <Link href={`/anuncio/${id}`}>← {anuncio.titulo}</Link>
      </p>
      <h1>Reservar datas</h1>
      <p>
        <strong>{anuncio.titulo}</strong> ·{' '}
        <span className="preco">{formatarCentavos(anuncio.precoCentavos)}</span>{' '}
        <span className="suave">{rotuloUnidade(anuncio.unidade)}</span>
      </p>
      <p className="suave">
        Escolha o dia de entrada e depois o dia de saída. A noite da saída não é cobrada, então a saída pode ser o dia
        em que outra pessoa entra.
      </p>

      {mensagemErro ? (
        <p role="alert" className="alerta">
          {mensagemErro}
        </p>
      ) : null}

      <CalendarioMensal
        mes={mes}
        mesMinimo={mesMinimo}
        mesMaximo={mesMaximo}
        estados={estados}
        selecao={{ entrada, saida }}
        href={href}
      />

      <section className="reserva-resumo" aria-labelledby="titulo-resumo" data-testid="resumo-reserva">
        <h2 id="titulo-resumo">Sua reserva</h2>
        {!entrada ? <p className="suave">Escolha no calendário o dia de entrada.</p> : null}
        {entrada && !saida ? (
          <p role="status">
            Entrada em <strong>{formatarDataIso(entrada)}</strong>. Agora escolha o dia de saída (no mínimo 1 noite, no máximo {NOITES_MAXIMAS}).
          </p>
        ) : null}
        {entrada && saida && !periodoLivre ? (
          <p role="alert" className="alerta">
            {MENSAGENS_CALENDARIO.indisponivel}
          </p>
        ) : null}
        {entrada && saida && periodoLivre && taxa ? (
          <>
            <dl className="dados">
              <dt>Entrada</dt>
              <dd>{formatarDataIso(entrada)}</dd>
              <dt>Saída</dt>
              <dd>{formatarDataIso(saida)}</dd>
              <dt>Noites</dt>
              <dd data-testid="noites-reserva">{noites}</dd>
              <dt>Total</dt>
              <dd data-testid="total-reserva">{formatarCentavos(subtotal)}</dd>
            </dl>
            <p className="suave">
              Taxa da plataforma: {formatarCentavos(taxa.taxaCentavos)} ({formatarBps(taxaBps)}). Só informação: ela é
              descontada do anunciante e não é cobrada a mais de você.
            </p>
            <form action={finalizarCompra.bind(null, anuncio.id)} className="formulario">
              <input type="hidden" name="entrada" value={entrada} />
              <input type="hidden" name="saida" value={saida} />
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
                {' '}As datas ficam guardadas por 1 hora enquanto o pagamento não é feito.
              </p>
              <div className="acoes">
                <button type="submit" className="botao">
                  Reservar e ir para o pagamento
                </button>
                <Link href={href({ mes, entrada: null, saida: null })} className="botao botao--secundario">
                  Limpar datas
                </Link>
              </div>
            </form>
          </>
        ) : null}
      </section>
    </>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { alterarBloqueio } from '@/app/anunciante/calendario/acoes';
import { CalendarioMensal, type AlvoCalendario } from '@/components/CalendarioMensal';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { listarAnunciosDoAnunciante } from '@/lib/dominio/anuncios.ts';
import {
  estadoDasNoites,
  fimDoMes,
  hojeEmBrasilia,
  MENSAGENS_CALENDARIO,
  mesValido,
  ocupacoesNoPeriodo,
  primeiroDiaDoMes,
  somarDias,
  somarMeses,
  type Ocupacao,
} from '@/lib/dominio/calendario.ts';
import { formatarDataIso } from '@/lib/formato.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';

export const metadata: Metadata = { title: 'Calendário do anunciante' };

const ROTULO_OCUPACAO: Record<Ocupacao['estado'], string> = {
  bloqueado: 'Bloqueio seu',
  reservado: 'Reserva paga',
  pendente: 'Reserva aguardando pagamento',
};

function texto(valor: string | string[] | undefined): string {
  return typeof valor === 'string' ? valor : '';
}

export default async function PaginaCalendarioAnunciante({ searchParams }: PageProps<'/anunciante/calendario'>) {
  const consulta = await searchParams;
  const { usuario } = await exigirPapel('anunciante');
  const db = await bancoDaRequisicao();
  const imoveis = listarAnunciosDoAnunciante(db, usuario.id).filter((a) => a.setor === 'aluguel' && a.status === 'aprovado');

  if (imoveis.length === 0) {
    return (
      <>
        <h1>Calendário</h1>
        <p className="suave">
          Você ainda não tem imóvel aprovado no setor de aluguel. Cadastre um em{' '}
          <Link href="/anunciante/anuncios/novo">Novo anúncio</Link> e aguarde a aprovação.
        </p>
      </>
    );
  }

  const imovel = imoveis.find((a) => String(a.id) === texto(consulta.anuncio)) ?? imoveis[0]!;
  const agora = new Date();
  const hoje = hojeEmBrasilia(agora);
  const mesMinimo = hoje.slice(0, 7);
  const mesMaximo = somarMeses(mesMinimo, 12);
  const mesPedido = texto(consulta.mes);
  const mesBruto = mesValido(mesPedido) ? mesPedido : mesMinimo;
  const mes = mesBruto < mesMinimo ? mesMinimo : mesBruto > mesMaximo ? mesMaximo : mesBruto;

  const estados = new Map(
    estadoDasNoites(db, imovel.id, primeiroDiaDoMes(mes), fimDoMes(mes), agora).map((dia) => [dia.data, dia.estado]),
  );
  const ocupacoes = ocupacoesNoPeriodo(db, imovel.id, hoje, somarDias(hoje, 400), agora);

  const href = (alvo: AlvoCalendario): string =>
    `/anunciante/calendario?${new URLSearchParams({ anuncio: String(imovel.id), mes: alvo.mes }).toString()}`;

  const codigoErro = texto(consulta.erro);
  const mensagemErro = codigoErro
    ? (MENSAGENS_CALENDARIO as Record<string, string>)[codigoErro] ?? 'Não foi possível alterar o calendário.'
    : null;
  const ok = texto(consulta.ok);

  return (
    <>
      <h1>Calendário</h1>
      {imoveis.length > 1 ? (
        <nav aria-label="Seus imóveis">
          <ul className="lista-imoveis">
            {imoveis.map((outro) => (
              <li key={outro.id}>
                <Link
                  href={`/anunciante/calendario?anuncio=${outro.id}`}
                  aria-current={outro.id === imovel.id ? 'page' : undefined}
                  className={outro.id === imovel.id ? 'botao' : 'botao botao--secundario'}
                >
                  {outro.titulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
      <p>
        Imóvel: <strong>{imovel.titulo}</strong>
      </p>

      {ok === 'bloqueado' || ok === 'desbloqueado' ? (
        <p role="status" className="mensagem mensagem--ok">
          {ok === 'bloqueado' ? 'Datas bloqueadas.' : 'Datas desbloqueadas.'}
        </p>
      ) : null}
      {mensagemErro ? (
        <p role="alert" className="alerta">
          {mensagemErro}
        </p>
      ) : null}

      <CalendarioMensal mes={mes} mesMinimo={mesMinimo} mesMaximo={mesMaximo} estados={estados} href={href} />

      <section aria-labelledby="titulo-bloqueio" className="secao-painel">
        <h2 id="titulo-bloqueio">Bloquear ou desbloquear datas</h2>
        <form action={alterarBloqueio.bind(null, imovel.id)} className="formulario formulario--cartao">
          <label className="campo">
            <span className="campo__rotulo">Primeira noite</span>
            <input type="date" name="inicio" min={hoje} required />
          </label>
          <label className="campo">
            <span className="campo__rotulo">Dia da saída</span>
            <input type="date" name="fim" min={hoje} required />
            <span className="campo__ajuda">A noite deste dia não entra no bloqueio: a saída fica livre para outra entrada.</span>
          </label>
          <div className="acoes">
            <button type="submit" name="acao" value="bloquear" className="botao">
              Bloquear datas
            </button>
            <button type="submit" name="acao" value="desbloquear" className="botao botao--secundario">
              Desbloquear datas
            </button>
          </div>
          <p className="suave">
            Só se desbloqueia o que você mesmo bloqueou. Reserva paga (ou aguardando pagamento) não é desbloqueada.
          </p>
        </form>
      </section>

      <section aria-labelledby="titulo-ocupacoes" className="secao-painel">
        <h2 id="titulo-ocupacoes">Ocupações a partir de hoje</h2>
        {ocupacoes.length === 0 ? (
          <p className="suave">Nada reservado nem bloqueado.</p>
        ) : (
          <div className="lista-pedidos">
          <table className="tabela tabela--empilhada" data-testid="ocupacoes" role="table">
            <caption className="so-leitor">Reservas e bloqueios a partir de hoje</caption>
            <thead role="rowgroup">
              <tr role="row">
                <th scope="col" role="columnheader">Tipo</th>
                <th scope="col" role="columnheader">Entrada</th>
                <th scope="col" role="columnheader">Saída</th>
                <th scope="col" role="columnheader">Pedido</th>
              </tr>
            </thead>
            <tbody role="rowgroup">
              {ocupacoes.map((ocupacao) => (
                <tr key={ocupacao.bloqueioId} role="row">
                  <th scope="row" role="rowheader" data-rotulo="Tipo">{ROTULO_OCUPACAO[ocupacao.estado]}</th>
                  <td role="cell" data-rotulo="Entrada"><span className="mono">{formatarDataIso(ocupacao.inicio)}</span></td>
                  <td role="cell" data-rotulo="Saída"><span className="mono">{formatarDataIso(ocupacao.fim)}</span></td>
                  <td role="cell" data-rotulo="Pedido">
                    <span className="mono">{ocupacao.pedidoId === null ? '—' : `nº ${ocupacao.pedidoId}`}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        )}
      </section>
    </>
  );
}

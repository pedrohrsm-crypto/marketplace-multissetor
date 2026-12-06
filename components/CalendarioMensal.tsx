// Calendário mensal do aluguel (F4). Componente de servidor, sem JavaScript no navegador: cada dia
// livre é um link que devolve a página com a seleção na URL, então funciona por teclado e leitor
// de tela. A REGRA de disponibilidade mora em lib/dominio/calendario.ts; aqui só se desenha o que
// o domínio devolveu (estado de cada noite) e se monta o próximo passo da seleção.
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  fimDoMes,
  NOITES_MAXIMAS,
  noitesEntre,
  periodoLivre,
  primeiroDiaDoMes,
  somarDias,
  somarMeses,
  type EstadoNoite,
} from '@/lib/dominio/calendario.ts';
import { formatarDiaPorExtenso, formatarMes } from '@/lib/formato.ts';

const DIAS_DA_SEMANA = [
  { sigla: 'dom', nome: 'domingo' },
  { sigla: 'seg', nome: 'segunda-feira' },
  { sigla: 'ter', nome: 'terça-feira' },
  { sigla: 'qua', nome: 'quarta-feira' },
  { sigla: 'qui', nome: 'quinta-feira' },
  { sigla: 'sex', nome: 'sexta-feira' },
  { sigla: 'sáb', nome: 'sábado' },
] as const;

const DESCRICAO_ESTADO: Record<EstadoNoite, string> = {
  livre: 'livre',
  passado: 'já passou',
  bloqueado: 'bloqueado pelo anunciante',
  reservado: 'reservado',
  pendente: 'reserva aguardando pagamento',
};

/** Estados em que a noite está tomada (fundo listrado + marca, nunca só cor). */
const OCUPADOS: ReadonlySet<EstadoNoite> = new Set(['bloqueado', 'reservado', 'pendente']);

/** Dia dividido ao meio: a noite anterior e a do próprio dia têm ocupações diferentes. */
type Meio = 'saida' | 'entrada' | 'saida-entrada';

const DESCRICAO_MEIO: Record<Meio, string> = {
  saida: 'saída de uma ocupação',
  entrada: 'entrada de uma ocupação',
  'saida-entrada': 'saída de uma ocupação e entrada de outra',
};

/**
 * A manhã do dia pertence à noite anterior e a tarde à noite do dia. Quando as duas diferem e uma
 * delas está ocupada, o dia é desenhado dividido ao meio (só apresentação: a regra é a do domínio).
 */
function meioDoDia(anterior: EstadoNoite | undefined, atual: EstadoNoite): Meio | null {
  if (anterior === undefined || anterior === atual || anterior === 'passado' || atual === 'passado') return null;
  const saiu = OCUPADOS.has(anterior);
  const entrou = OCUPADOS.has(atual);
  if (saiu && entrou) return 'saida-entrada';
  if (saiu) return 'saida';
  if (entrou) return 'entrada';
  return null;
}

/** `AAAA-MM-DD` → "quarta-feira, 11 de janeiro de 2027" (nome falado do dia). */
function dataPorExtenso(data: string): string {
  const semana = DIAS_DA_SEMANA[new Date(`${data}T00:00:00Z`).getUTCDay()]!.nome;
  return `${semana}, ${formatarDiaPorExtenso(data)} de ${data.slice(0, 4)}`;
}

const MARCA_ESTADO: Record<EstadoNoite, string> = {
  livre: '',
  passado: '',
  bloqueado: '✕',
  reservado: '●',
  pendente: '…',
};

export type AlvoCalendario = { mes: string; entrada: string | null; saida: string | null };

type Propriedades = {
  /** `AAAA-MM` exibido. */
  mes: string;
  /** Primeiro mês navegável (o de hoje) e último (hoje + 12 meses). */
  mesMinimo: string;
  mesMaximo: string;
  /** Estado de cada noite conhecida (inclui as noites entre a entrada escolhida e o mês exibido). */
  estados: ReadonlyMap<string, EstadoNoite>;
  /** Seleção atual; sem ela (calendário do anunciante) os dias não são links. */
  selecao?: { entrada: string | null; saida: string | null };
  /** Último dia que pode ser escolhido como entrada (horizonte de reserva). */
  ultimaEntrada?: string;
  /** Monta o endereço da página para um alvo (mês e seleção). */
  href?: (alvo: AlvoCalendario) => string;
};

/** Dia `data` pode ser a SAÍDA de quem entra em `entrada`? (noites livres entre elas e no máximo 30) */
function podeSerSaida(estados: ReadonlyMap<string, EstadoNoite>, entrada: string, data: string): boolean {
  return data > entrada && noitesEntre(entrada, data) <= NOITES_MAXIMAS && periodoLivre(estados, entrada, data);
}

/** Próximo passo da seleção ao clicar em `data`. */
function alvoDoDia(
  estados: ReadonlyMap<string, EstadoNoite>,
  mes: string,
  data: string,
  selecao: { entrada: string | null; saida: string | null },
  ultimaEntrada: string | undefined,
): { alvo: AlvoCalendario; papel: 'entrada' | 'saida' } | null {
  const { entrada, saida } = selecao;
  const livre = estados.get(data) === 'livre';
  if (entrada && !saida && podeSerSaida(estados, entrada, data)) {
    return { alvo: { mes, entrada, saida: data }, papel: 'saida' };
  }
  if (livre && (ultimaEntrada === undefined || data <= ultimaEntrada)) {
    return { alvo: { mes, entrada: data, saida: null }, papel: 'entrada' };
  }
  return null;
}

export function CalendarioMensal({ mes, mesMinimo, mesMaximo, estados, selecao, ultimaEntrada, href }: Propriedades) {
  const primeiro = primeiroDiaDoMes(mes);
  const fim = fimDoMes(mes);
  const deslocamento = new Date(`${primeiro}T00:00:00Z`).getUTCDay();
  const totalDias = noitesEntre(primeiro, fim);
  const celulas: (string | null)[] = [
    ...Array.from({ length: deslocamento }, () => null),
    ...Array.from({ length: totalDias }, (_, i) => somarDias(primeiro, i)),
  ];
  while (celulas.length % 7 !== 0) celulas.push(null);
  const semanas = Array.from({ length: celulas.length / 7 }, (_, i) => celulas.slice(i * 7, i * 7 + 7));

  const anterior = somarMeses(mes, -1);
  const seguinte = somarMeses(mes, 1);
  const base = { entrada: selecao?.entrada ?? null, saida: selecao?.saida ?? null };

  return (
    <section className="calendario" aria-labelledby="titulo-calendario">
      <div className="calendario__navegacao">
        <h2 id="titulo-calendario" className="calendario__titulo">
          {formatarMes(mes)}
        </h2>
        {href && anterior >= mesMinimo ? (
          <Link href={href({ mes: anterior, ...base })} className="botao botao--secundario calendario__mes">
            <ChevronLeft size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" />
            <span>
              <span className="so-leitor">Mês anterior: </span>
              {formatarMes(anterior)}
            </span>
          </Link>
        ) : (
          <span />
        )}
        {href && seguinte <= mesMaximo ? (
          <Link href={href({ mes: seguinte, ...base })} className="botao botao--secundario calendario__mes">
            <span>
              <span className="so-leitor">Próximo mês: </span>
              {formatarMes(seguinte)}
            </span>
            <ChevronRight size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" />
          </Link>
        ) : (
          <span />
        )}
      </div>

      <table className="calendario__tabela">
        <caption className="so-leitor">Dias de {formatarMes(mes)} e a disponibilidade de cada noite</caption>
        <thead>
          <tr>
            {DIAS_DA_SEMANA.map((dia) => (
              <th key={dia.sigla} scope="col" abbr={dia.nome}>
                {dia.sigla}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {semanas.map((semana, indice) => (
            <tr key={indice}>
              {semana.map((data, coluna) => {
                if (data === null) return <td key={coluna} className="calendario__vazio" />;
                return (
                  <td key={data} className="calendario__celula">
                    {renderizarDia({ data, mes, estados, selecao, ultimaEntrada, href })}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="calendario__legenda" aria-label="Legenda">
        <li>
          <span className="calendario__dia calendario__amostra calendario__dia--livre" aria-hidden="true" /> Livre
        </li>
        <li>
          <span className="calendario__dia calendario__amostra calendario__dia--reservado" aria-hidden="true">
            ●
          </span>{' '}
          Reservado
        </li>
        <li>
          <span className="calendario__dia calendario__amostra calendario__dia--pendente" aria-hidden="true">
            …
          </span>{' '}
          Reserva aguardando pagamento
        </li>
        <li>
          <span className="calendario__dia calendario__amostra calendario__dia--bloqueado" aria-hidden="true">
            ✕
          </span>{' '}
          Bloqueado pelo anunciante
        </li>
        <li>
          <span className="calendario__dia calendario__amostra calendario__dia--livre" data-meio="saida" aria-hidden="true">
            <span className="calendario__dia calendario__manha calendario__dia--reservado" />
          </span>{' '}
          Dia dividido: em cima a noite anterior, embaixo a noite do dia
        </li>
        {selecao ? (
          <li>
            <strong aria-hidden="true">E</strong> entrada · <strong aria-hidden="true">S</strong> saída
          </li>
        ) : null}
      </ul>
    </section>
  );
}

function renderizarDia({
  data,
  mes,
  estados,
  selecao,
  ultimaEntrada,
  href,
}: {
  data: string;
  mes: string;
  estados: ReadonlyMap<string, EstadoNoite>;
  selecao: Propriedades['selecao'];
  ultimaEntrada: Propriedades['ultimaEntrada'];
  href: Propriedades['href'];
}) {
  const estado = estados.get(data) ?? 'livre';
  const numero = Number(data.slice(8));
  const entrada = selecao?.entrada ?? null;
  const saida = selecao?.saida ?? null;
  const naEstadia = entrada !== null && saida !== null && entrada <= data && data < saida;
  const ehEntrada = entrada === data;
  const ehSaida = saida === data;
  const anterior = estados.get(somarDias(data, -1));
  // A seleção do cliente (entrada, saída e estadia) cobre o dia inteiro; o meio só aparece fora dela.
  const meio = ehEntrada || ehSaida || naEstadia ? null : meioDoDia(anterior, estado);

  const alvo = href && selecao ? alvoDoDia(estados, mes, data, selecao, ultimaEntrada) : null;
  const classes = [
    'calendario__dia',
    `calendario__dia--${estado}`,
    naEstadia ? 'calendario__dia--estadia' : '',
    ehEntrada || ehSaida ? 'calendario__dia--marcado' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const partes = [dataPorExtenso(data), DESCRICAO_ESTADO[estado]];
  if (meio) partes.push(DESCRICAO_MEIO[meio]);
  if (ehEntrada) partes.push('data de entrada escolhida');
  if (ehSaida) partes.push('data de saída escolhida');
  if (alvo?.papel === 'saida' && !ehSaida) {
    partes.push(estado === 'livre' ? 'escolher como saída' : 'pode ser a data de saída');
  }
  if (alvo?.papel === 'entrada' && !ehEntrada) partes.push('escolher como entrada');
  const rotulo = partes.join(', ');

  const conteudo = (
    <>
      {meio && anterior ? <span className={`calendario__dia calendario__manha calendario__dia--${anterior}`} aria-hidden="true" /> : null}
      <span className="calendario__numero" aria-hidden="true">
        {numero}
      </span>
      <span className="calendario__marca" aria-hidden="true">
        {ehEntrada ? 'E' : ehSaida ? 'S' : MARCA_ESTADO[estado]}
      </span>
    </>
  );

  if (alvo && href) {
    return (
      <Link
        href={href(alvo.alvo)}
        className={classes}
        aria-label={rotulo}
        aria-current={ehEntrada || ehSaida ? 'date' : undefined}
        data-dia={data}
        data-meio={meio ?? undefined}
      >
        {conteudo}
      </Link>
    );
  }
  return (
    <span className={classes} role="img" aria-label={rotulo} data-dia={data} data-meio={meio ?? undefined}>
      {conteudo}
    </span>
  );
}

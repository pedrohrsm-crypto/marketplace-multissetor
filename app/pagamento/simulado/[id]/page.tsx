import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { decidirPagamentoSimulado } from '@/app/checkout/acoes';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { aceitaPagamento, obterPedido } from '@/lib/dominio/pedidos.ts';
import { formatarCentavos } from '@/lib/formato.ts';
import { modoPagamentos } from '@/lib/pagamentos/index.ts';
import { obterCobrancaSimulada } from '@/lib/pagamentos/simulado.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';

export const metadata: Metadata = { title: 'Pagamento simulado' };

const LADO_QR = 21;

/** Padrão quadriculado derivado do id: parece um QR, mas não codifica nada (é fictício). */
function celulasQr(semente: string): boolean[] {
  const bytes = createHash('sha256').update(semente).digest();
  return Array.from({ length: LADO_QR * LADO_QR }, (_, i) => ((bytes[i % bytes.length] ?? 0) >> (i % 8)) % 2 === 1);
}

function QrFicticio({ semente }: { semente: string }) {
  const celulas = celulasQr(semente);
  return (
    <svg
      className="qr-ficticio"
      viewBox={`0 0 ${LADO_QR} ${LADO_QR}`}
      role="img"
      aria-label="QR Code fictício (não pode ser pago)"
      shapeRendering="crispEdges"
    >
      <rect width={LADO_QR} height={LADO_QR} className="qr-ficticio__fundo" />
      {celulas.map((cheia, i) =>
        cheia ? <rect key={i} x={i % LADO_QR} y={Math.floor(i / LADO_QR)} width={1} height={1} /> : null,
      )}
    </svg>
  );
}

export default async function PaginaPagamentoSimulado({ params }: PageProps<'/pagamento/simulado/[id]'>) {
  const { id } = await params;
  const sessao = await exigirPapel('cliente');
  if (modoPagamentos() !== 'simulado') notFound();
  const db = await bancoDaRequisicao();
  const cobranca = obterCobrancaSimulada(db, id);
  const pedido = cobranca ? obterPedido(db, cobranca.pedidoId) : null;
  if (!cobranca || !pedido || pedido.clienteId !== sessao.usuario.id) notFound();

  const pendente = cobranca.status === 'pendente' && aceitaPagamento(pedido);
  const copiaECola = `PIX-SIMULADO-${cobranca.id.slice(4, 12).toUpperCase()}-${cobranca.valorCentavos}`;

  return (
    <>
      <h1>Pagamento simulado</h1>
      <p className="suave">
        Tela de demonstração: nenhum provedor real é acionado e nenhum valor é cobrado. Os botões abaixo
        disparam o mesmo aviso assinado que o provedor enviaria.
      </p>
      <section className="cartao pagamento-simulado" aria-labelledby="resumo-pagamento">
        <div className="cartao__corpo">
          <h2 id="resumo-pagamento">
            Pedido nº {pedido.id} · {pedido.anuncioTitulo}
          </h2>
          <dl className="dados">
            <dt>Total</dt>
            <dd data-testid="total-simulado">{formatarCentavos(cobranca.valorCentavos)}</dd>
            <dt>Forma</dt>
            <dd>{cobranca.metodo === 'pix' ? 'Pix' : 'Cartão de crédito'}</dd>
          </dl>

          {cobranca.metodo === 'pix' ? (
            <div className="pix-simulado">
              <QrFicticio semente={cobranca.id} />
              <label className="campo">
                <span>Pix copia e cola (fictício)</span>
                <input type="text" readOnly value={copiaECola} />
              </label>
            </div>
          ) : (
            <dl className="dados" aria-label="Cartão de teste">
              <dt>Número</dt>
              <dd>0000 0000 0000 0000 (cartão de teste)</dd>
              <dt>Validade</dt>
              <dd>12/30</dd>
              <dt>CVV</dt>
              <dd>000</dd>
              <dt>Titular</dt>
              <dd>CLIENTE DE TESTE</dd>
            </dl>
          )}

          {pendente ? (
            <div className="acoes">
              <form action={decidirPagamentoSimulado.bind(null, cobranca.id, 'aprovado')}>
                <button type="submit" className="botao">
                  Aprovar pagamento
                </button>
              </form>
              <form action={decidirPagamentoSimulado.bind(null, cobranca.id, 'recusado')}>
                <button type="submit" className="botao botao--perigo">
                  Recusar pagamento
                </button>
              </form>
            </div>
          ) : (
            <p role="status">
              {cobranca.status === 'aprovado'
                ? 'Esta cobrança já foi aprovada.'
                : cobranca.status === 'recusado'
                  ? 'Esta cobrança já foi recusada.'
                  : 'Este pedido não aceita mais pagamento.'}{' '}
              <Link href={`/pedidos?pedido=${pedido.id}`}>Ver meus pedidos</Link>
            </p>
          )}
        </div>
      </section>
    </>
  );
}

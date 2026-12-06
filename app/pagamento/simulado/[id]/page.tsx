import { createHash } from 'node:crypto';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CreditCard, QrCode } from 'lucide-react';
import { decidirPagamentoSimulado } from '@/app/checkout/acoes';
import { ChipStatus } from '@/components/ChipStatus';
import { Dinheiro } from '@/components/Dinheiro';
import { Estado } from '@/components/Estado';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { aceitaPagamento, obterPedido } from '@/lib/dominio/pedidos.ts';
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

  const linkPedidos = (
    <Link href={`/pedidos?pedido=${pedido.id}`} className="botao botao--secundario">
      Ver meus pedidos
    </Link>
  );

  return (
    <>
      <h1>Pagamento simulado</h1>
      <p className="suave">
        Tela de demonstração: nenhum provedor real é acionado e nenhum valor é cobrado. Os botões abaixo
        disparam o mesmo aviso assinado que o provedor enviaria.
      </p>
      <section className="painel-compra pagamento-simulado" aria-labelledby="resumo-pagamento">
        <p className="pagamento-simulado__selo">Pagamento simulado</p>
        <h2 id="resumo-pagamento">
          Pedido nº <span className="mono">{pedido.id}</span> · {pedido.anuncioTitulo}
        </h2>
        <dl className="valores">
          <div>
            <dt>Forma</dt>
            <dd>{cobranca.metodo === 'pix' ? 'Pix' : 'Cartão de crédito'}</dd>
          </div>
          <div className="valores__total">
            <dt>Total</dt>
            <dd data-testid="total-simulado">
              <Dinheiro centavos={cobranca.valorCentavos} tamanho="total" />
            </dd>
          </div>
        </dl>

        {cobranca.metodo === 'pix' ? (
          <div className="pix-simulado">
            <h3 className="pagamento-simulado__metodo">
              <QrCode size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" /> Pix
            </h3>
            <QrFicticio semente={cobranca.id} />
            <label className="campo">
              <span>Pix copia e cola (fictício)</span>
              <input type="text" readOnly value={copiaECola} className="mono" />
            </label>
          </div>
        ) : (
          <div className="cartao-teste">
            <h3 className="pagamento-simulado__metodo">
              <CreditCard size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" /> Cartão de teste
            </h3>
            <dl className="valores" aria-label="Cartão de teste">
              <div>
                <dt>Número</dt>
                <dd className="mono">0000 0000 0000 0000 (cartão de teste)</dd>
              </div>
              <div>
                <dt>Validade</dt>
                <dd className="mono">12/30</dd>
              </div>
              <div>
                <dt>CVV</dt>
                <dd className="mono">000</dd>
              </div>
              <div>
                <dt>Titular</dt>
                <dd>CLIENTE DE TESTE</dd>
              </div>
            </dl>
          </div>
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
        ) : null}
      </section>
      {pendente ? null : cobranca.status === 'aprovado' ? (
        <div role="status" className="pagamento-simulado__resultado">
          <ChipStatus status="aprovado" rotulo="Pagamento aprovado" />
          <p>Esta cobrança já foi aprovada.</p>
          {linkPedidos}
        </div>
      ) : (
        <div role="status" className="pagamento-simulado__resultado">
          <Estado tipo="erro" titulo={cobranca.status === 'recusado' ? 'Pagamento recusado' : 'Pedido encerrado'} acao={linkPedidos}>
            <p>
              {cobranca.status === 'recusado' ? 'Esta cobrança já foi recusada.' : 'Este pedido não aceita mais pagamento.'}
            </p>
          </Estado>
        </div>
      )}
    </>
  );
}

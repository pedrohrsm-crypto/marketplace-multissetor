// Provedor SIMULADO (padrão, sem chave). A tabela `cobrancas_simuladas` (migration 002) faz o papel
// da API do provedor: a página neutra "Pagamento simulado" decide a cobrança e dispara o MESMO
// webhook, assinado no mesmo formato; o webhook consulta o status aqui antes de mudar o pedido.
import { randomUUID } from 'node:crypto';
import { exigirMudancas, inserir, type Banco } from '../db/index.ts';
import { METODOS_PAGAMENTO, type MetodoPagamento } from '../dominio/pedidos.ts';
import type { PagamentoConsultado, ProvedorPagamento, StatusPagamento } from './tipos.ts';

export type CobrancaSimulada = {
  id: string;
  pedidoId: number;
  metodo: MetodoPagamento;
  valorCentavos: number;
  status: 'pendente' | 'aprovado' | 'recusado';
};

const ID_COBRANCA = /^sim_[0-9a-f-]{36}$/;

export function idCobrancaSimuladaValido(id: string): boolean {
  return ID_COBRANCA.test(id);
}

export function obterCobrancaSimulada(db: Banco, id: string): CobrancaSimulada | null {
  if (!idCobrancaSimuladaValido(id)) return null;
  const linha = db
    .prepare('SELECT id, pedido_id, metodo, valor_centavos, status FROM cobrancas_simuladas WHERE id = ?')
    .get(id);
  if (!linha) return null;
  const metodo = String(linha.metodo);
  const status = String(linha.status);
  if (!(METODOS_PAGAMENTO as readonly string[]).includes(metodo)) throw new Error(`Método inesperado: ${metodo}`);
  if (!['pendente', 'aprovado', 'recusado'].includes(status)) throw new Error(`Status inesperado: ${status}`);
  return {
    id: String(linha.id),
    pedidoId: Number(linha.pedido_id),
    metodo: metodo as MetodoPagamento,
    valorCentavos: Number(linha.valor_centavos),
    status: status as CobrancaSimulada['status'],
  };
}

/**
 * Decide uma cobrança pendente (botões "Aprovar"/"Recusar"). Devolve `false` se ela já estava
 * decidida (clique repetido): a decisão anterior vale.
 */
export function decidirCobrancaSimulada(
  db: Banco,
  id: string,
  decisao: 'aprovado' | 'recusado',
  agora: Date = new Date(),
): boolean {
  const resultado = db
    .prepare(
      `UPDATE cobrancas_simuladas SET status = ?, decidido_em = ?
       WHERE id = ? AND status = 'pendente'`,
    )
    .run(decisao, agora.toISOString(), id);
  if (Number(resultado.changes) === 0) {
    if (!obterCobrancaSimulada(db, id)) throw new Error(`Cobrança simulada ${id} não existe.`);
    return false;
  }
  exigirMudancas(resultado, 1, `decidir cobrança simulada ${id}`);
  return true;
}

/**
 * Desfaz a decisão quando o aviso não foi processado (ex.: banco ocupado): no simulado não há
 * provedor para reenviar, então a cobrança volta a pendente e o cliente decide de novo.
 */
export function reabrirCobrancaSimulada(db: Banco, id: string): void {
  const resultado = db
    .prepare("UPDATE cobrancas_simuladas SET status = 'pendente', decidido_em = NULL WHERE id = ? AND status <> 'pendente'")
    .run(id);
  exigirMudancas(resultado, 1, `reabrir cobrança simulada ${id}`);
}

export function criarProvedorSimulado(db: Banco): ProvedorPagamento {
  return {
    nome: 'simulado',
    async criarCobranca(pedido, metodo) {
      const id = `sim_${randomUUID()}`;
      inserir(
        db,
        `INSERT INTO cobrancas_simuladas (id, pedido_id, metodo, valor_centavos)
         VALUES (:id, :pedido_id, :metodo, :valor)`,
        { id, pedido_id: pedido.id, metodo, valor: pedido.valorCentavos },
        `criar cobrança simulada do pedido ${pedido.id}`,
      );
      return { id, redirecionarPara: `/pagamento/simulado/${id}` };
    },
    async consultarPagamento(id): Promise<PagamentoConsultado | null> {
      const cobranca = obterCobrancaSimulada(db, id);
      if (!cobranca) return null;
      const status: StatusPagamento = cobranca.status;
      return { id: cobranca.id, status, pedidoId: cobranca.pedidoId, valorCentavos: cobranca.valorCentavos };
    },
  };
}

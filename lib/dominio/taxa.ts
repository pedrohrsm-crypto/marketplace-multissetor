// Regra da taxa da plataforma — mora SÓ aqui (CLAUDE.md: regra de negócio num lugar só).
// Dinheiro em centavos inteiros; taxa em pontos-base (1% = 100 bps).
// Arredondamento: meio para cima (comercial), no centavo, calculado com BigInt (exato).
import { exigirMudancas, type Banco } from '../db/index.ts';
import { SETORES, type SlugSetor } from '../db/consultas.ts';

/** Limites que o administrador pode gravar pela tela (0% a 30%). */
export const TAXA_BPS_MIN = 0;
export const TAXA_BPS_MAX = 3000;

const BPS_INTEIRO = 10_000n;

export type DivisaoTaxa = { taxaCentavos: number; liquidoCentavos: number };

/**
 * Divide o subtotal entre a plataforma (taxa) e o anunciante (líquido).
 * taxa = round_half_up(subtotal × bps / 10000); líquido = subtotal − taxa (a soma fecha sempre).
 * Ex.: 1999 centavos × 1250 bps = 249,875 → 250 de taxa e 1749 de líquido.
 * `taxaBps` aceita 0–10000 (o pedido guarda o snapshot da taxa do setor; o limite da tela é outro).
 */
export function calcularTaxa(subtotalCentavos: number, taxaBps: number): DivisaoTaxa {
  if (!Number.isSafeInteger(subtotalCentavos) || subtotalCentavos < 0) {
    throw new Error(`Subtotal inválido (centavos inteiros ≥ 0): ${subtotalCentavos}`);
  }
  if (!Number.isSafeInteger(taxaBps) || taxaBps < 0 || taxaBps > 10_000) {
    throw new Error(`Taxa inválida (bps inteiro entre 0 e 10000): ${taxaBps}`);
  }
  const produto = BigInt(subtotalCentavos) * BigInt(taxaBps);
  const taxa = (produto + BPS_INTEIRO / 2n) / BPS_INTEIRO;
  const taxaCentavos = Number(taxa);
  return { taxaCentavos, liquidoCentavos: subtotalCentavos - taxaCentavos };
}

export type ResultadoValidacaoTaxa = { ok: true; taxaBps: number } | { ok: false; erro: string };

/**
 * Lê a taxa digitada pelo administrador em bps (inteiro de 0 a 3000).
 * Aceita só dígitos: "1250" → 1250. Nada de vírgula, sinal ou notação científica.
 */
export function validarTaxaBps(entrada: unknown): ResultadoValidacaoTaxa {
  const texto = typeof entrada === 'string' ? entrada.trim() : '';
  if (!/^\d{1,5}$/.test(texto)) {
    return { ok: false, erro: `Informe um número inteiro de pontos-base, de ${TAXA_BPS_MIN} a ${TAXA_BPS_MAX}.` };
  }
  const taxaBps = Number(texto);
  if (taxaBps < TAXA_BPS_MIN || taxaBps > TAXA_BPS_MAX) {
    return { ok: false, erro: `A taxa precisa ficar entre ${TAXA_BPS_MIN} e ${TAXA_BPS_MAX} bps (0% a 30%).` };
  }
  return { ok: true, taxaBps };
}

export function ehSlugSetor(valor: unknown): valor is SlugSetor {
  return typeof valor === 'string' && (SETORES as readonly string[]).includes(valor);
}

/**
 * Grava a nova taxa do setor com quem alterou e quando. Lança se a taxa estiver fora do
 * intervalo da tela, se o setor não existir ou se `adminId` não for administrador (o UPDATE
 * não casa e `changes` ≠ 1). A Server Function também exige o papel: são duas barreiras.
 */
export function atualizarTaxaSetor(
  db: Banco,
  entrada: { setor: SlugSetor; taxaBps: number; adminId: number },
): void {
  if (!Number.isSafeInteger(entrada.taxaBps) || entrada.taxaBps < TAXA_BPS_MIN || entrada.taxaBps > TAXA_BPS_MAX) {
    throw new Error(`Taxa fora do intervalo ${TAXA_BPS_MIN}–${TAXA_BPS_MAX} bps: ${entrada.taxaBps}`);
  }
  const resultado = db
    .prepare(
      `UPDATE setores
       SET taxa_bps = :taxa_bps,
           atualizado_por = :admin_id,
           atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
       WHERE slug = :slug
         AND EXISTS (SELECT 1 FROM usuarios WHERE id = :admin_id AND papel = 'admin')`,
    )
    .run({ taxa_bps: entrada.taxaBps, admin_id: entrada.adminId, slug: entrada.setor });
  exigirMudancas(resultado, 1, `atualizar taxa do setor ${entrada.setor}`);
}

export type TaxaSetor = {
  slug: SlugSetor;
  nome: string;
  taxaBps: number;
  atualizadoEm: string;
  atualizadoPor: string | null;
};

/** Taxas de todos os setores, com o nome de quem alterou por último (tela /admin/taxas). */
export function listarTaxasSetores(db: Banco): TaxaSetor[] {
  return db
    .prepare(
      `SELECT s.slug, s.nome, s.taxa_bps, s.atualizado_em, u.nome AS atualizado_por
       FROM setores s LEFT JOIN usuarios u ON u.id = s.atualizado_por
       ORDER BY CASE s.slug WHEN 'comida' THEN 1 WHEN 'servicos' THEN 2 ELSE 3 END`,
    )
    .all()
    .map((linha) => {
      const { slug, nome, taxa_bps, atualizado_em, atualizado_por } = linha;
      if (!ehSlugSetor(slug) || typeof nome !== 'string' || typeof atualizado_em !== 'string') {
        throw new Error('Linha de setor inválida.');
      }
      const taxaBps = Number(taxa_bps);
      if (!Number.isSafeInteger(taxaBps)) throw new Error(`Taxa do setor ${slug} não é inteira.`);
      if (atualizado_por !== null && typeof atualizado_por !== 'string') {
        throw new Error(`Autor da taxa do setor ${slug} inválido.`);
      }
      return { slug, nome, taxaBps, atualizadoEm: atualizado_em, atualizadoPor: atualizado_por };
    });
}

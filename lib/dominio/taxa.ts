// Regra da taxa da plataforma — mora SÓ aqui (CLAUDE.md: arredondamento num lugar só).
// Criado pela F3 (checkout-pagamentos, #3) com a assinatura combinada com a F2 (#2), dona deste
// arquivo: na integração o PM fica com uma das versões (a da F2 prevalece se o contrato for o mesmo).

export type TaxaCalculada = { taxaCentavos: number; liquidoCentavos: number };

/**
 * Taxa sobre o subtotal, em centavos inteiros, arredondada **meia para cima** (0,5 centavo sobe).
 * Ex.: 1999 centavos × 1250 bps = 249,875 → 250; líquido = 1749.
 * Aritmética só com inteiros: (subtotal × bps + 5000) ÷ 10000, divisão inteira.
 */
export function calcularTaxa(subtotalCentavos: number, taxaBps: number): TaxaCalculada {
  if (!Number.isSafeInteger(subtotalCentavos) || subtotalCentavos < 0) {
    throw new Error(`Subtotal em centavos inválido: ${subtotalCentavos}`);
  }
  if (!Number.isSafeInteger(taxaBps) || taxaBps < 0 || taxaBps > 10_000) {
    throw new Error(`Taxa em bps inválida: ${taxaBps}`);
  }
  const produto = BigInt(subtotalCentavos) * BigInt(taxaBps);
  const taxaCentavos = Number((produto + 5000n) / 10_000n);
  return { taxaCentavos, liquidoCentavos: subtotalCentavos - taxaCentavos };
}

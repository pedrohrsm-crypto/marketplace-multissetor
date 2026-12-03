// Formatação para a interface (pt-BR). Só apresentação: nenhum cálculo de dinheiro mora aqui.
import type { Unidade } from './db/consultas.ts';

const reais = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 289000 → "R$ 2.890,00". Recebe centavos inteiros. */
export function formatarCentavos(centavos: number): string {
  if (!Number.isSafeInteger(centavos)) throw new Error(`Valor em centavos inválido: ${centavos}`);
  return reais.format(centavos / 100);
}

/** 1200 bps → "12%"; 1250 → "12,5%". */
export function formatarBps(bps: number): string {
  return `${(bps / 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`;
}

const rotulosUnidade: Record<Unidade, string> = { item: 'por item', hora: 'por hora', noite: 'por noite' };

export function rotuloUnidade(unidade: Unidade): string {
  return rotulosUnidade[unidade];
}

const rotulosPapel = { cliente: 'Cliente', anunciante: 'Anunciante', admin: 'Administrador' } as const;

export function rotuloPapel(papel: keyof typeof rotulosPapel): string {
  return rotulosPapel[papel];
}

const dataHora = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'America/Sao_Paulo',
});

/** Instante ISO (UTC) → "03/12/2026, 18:05" no horário de Brasília. */
export function formatarDataHora(iso: string): string {
  return dataHora.format(new Date(iso));
}

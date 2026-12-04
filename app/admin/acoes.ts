'use server';
// Server Functions do administrador. Cada uma chama exigirPapel('admin') ANTES de ler o
// formulário: a Server Function é alcançável por POST direto, não só pela interface.
import { redirect } from 'next/navigation';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { moderarAnuncio, validarMotivo, type DecisaoModeracao } from '@/lib/dominio/anuncios.ts';
import { atualizarTaxaSetor, ehSlugSetor, validarTaxaBps } from '@/lib/dominio/taxa.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { recusarEscritaNaDemo } from '@/lib/demo-guarda.ts';

function lerId(valor: FormDataEntryValue | null): number | null {
  const id = Number(valor);
  return typeof valor === 'string' && Number.isSafeInteger(id) && id > 0 ? id : null;
}

async function moderar(formulario: FormData, decisao: DecisaoModeracao): Promise<never> {
  const { usuario } = await exigirPapel('admin');
  const anuncioId = lerId(formulario.get('anuncio_id'));
  if (anuncioId === null) redirect('/admin/aprovacoes?resultado=erro');

  let falhou = false;
  try {
    moderarAnuncio(await bancoDaRequisicao(), anuncioId, usuario.id, decisao);
  } catch (erro) {
    // Já moderado por outra aba, anúncio inexistente ou falha de banco: registra e avisa.
    console.error(`Falha ao moderar o anúncio ${anuncioId}:`, erro);
    falhou = true;
  }
  if (falhou) redirect(`/admin/aprovacoes?resultado=erro&id=${anuncioId}`);
  const resultado = decisao.decisao === 'aprovar' ? 'aprovado' : 'rejeitado';
  redirect(`/admin/aprovacoes?resultado=${resultado}&id=${anuncioId}`);
}

export async function aprovarAnuncioAcao(formulario: FormData): Promise<void> {
  recusarEscritaNaDemo();
  await moderar(formulario, { decisao: 'aprovar' });
}

export async function rejeitarAnuncioAcao(formulario: FormData): Promise<void> {
  recusarEscritaNaDemo();
  await exigirPapel('admin');
  const anuncioId = lerId(formulario.get('anuncio_id'));
  const motivo = validarMotivo(formulario.get('motivo'));
  if (!motivo.ok) {
    redirect(`/admin/aprovacoes?resultado=erro-motivo${anuncioId ? `&id=${anuncioId}` : ''}`);
  }
  await moderar(formulario, { decisao: 'rejeitar', motivo: motivo.motivo });
}

export async function salvarTaxaAcao(formulario: FormData): Promise<void> {
  recusarEscritaNaDemo();
  const { usuario } = await exigirPapel('admin');
  const setor = formulario.get('setor');
  if (!ehSlugSetor(setor)) redirect('/admin/taxas?resultado=erro');
  const valor = formulario.get('taxa_bps');
  const taxa = validarTaxaBps(valor);
  if (!taxa.ok) {
    const digitado = typeof valor === 'string' ? valor.slice(0, 12) : '';
    redirect(`/admin/taxas?resultado=invalida&setor=${setor}&valor=${encodeURIComponent(digitado)}`);
  }

  let falhou = false;
  try {
    atualizarTaxaSetor(await bancoDaRequisicao(), { setor, taxaBps: taxa.taxaBps, adminId: usuario.id });
  } catch (erro) {
    console.error(`Falha ao gravar a taxa do setor ${setor}:`, erro);
    falhou = true;
  }
  if (falhou) redirect(`/admin/taxas?resultado=erro&setor=${setor}`);
  redirect(`/admin/taxas?resultado=salva&setor=${setor}`);
}

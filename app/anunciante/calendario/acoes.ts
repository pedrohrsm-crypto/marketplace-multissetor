'use server';
// Server Function do calendário do anunciante (F4): bloquear e desbloquear datas do PRÓPRIO imóvel.
// A autorização é dupla: `exigirPapel('anunciante')` aqui e a conferência de dono no domínio.
import { redirect } from 'next/navigation';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { bloquearPeriodo, desbloquearPeriodo, ErroCalendario, mesValido } from '@/lib/dominio/calendario.ts';
import { exigirPapel } from '@/lib/sessao/index.ts';
import { recusarEscritaNaDemo } from '@/lib/demo-guarda.ts';

function texto(valor: FormDataEntryValue | null): string {
  return typeof valor === 'string' ? valor : '';
}

export async function alterarBloqueio(anuncioId: number, formulario: FormData): Promise<void> {
  recusarEscritaNaDemo();
  const { usuario } = await exigirPapel('anunciante');
  const db = await bancoDaRequisicao();
  const acao = texto(formulario.get('acao'));
  const inicio = texto(formulario.get('inicio'));
  const fim = texto(formulario.get('fim'));
  const parametros = new URLSearchParams({ anuncio: String(anuncioId) });
  if (mesValido(inicio.slice(0, 7))) parametros.set('mes', inicio.slice(0, 7));

  try {
    if (acao === 'bloquear') {
      bloquearPeriodo(db, { anuncioId, anuncianteId: usuario.id, inicio, fim });
      parametros.set('ok', 'bloqueado');
    } else if (acao === 'desbloquear') {
      desbloquearPeriodo(db, { anuncioId, anuncianteId: usuario.id, inicio, fim });
      parametros.set('ok', 'desbloqueado');
    } else {
      parametros.set('erro', 'datas_invalidas');
    }
  } catch (erro) {
    if (!(erro instanceof ErroCalendario)) throw erro;
    parametros.set('erro', erro.codigo);
  }
  redirect(`/anunciante/calendario?${parametros.toString()}`);
}

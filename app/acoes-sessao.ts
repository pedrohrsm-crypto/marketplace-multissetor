'use server';
// Server Functions do login de demonstração.
import { redirect } from 'next/navigation';
import { obterBanco } from '@/lib/db/index.ts';
import { obterUsuario } from '@/lib/db/consultas.ts';
import { encerrarSessao, iniciarSessao } from '@/lib/sessao/index.ts';

export async function entrarComo(formulario: FormData): Promise<void> {
  const id = Number(formulario.get('usuario_id'));
  if (!Number.isSafeInteger(id) || id <= 0) {
    redirect('/entrar?erro=perfil');
  }
  const usuario = obterUsuario(obterBanco(), id);
  if (!usuario) {
    redirect('/entrar?erro=perfil');
  }
  await iniciarSessao(usuario.id);
  redirect('/');
}

export async function sair(): Promise<void> {
  await encerrarSessao();
  redirect('/');
}

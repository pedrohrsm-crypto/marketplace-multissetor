import type { Metadata } from 'next';
import { entrarComo } from '@/app/acoes-sessao';
import { listarUsuarios, PAPEIS, type Papel } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { rotuloPapel } from '@/lib/formato.ts';
import { obterSessao } from '@/lib/sessao/index.ts';

export const metadata: Metadata = { title: 'Entrar' };

const descricaoPapel: Record<Papel, string> = {
  cliente: 'Navega pelos setores, faz pedidos e reservas.',
  anunciante: 'Publica anúncios e acompanha vendas no painel.',
  admin: 'Aprova anúncios e define a taxa de cada setor.',
};

export default async function PaginaEntrar({ searchParams }: PageProps<'/entrar'>) {
  const { erro } = await searchParams;
  const sessao = await obterSessao();
  const usuarios = listarUsuarios(await bancoDaRequisicao());

  return (
    <>
      <h1>Entrar com um perfil de demonstração</h1>
      <p className="suave">
        Não há senha nem cadastro: escolha um perfil fictício. A sessão fica num cookie assinado e
        some ao clicar em Sair.
      </p>
      {erro ? (
        <p role="alert" className="aviso">
          Perfil não encontrado. Escolha um da lista.
        </p>
      ) : null}
      <div className="perfis">
        {PAPEIS.map((papel) => (
          <section key={papel} aria-labelledby={`papel-${papel}`}>
            <h2 id={`papel-${papel}`}>{rotuloPapel(papel)}</h2>
            <p className="suave">{descricaoPapel[papel]}</p>
            <ul className="lista-perfis">
              {usuarios
                .filter((usuario) => usuario.papel === papel)
                .map((usuario) => (
                  <li key={usuario.id}>
                    <form action={entrarComo}>
                      <input type="hidden" name="usuario_id" value={usuario.id} />
                      <button
                        type="submit"
                        className="perfil-opcao"
                        aria-current={sessao?.usuario.id === usuario.id ? 'true' : undefined}
                      >
                        <strong>Entrar como {usuario.nome}</strong>
                        <span className="suave">{usuario.email}</span>
                      </button>
                    </form>
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

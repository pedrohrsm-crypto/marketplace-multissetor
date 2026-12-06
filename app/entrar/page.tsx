import type { Metadata } from 'next';
import { Shield, ShoppingBag, Store, type LucideIcon } from 'lucide-react';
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

const iconePapel: Record<Papel, LucideIcon> = {
  cliente: ShoppingBag,
  anunciante: Store,
  admin: Shield,
};

export default async function PaginaEntrar({ searchParams }: PageProps<'/entrar'>) {
  const { erro } = await searchParams;
  const sessao = await obterSessao();
  const usuarios = listarUsuarios(await bancoDaRequisicao());

  return (
    <>
      <div className="entrar__intro">
        <h1>Entrar com um perfil de demonstração</h1>
        <p className="suave">
          Não há senha nem cadastro: escolha um perfil fictício. A sessão fica num cookie assinado e
          some ao clicar em Sair.
        </p>
      </div>
      {erro ? (
        <p role="alert" className="alerta">
          Perfil não encontrado. Escolha um da lista.
        </p>
      ) : null}
      <div className="perfis">
        {PAPEIS.map((papel) => {
          const Icone = iconePapel[papel];
          return (
            <section key={papel} className="perfis__grupo" aria-labelledby={`papel-${papel}`}>
              <h2 id={`papel-${papel}`}>
                <Icone size="1.5rem" strokeWidth={2} aria-hidden="true" focusable="false" />
                {rotuloPapel(papel)}
              </h2>
              <p className="suave">{descricaoPapel[papel]}</p>
              <ul className="lista-perfis">
                {usuarios
                  .filter((usuario) => usuario.papel === papel)
                  .map((usuario) => {
                    const atual = sessao?.usuario.id === usuario.id;
                    return (
                      <li key={usuario.id}>
                        <form action={entrarComo}>
                          <input type="hidden" name="usuario_id" value={usuario.id} />
                          <button
                            type="submit"
                            className="perfil-opcao"
                            aria-current={atual ? 'true' : undefined}
                          >
                            <strong>Entrar como {usuario.nome}</strong>
                            <span className="perfil-opcao__email suave">{usuario.email}</span>
                            {atual ? <span className="etiqueta perfil-opcao__atual" aria-hidden="true">Perfil atual</span> : null}
                          </button>
                        </form>
                      </li>
                    );
                  })}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}

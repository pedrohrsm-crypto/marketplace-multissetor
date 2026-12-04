import Link from 'next/link';
import { sair } from '@/app/acoes-sessao';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { rotuloPapel } from '@/lib/formato.ts';
import { obterSessao } from '@/lib/sessao/index.ts';

export async function Cabecalho() {
  const sessao = await obterSessao();
  const setores = listarSetores(await bancoDaRequisicao());

  return (
    <header className="cabecalho">
      <div className="cabecalho__interno">
        <Link href="/" className="marca">
          Marketplace Multissetor
        </Link>
        <nav aria-label="Navegação principal">
          <ul className="navegacao">
            {setores.map((setor) => (
              <li key={setor.slug}>
                <Link href={`/setor/${setor.slug}`}>{setor.nome}</Link>
              </li>
            ))}
            {/* F5 painel-anunciante */}
            {sessao?.usuario.papel === 'anunciante' ? (
              <li>
                <Link href="/anunciante">Painel</Link>
              </li>
            ) : null}
            {sessao?.usuario.papel === 'anunciante' ? (
              <li>
                <Link href="/anunciante/anuncios">Meus anúncios</Link>
              </li>
            ) : null}
            {/* F4 calendario */}
            {sessao?.usuario.papel === 'anunciante' ? (
              <li>
                <Link href="/anunciante/calendario">Calendário</Link>
              </li>
            ) : null}
            {sessao?.usuario.papel === 'admin' ? (
              <>
                <li>
                  <Link href="/admin/aprovacoes">Aprovações</Link>
                </li>
                <li>
                  <Link href="/admin/taxas">Taxas</Link>
                </li>
              </>
            ) : null}
          </ul>
        </nav>
        <div className="perfil" data-testid="perfil-ativo">
          {sessao ? (
            <>
              <span>
                <span className="suave">Perfil: </span>
                <strong>{sessao.usuario.nome}</strong>{' '}
                <span className="etiqueta">{rotuloPapel(sessao.usuario.papel)}</span>
              </span>
              {sessao.usuario.papel === 'cliente' ? <Link href="/pedidos">Meus pedidos</Link> : null}
              <Link href="/entrar">Trocar perfil</Link>
              <form action={sair}>
                <button type="submit" className="botao botao--secundario">
                  Sair
                </button>
              </form>
            </>
          ) : (
            <Link href="/entrar" className="botao">
              Entrar
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

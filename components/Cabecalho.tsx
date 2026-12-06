import Link from 'next/link';
import { sair } from '@/app/acoes-sessao';
import { listarSetores } from '@/lib/db/consultas.ts';
import { bancoDaRequisicao } from '@/lib/db/requisicao.ts';
import { rotuloPapel } from '@/lib/formato.ts';
import { obterSessao } from '@/lib/sessao/index.ts';
import { GavetaNavegacao } from './GavetaNavegacao';
import { PilulaSetor } from './PilulaSetor';

/** Links de cada perfil (mesmos destinos de antes do redesign). */
const LINKS_DO_PAPEL = {
  cliente: [],
  // F5 painel-anunciante e F4 calendario
  anunciante: [
    { href: '/anunciante', rotulo: 'Painel' },
    { href: '/anunciante/anuncios', rotulo: 'Meus anúncios' },
    { href: '/anunciante/calendario', rotulo: 'Calendário' },
  ],
  admin: [
    { href: '/admin/aprovacoes', rotulo: 'Aprovações' },
    { href: '/admin/taxas', rotulo: 'Taxas' },
  ],
} as const;

export async function Cabecalho() {
  const sessao = await obterSessao();
  const setores = listarSetores(await bancoDaRequisicao());
  const linksPapel = sessao ? LINKS_DO_PAPEL[sessao.usuario.papel] : [];

  return (
    <header className="cabecalho">
      <div className="cabecalho__interno">
        <Link href="/" className="marca">
          Marketplace Multissetor
        </Link>
        {/* No celular, quem não entrou vê o "Entrar" sem abrir a gaveta (a conta fica à direita). */}
        {sessao ? null : (
          <Link href="/entrar" className="botao so-celular">
            Entrar
          </Link>
        )}
        <GavetaNavegacao>
          <nav aria-label="Navegação principal" className="navegacao">
            <ul className="navegacao navegacao--setores">
              {setores.map((setor) => (
                <li key={setor.slug}>
                  <PilulaSetor setor={setor.slug} rotulo={setor.nome} href={`/setor/${setor.slug}`} />
                </li>
              ))}
            </ul>
            {linksPapel.length > 0 ? (
              <ul className="navegacao navegacao--papel">
                {linksPapel.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href}>{link.rotulo}</Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </nav>
          <div className={sessao ? 'perfil' : 'perfil perfil--sem-sessao'} data-testid="perfil-ativo">
            {sessao ? (
              <>
                <span>
                  <span className="suave">Perfil: </span>
                  <strong>{sessao.usuario.nome}</strong>{' '}
                  <span className="etiqueta">{rotuloPapel(sessao.usuario.papel)}</span>
                </span>
                <span className="perfil__links">
                  {sessao.usuario.papel === 'cliente' ? <Link href="/pedidos">Meus pedidos</Link> : null}
                  <Link href="/entrar">Trocar perfil</Link>
                </span>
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
        </GavetaNavegacao>
      </div>
    </header>
  );
}

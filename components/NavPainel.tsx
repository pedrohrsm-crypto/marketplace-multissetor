'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CalendarDays, ClipboardCheck, LayoutDashboard, Percent, Tag, type LucideIcon } from 'lucide-react';

export type PapelPainel = 'anunciante' | 'admin';

type Item = { href: string; rotulo: string; Icone: LucideIcon; /** Rotas filhas também marcam o item. */ prefixo: boolean };

/** Itens de cada painel. Um só componente atende os dois papéis; só esta lista muda. */
const ITENS: Record<PapelPainel, readonly Item[]> = {
  anunciante: [
    { href: '/anunciante', rotulo: 'Painel', Icone: LayoutDashboard, prefixo: false },
    { href: '/anunciante/anuncios', rotulo: 'Meus anúncios', Icone: Tag, prefixo: true },
    { href: '/anunciante/calendario', rotulo: 'Calendário', Icone: CalendarDays, prefixo: true },
  ],
  admin: [
    { href: '/admin/aprovacoes', rotulo: 'Aprovações', Icone: ClipboardCheck, prefixo: true },
    { href: '/admin/taxas', rotulo: 'Taxas', Icone: Percent, prefixo: true },
  ],
};

/** Item ativo: caminho igual, ou (quando `prefixo`) caminho dentro dele. */
export function itemAtivo(item: Pick<Item, 'href' | 'prefixo'>, caminho: string): boolean {
  return caminho === item.href || (item.prefixo && caminho.startsWith(`${item.href}/`));
}

/** Lista de links da barra lateral; o item da rota atual leva `aria-current="page"`. */
export function NavPainel({ papel }: { papel: PapelPainel }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Menu do painel" className="painel__nav">
      <ul>
        {ITENS[papel].map((item) => (
          <li key={item.href}>
            <Link href={item.href} aria-current={itemAtivo(item, caminho) ? 'page' : undefined}>
              <item.Icone size="1.25rem" strokeWidth={2} aria-hidden="true" focusable="false" />
              {item.rotulo}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

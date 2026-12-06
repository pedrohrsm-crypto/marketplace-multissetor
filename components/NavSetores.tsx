'use client';

import { usePathname } from 'next/navigation';
import type { Setor } from '@/lib/db/consultas.ts';
import { PilulaSetor } from './PilulaSetor';

/** Pílulas de setor do cabeçalho: a da rota atual (`/setor/<slug>`) leva `aria-current="page"`. */
export function NavSetores({ setores }: { setores: Setor[] }) {
  const caminho = usePathname();
  return (
    <ul className="navegacao navegacao--setores">
      {setores.map((setor) => {
        const href = `/setor/${setor.slug}`;
        return (
          <li key={setor.slug}>
            <PilulaSetor setor={setor.slug} rotulo={setor.nome} href={href} atual={caminho === href} />
          </li>
        );
      })}
    </ul>
  );
}

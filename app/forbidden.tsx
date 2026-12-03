import Link from 'next/link';

export default function Proibido() {
  return (
    <>
      <h1>Acesso negado</h1>
      <p>Este perfil de demonstração não tem permissão para ver esta página.</p>
      <p>
        <Link href="/entrar">Trocar de perfil</Link>
      </p>
    </>
  );
}

import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Habilita forbidden() para exigirPapel() responder 403 no servidor.
  experimental: {
    authInterrupts: true,
    agentUpgrade: false,
  },
  poweredByHeader: false,
  // F8 (modo demo): o banco em memória é montado a partir das migrations SQL na primeira requisição;
  // sem isto o host serverless não leva db/migrations para a função.
  outputFileTracingIncludes: {
    '/*': ['./db/migrations/*.sql'],
  },
  // O CLAUDE.md já manda ler a doc instalada do Next; não gerar AGENTS.md no `next dev`
  // (nem as regras, nem os lembretes de atualização em experimental.agentUpgrade).
  agentRules: false,
};

export default nextConfig;

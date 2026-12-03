import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Habilita forbidden() para exigirPapel() responder 403 no servidor.
  experimental: {
    authInterrupts: true,
    agentUpgrade: false,
  },
  poweredByHeader: false,
  // O CLAUDE.md já manda ler a doc instalada do Next; não gerar AGENTS.md no `next dev`
  // (nem as regras, nem os lembretes de atualização em experimental.agentUpgrade).
  agentRules: false,
};

export default nextConfig;

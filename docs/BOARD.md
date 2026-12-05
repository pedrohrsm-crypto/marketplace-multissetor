# Board — marketplace-multissetor

> Único escritor: o PM. Atualizado em 2026-12-04 (MVP pronto) · Sprint atual: [2026-S49](sprints/2026-S49.md)
> WIP de execução: **2** (D5). Ordem pelas dependências.

| # | Frente | Issue | Depende de | Classe | Coluna | Sessão | PR |
|---|---|---|---|---|---|---|---|
| F1 | fundacao | #1 | — | estrutural | Concluída (03-Dez) | arquivada | #11 |
| F2 | catalogo-admin | #2 | F1 | padrão | Concluída (04-Dez) | arquivada | #13 |
| F3 | checkout-pagamentos | #3 | F1 (usa `calcularTaxa` da F2) | padrão | Concluída (04-Dez) | arquivada | #14 |
| F4 | calendario-aluguel | #4 | F1, F3 | padrão | Concluída (04-Dez) | arquivada | #17 |
| F5 | painel-anunciante | #5 | F1, F2, F3 | padrão | Concluída (04-Dez) | arquivada | #16 |
| F6 | readme-demo | #6 (+ #12) | F1–F5 (começo antecipado) | data-fixa | Concluída (04-Dez) | arquivada | #19 |

## Riscos e decisões
| ID | Issue | Exposição | Resposta |
|---|---|---|---|
| R1 · `node:sqlite` no Next | #7 | 6 | mitigar na F1 |
| R2 · sem credencial sandbox | #8 | 6 | mitigar: modo simulado padrão |
| R3 · SQLite na Vercel | #9 | 3 | aceitar/mitigar na F6 |
| D1 · stack | #10 | — | decidida |
| Ajustes opcionais da F1 | #12 | — | item 1 nos briefs F2/F3; 2 e 3 na F6 |

## Concluídas
| Item | Data | Commit |
|---|---|---|
| M0 · base do repositório | 2026-12-03 | primeiro commit da `main` |
| F1 · fundacao (PR #11, revisão `aprovar`, CI verde) | 2026-12-03 | `7a43393` |
| F2 · catalogo-admin (PR #13, revisão `aprovar`, CI verde) | 2026-12-04 | `f6c0e29` |
| F3 · checkout-pagamentos (PR #14, 1 devolução por conflito com a F2; revisão `aprovar`, CI verde) | 2026-12-04 | `0b4ee2a` |
| F4 · calendario-aluguel (PR #17, 1 devolução: teste de concorrência e regra do prazo; revisão `aprovar`, CI verde) | 2026-12-04 | `624f69c` |
| F5 · painel-anunciante (PR #16, 1 devolução: regra do prazo, mescla com a F4, testes de escape; revisão `aprovar`, CI verde) | 2026-12-04 | `eada271` |
| F6 · readme-demo (PR #19, 2 devoluções de texto; revisão `aprovar`, CI verde) | 2026-12-04 | `b61e16d` |
| F7 · checkout-360 (PR #20, issue #18, revisão `aprovar`, CI verde) | 2026-12-04 | `0f9460f` |
| PR #15 (permissões) fechado por decisão do Pedro | 2026-12-04 | — |
| F8 · demo-somente-leitura (PR #22, issue #21, revisão `aprovar`, CI verde) | 2026-12-04 | `309855a` |
| Demo pública na Vercel: https://marketplace-multissetor.vercel.app | 2026-12-05 | `309855a` |
| **M3 · MVP pronto** (D7 cumprida; CI verde na `main`) | 2026-12-04 | `b61e16d` |

## Pendências conhecidas (fora do MVP)
| Item | Issue |
|---|---|
| Exceção dos rodapés de atribuição no `CLAUDE.md` (bloqueada pelo classificador da sessão; o Pedro edita) | — |

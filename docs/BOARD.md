# Board — marketplace-multissetor

> Único escritor: o PM. Atualizado em 2026-12-03 · Sprint atual: [2026-S49](sprints/2026-S49.md)
> WIP de execução: **2** (D5). Ordem pelas dependências.

| # | Frente | Issue | Depende de | Classe | Modelo | Coluna | Sessão | PR |
|---|---|---|---|---|---|---|---|---|
| F1 | fundacao | #1 | — | estrutural | Opus | Execução (03-Dez) | `session_016M95sdM5yqqHtHYrj8KycW` | — |
| F2 | catalogo-admin | #2 | F1 | padrão | Opus | Pronta | — | — |
| F3 | checkout-pagamentos | #3 | F1 (usa `calcularTaxa` da F2) | padrão | Opus | Pronta | — | — |
| F4 | calendario-aluguel | #4 | F1, F3 | padrão | Sonnet | Pronta | — | — |
| F5 | painel-anunciante | #5 | F1, F2, F3 | padrão | Sonnet | Pronta | — | — |
| F6 | readme-demo | #6 | F1–F5 | data-fixa | Sonnet | Pronta | — | — |

## Riscos e decisões
| ID | Issue | Exposição | Resposta |
|---|---|---|---|
| R1 · `node:sqlite` no Next | #7 | 6 | mitigar na F1 |
| R2 · sem credencial sandbox | #8 | 6 | mitigar: modo simulado padrão |
| R3 · SQLite na Vercel | #9 | 3 | aceitar/mitigar na F6 |
| D1 · stack | #10 | — | decidida |

## Concluídas
| Item | Data | Commit |
|---|---|---|
| M0 · base do repositório | 2026-12-03 | primeiro commit da `main` |

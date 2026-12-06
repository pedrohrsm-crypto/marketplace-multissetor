# Board — marketplace-multissetor

> Único escritor: o PM. Atualizado em 2026-12-06 (redesign visual em planejamento) · Sprint atual: 2026-S50
> WIP de execução: **1** (D5, ordem do Maestro de 05-Dez). Ordem pelas dependências.

| # | Frente | Issue | Depende de | Classe | Coluna | Sessão | PR |
|---|---|---|---|---|---|---|---|
| F1 | fundacao | #1 | — | estrutural | Concluída (03-Dez) | arquivada | #11 |
| F2 | catalogo-admin | #2 | F1 | padrão | Concluída (04-Dez) | arquivada | #13 |
| F3 | checkout-pagamentos | #3 | F1 (usa `calcularTaxa` da F2) | padrão | Concluída (04-Dez) | arquivada | #14 |
| F4 | calendario-aluguel | #4 | F1, F3 | padrão | Concluída (04-Dez) | arquivada | #17 |
| F5 | painel-anunciante | #5 | F1, F2, F3 | padrão | Concluída (04-Dez) | arquivada | #16 |
| F6 | readme-demo | #6 (+ #12) | F1–F5 (começo antecipado) | data-fixa | Concluída (04-Dez) | arquivada | #19 |

## Redesign visual (ordem do Maestro, 06-Dez-2026)
Guia visual do Estúdio recebido em 06-Dez (issue #23; `docs/GUIA-VISUAL.md`). **Redesign concluído em 06-Dez-2026** (V1–V5 integradas; demo em produção a partir de `6ee60fd`). Pendentes: issue #35 (só script e prints) e #34.
Regras de todas as frentes: mesmos fluxos, regras e dados; nenhum teste removido, pulado ou enfraquecido (e2e mudam só seletores e textos); contraste AA, foco visível, 360 px e 1280 px, claro e escuro; fontes locais via `next/font` (sem CDN); nenhuma imagem ou marca de terceiros.

**Inventário (main `6abd16d`):** 17 páginas, 4 componentes, um `app/globals.css` com 1064 linhas e todos os tokens de cor/tamanho.

| # | Frente | Telas e componentes | Depende de | Coluna |
|---|---|---|---|---|
| V1 | visual-base | tokens do guia em `globals.css`, fontes locais, `layout.tsx`, `Cabecalho` e navegação, faixa da demo, botões, campos, etiquetas (`EtiquetaStatus`); `/entrar`, `/demo-somente-leitura` | guia visual (#23) | Concluída (PR #25, 1 devolução: reflow a 257 px; `f1e7727`) |
| V2 | visual-vitrine | `/`, `/setor/[slug]`, `/anuncio/[id]`, `CartaoAnuncio` | V1 | Concluída (PR #27; `cb5b67c`) |
| V3 | visual-compra | `/checkout/[anuncioId]`, `/pagamento/simulado/[id]`, `/anuncio/[id]/reservar`, `CalendarioMensal` (inteiro), `/pedidos` | V1, V2 | Concluída (PR #29, 2 devoluções: regra duplicada no cliente e corpo do PR; `d57ab88`) |
| V4 | visual-paineis | `/anunciante`, `/anunciante/anuncios`, `/anunciante/anuncios/novo`, `/anunciante/calendario`, `/admin/aprovacoes`, `/admin/taxas`, `/dev/emails`, `/dev/emails/[id]` | V1–V3 | Concluída (PR #31, 1 devolução: corpo do PR e CSS global declarado; `a8ef68f`) |
| V5 | visual-vitrine-readme | prints e GIF novos (`scripts/capturas.ts`), README (mesmas seções da D7), demo na Vercel conferida | V2–V4 | Concluída (PR #33; `6ee60fd`) |
| V6 | numeros-readme | tabela de números do README e post (06-Dez, `8fe4156`): 292 testes/18 arquivos, 78 e2e, 18 rotas, CI 122 s | V5 | Concluída (PR #37, 1 devolução: procedência do post; `6a66478`) |
| V7 | taxa-vigente | rótulo "Taxa vigente" em `/` e `/setor/[slug]`, e2e da regra, prints de catálogo e início depois do ajuste (causa: ordem das capturas) | V6 | Concluída (PR #39, label `guarda`; `7570128`) |
| V8 | demo-taxa-13 | banco da demo aplica o ajuste da jornada (Comida 1300 bps) via `atualizarTaxaSetor`; seed dos testes intacto | V7 | Concluída (PR #41, 1 devolução: corpo do PR; `15df28b`) |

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

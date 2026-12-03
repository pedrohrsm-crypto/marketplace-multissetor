# Gestão — marketplace-multissetor

> Kanban e PMBOK 8 adaptados (framework, seção 09). **Escala:** S
> **Atualizado em:** 2026-12-03 · **Dono:** Pedro · **PM:** sessão `PM · marketplace-multissetor (MVP de portfólio)`
>
> Único documento de gestão mantido à mão. Riscos e decisões são **issues** (`risco`, `decisao`);
> o quadro é `docs/BOARD.md` + milestones de sprint; o relatório de cada sprint fica em `docs/sprints/`.

## 1. Tese do produto (Governança)
- **Problema e para quem:** peça de portfólio que mostra, de ponta a ponta, um marketplace com três setores de regra diferente (comida, serviços, aluguel por temporada), com pagamento, moderação e operação de anunciante. Público: recrutadores e clientes que leem o LinkedIn do Pedro.
- **Objetivo do próximo marco (MVP):** fluxo completo navegável com seed: anunciante cria anúncio → administrador aprova → cliente compra/reserva → paga (sandbox ou simulado) → webhook confirma → e-mails na caixa de saída → painel do anunciante mostra pedido, taxa e valor líquido.
- **Critério de sucesso:** D7 cumprida — essencial funcionando, testes, CI verde na `main`, README em pt-BR com prints, GIF, instruções, "Decisões técnicas" e "O que ficaria para a versão completa".
- **Limites:** tempo do Pedro: 0 h (valida só o final, D6) · orçamento: R$ 0 (sem conta paga; Vercel só no gratuito e se já conectada, D4) · cota de IA: no máximo 2 frentes simultâneas (D5).
- **Fora do escopo:** moedas virtuais, jogos e apostas; login real; dado pessoal; banco online; app móvel; multi-idioma.

## 2. Definição de Fluxo (Kanban)
| Coluna | Entra quando | Limite de WIP |
|---|---|---|
| Opções | Frente fatiada, ainda sem brief | — |
| Pronta para começar | Issue `frente` com brief, fronteira e aceite verificável | 5 |
| *— ponto de compromisso —* | | |
| Execução | Sessão de frente criada | **2** (D5) |
| Integração | PR aberto, aguardando checks e `pm-revisor` | 2 |
| Concluída | Merge commit na `main` com CI verde | — |

A coluna "Validação com cliente" é dispensada: projeto de portfólio sem usuário real; a validação é a do Pedro no trabalho final (D6).

**Definição de Pronto para começar:** brief com fronteira · critério de aceite verificável · classe de serviço · dependências integradas.
**Definição de Concluído:** DoD do template de PR + veredito `aprovar` do `pm-revisor` + CI verde + merge commit.
**Bloqueio:** label `bloqueado`; continua contando no WIP. Bloqueio real vai ao Maestro (D6).

## 3. Classes de serviço
| Classe | Label | Política |
|---|---|---|
| Urgente | `urgente` | Fura o WIP; no máximo 1 |
| Data fixa | `data-fixa` | O marco do MVP (17-Dez-2026) |
| Padrão | — | Ordem pela dependência (ver `docs/BOARD.md`) |
| Estrutural | `estrutural` | Fundação e CI |

## 4. Cadências
| Cadência | Quando | Pauta |
|---|---|---|
| Revisão do quadro | Início de cada turno do PM | Frentes em execução, PRs abertos, `rate_limit_info` |
| Revisão de PR | A cada PR pronto | `pm-revisor` → devolver ou integrar |
| Sprint | Semana ISO (S49, S50, S51) | `gerencia sprint abrir/fechar`, sem apresentação (D6) |
| Fechamento do MVP | D7 cumprida e CI verde na `main` | Aviso "MVP PRONTO" ao Maestro |

## 5. Marcos e go/no-go
| Marco | Data-alvo | Critério de go/no-go |
|---|---|---|
| M0 · Base do repositório | 2026-12-03 | CLAUDE.md, gestão, CI e template de PR na `main` |
| M1 · Fundação | 2026-12-05 | App sobe com seed; portões verdes no CI |
| M2 · Fluxo de compra | 2026-12-11 | Aprovação → compra → webhook → e-mail, testado |
| M3 · MVP | 2026-12-17 | D7 cumprida; CI verde na `main` |

## 6. Orçamento mensal
| Item | Previsto | Limite | Alerta |
|---|---|---|---|
| IA (plano fixo) | 2 frentes em paralelo no máximo | D5 | `rate_limit_info` = `allowed_warning` → segurar frentes novas |
| Hospedagem | R$ 0 | Vercel gratuito, só se já conectada | — |
| Pagamento | R$ 0 | sandbox ou simulado | — |

## 7. Partes interessadas
| Quem | Interesse | Como é ouvido | Frequência |
|---|---|---|---|
| Pedro (dono) | Peça de portfólio no LinkedIn | Só o trabalho final (D6) | No marco do MVP |
| Maestro dos MVPs | Padrão e cota entre os 7 MVPs | Aviso de bloqueio ou "MVP PRONTO" | Por evento |

## 8. Recursos e capacidade
- **Capacidade:** dono 0 h · sessões de frente: 2 em paralelo · PM: 1 sessão.

## 9. Linha de base das métricas de fluxo
| Data | WIP | Vazão/semana | Idade máxima | Ciclo mediano / p85 |
|---|---|---|---|---|
| 2026-12-03 | 0 | — | — | — (projeto novo) |

# Marketplace Multissetor — instruções para sessões de IA

Framework: v2.0 (https://github.com/pedrohrsm-crypto/framework-aprendido)

Projeto de **portfólio** (MVP público, versão genérica): marketplace de três setores — **comida**,
**serviços** e **aluguel por temporada** — com checkout em modo sandbox ou simulado, taxa da plataforma
por setor, aprovação de anúncios pelo administrador, painel do anunciante, calendário de aluguel e
e-mails transacionais em modo de desenvolvimento.

## Idioma
- Português do Brasil em código (nomes de domínio), commits, documentos e interface. Nunca variantes europeias ("registrado", não "registado"; "arquivo", não "ficheiro").
- Tratar o dono do produto por: Pedro.

## Escopo fechado (não reabrir sem issue `decisao`)
- **Dentro:** os seis itens acima, de ponta a ponta, com seed de demonstração.
- **Fora:** moedas virtuais, jogos e qualquer mecânica de aposta (risco legal); login real; dado pessoal real; banco online.
- **Marca:** versão genérica. Nunca usar nome, marca, logo ou texto de cliente real, nem citar plataformas de freelance. Nenhuma página imita marca real (inclusive a do provedor de pagamento: o modo simulado é uma tela neutra, rotulada "Pagamento simulado").

## Stack e versões
- Framework: Next.js (App Router) com TypeScript `strict` — **leia a doc instalada** (`node_modules/next/dist/docs` ou o README do pacote) antes de usar API nova. A memória e o brief não são fonte.
- Node: 24 — a mesma versão na bancada (`.nvmrc`), no CI e no deploy.
- Banco: **SQLite local** pelo módulo nativo `node:sqlite` (sem dependência nativa para compilar). Migrations em SQL versionado (`db/migrations/NNN_nome.sql`), aplicadas por script; seed de demonstração por script. Nada de banco online (decisão D4 do Pedro, 03-Dez-2026).
- Pagamentos: adaptador com dois modos — **Mercado Pago sandbox** (com `MP_ACCESS_TOKEN` de teste) e **simulado** (padrão, sem chave). Webhook validado por assinatura e idempotente nos dois modos.
- E-mail: adaptador com caixa de saída em modo de desenvolvimento (gravada no banco e visível em `/dev/emails`). Nenhum envio real.
- Auth: **login de demonstração** (escolha de perfil: cliente, anunciante, administrador), sessão em cookie assinado. Sem senha, sem dado pessoal.
- Testes: Vitest (unidade e integração com banco em memória) e Playwright (e2e).
- Hospedagem: só demonstração das telas na Vercel, plano gratuito, se a conta já estiver conectada (D4). Sem isso, o README traz prints e GIF.
- Dinheiro sempre em **centavos inteiros**; taxa em **pontos-base** (1% = 100 bps). Arredondamento num lugar só.

## Papéis de trabalho (seção 18 do framework)
- **PM** (sessão `PM · marketplace-multissetor`): delega frentes com brief, revisa pelo `pm-revisor` e **integra** (merge na `main` por **merge commit**, nunca squash, rebase nem `--force`; decisão D3 do Pedro). Só o PM toca a `main`.
- **Agentes de frente:** cada um só na própria branch `front/<nome>`; entrega PR com os portões rodados; acompanha o próprio PR até o verde (decisão vigente 14, M1) e roda `/code-review` no próprio diff antes de tirar do rascunho (M2). Nunca faz merge nem deploy.
- **Subagentes:** tarefa fechada, só leitura salvo ordem escrita.
- O Pedro valida só o trabalho final (D6). Bloqueio real (acesso, conta paga, decisão legal) vai ao Maestro, não ao Pedro.

## Portões (rodar separados, nunca com `| tail`)
1. `npm run lint` → exit 0 **e** saída vazia
2. `npm run typecheck` → 0
3. `npm test` → verde; teste novo precisa ter sido visto falhar
4. `npm run e2e` → suíte inteira
5. `npm run build` → 0; tabela de rotas comparada com a do último PR integrado
6. Visual (quando houver tela): claro e escuro × zoom 140% × largura 360 px

## Regras inegociáveis
- Nunca descartar `error`. Toda escrita confere as linhas afetadas (`changes`).
- Migration versionada **antes** do código que a usa; o seed roda do zero sem erro.
- Uma regra de negócio mora em um lugar só (taxa, transição de status do pedido, disponibilidade de datas).
- Webhook: assinatura conferida, anti-replay por janela de tempo, idempotência por id do evento (tabela com chave única) e **500 em falha de banco** (framework 04 §3.1; 05 §5).
- Toda cor vem de token CSS com par nos temas claro e escuro; tamanhos em `rem`.
- Segredo só em variável de ambiente; `.env.example` lista todas com valor fictício. Todo adaptador externo tem modo simulado que roda sem chave.
- Nenhum identificador de modelo, dado pessoal ou segredo em arquivo, commit, PR ou README.
- Na **segunda** ocorrência de um bug, criar primitivo, guarda ou lint (PFA-01, 2.3).
- Todo número citado vem de um comando rodado, com data e SHA.
- `npm ci`, nunca `npm install` (exceto para adicionar dependência, com o lockfile no mesmo commit).
- Commit no formato `tipo(frente): texto (#issue)`; `git add` só por caminho (decisão vigente 14, M5).
- Nada entra na `main` sem PR, sem os checks verdes e sem o veredito `aprovar` do `pm-revisor`.

## Método (seção 18 §8 do framework)
- Toda saída termina com "Não medido" e "Para o framework", cada lição com a prova.
- Os subagentes `pm-revisor` e `pm-planejador` estão em `.claude/agents/` e pré-carregam a skill `metodo-cartao`.

## Gestão (detalhe em `docs/GESTAO.md`)
- Board: `docs/BOARD.md` (o GitHub Projects exige GraphQL, indisponível nas sessões); sprints como milestones (`Sprint 2026-S49`, …) e relatório em `docs/sprints/`.
- WIP: no máximo **2 frentes** em execução ao mesmo tempo (D5).
- Riscos e decisões são issues (`risco`, `decisao`).

## Fim de trabalho
Toda sessão termina com o bloco `=== FIM DE TRABALHO ===` e a linha `Sessão:` (do `get_session`).

## Desvios deste framework (motivo obrigatório)
- **Board no repositório** (`docs/BOARD.md` + milestones), não no GitHub Projects nem no Notion: o Projects exige GraphQL, recusado nas sessões; o Notion não é usado nos MVPs de portfólio (brief do Maestro, 03-Dez-2026).
- **Sem reunião de segunda com o Pedro:** o Pedro valida só o trabalho final (D6); o fechamento de sprint é registrado em `docs/sprints/` sem apresentação.
- **Planejamento com as áreas resumido** (`docs/PLANEJAMENTO.md`): MVP de portfólio de até 2 semanas, sem usuário real.
- **Registros do PM direto na `main`:** `docs/BOARD.md` e `docs/sprints/` são registros de gestão com o PM como único escritor (D-PM8); entram por commit `docs(gestao)` do PM, sem PR. Código, configuração e o resto da documentação seguem a regra do PR.

# Planejamento com as áreas — marketplace-multissetor

> PFA-01, passo 1.0 (framework, capítulo 14), **resumido** para MVP de portfólio (desvio registrado no `CLAUDE.md`).
> **Framework:** v2.0 · **Data:** 2026-12-03 · **Escala:** S · **Aprovado pelo dono:** [x] pelo brief do Maestro de 03-Dez-2026 (D6: o brief é o aceite)

## 0. O projeto em uma página
- **Problema e para quem:** marketplace genérico de três setores para o portfólio do Pedro (ver `docs/GESTAO.md` §1).
- **Tipo de produto** (cap. 11 §5): SaaS web.
- **Porte** (cap. 16): curto — 2 semanas; cronograma em `docs/CRONOGRAMA.md`.
- **Primeiro marco e data:** MVP em 2026-12-17.
- **Fora do escopo:** moedas virtuais, jogos e apostas; login real; dado pessoal; banco online.

## 1. UX/UI
- **Exige:** catálogo por setor, página de anúncio, carrinho/checkout, calendário de reserva, painel do anunciante e painel do administrador; temas claro e escuro por token; legível a 360 px e 140% de zoom (framework 04 §5, §6, §7).
- **Arrisca:** telas genéricas demais para portfólio → mitigação: seed com conteúdo verossímil e prints no README.
- **Mede:** e2e passando pelas telas principais; captura a 360 px.
- **Portão:** item visual do template de PR.

## 2. Segurança
- **Exige:** webhook com assinatura HMAC, anti-replay e idempotência (04 §3.1; 05 §5); rotas de administrador protegidas no servidor, não só na interface; cookie de sessão assinado e `httpOnly`; nenhum segredo no repositório.
- **Arrisca:** rota de admin acessível por anunciante → teste e2e/integração de autorização em F2.
- **Portão:** `pm-revisor` roda `security-review` em diff de pagamento ou auth.

## 3. DevOps
- **Exige:** CI no GitHub Actions com lint, typecheck, test, build e e2e; Node 24 fixo; `npm ci`.
- **Decidir:** deploy na Vercel só se a conta já estiver conectada (D4). SQLite em função serverless é só leitura → a demo pública roda com o seed copiado para `/tmp` a cada instância, sem promessa de persistência (registrar no README).

## 4. Desempenho
- **Exige:** páginas de catálogo renderizadas no servidor; consultas com índice por setor/status.
- **Não se aplica a fundo:** sem carga real; medir só o tempo do build e da suíte no CI.

## 5. Marketing
- **Exige:** README como estudo de caso (decisão vigente 11; `project-manager/templates/estudo-de-caso.md`): problema, decisões, arquitetura, prints, GIF; post do LinkedIn em `docs/divulgacao/linkedin-mvp.md` (decisão vigente 7).

## 6. Suporte
- **Não se aplica:** portfólio sem canal público de atendimento (decisão vigente 12: "projetos de portfólio sem cliente real ficam sem ela").

## 7. Back-end e dados
- **Exige:** migrations SQL versionadas; dinheiro em centavos; taxa em bps com snapshot no pedido; transições de status do pedido num lugar só; bloqueio de datas sem sobreposição (consulta de intervalo + checagem transacional).
- **Arrisca:** concorrência em reserva de datas → transação `BEGIN IMMEDIATE` no SQLite e teste de sobreposição.

## 8. Pagamentos
- **Exige:** adaptador com modos `mercadopago` (sandbox, Pix e cartão) e `simulado` (padrão); webhook validado (`x-signature`: `ts` e `v1` HMAC-SHA256 do manifesto `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`), idempotente por id do evento, consulta do status do pagamento na fonte antes de confirmar (no modo sandbox), 500 em falha de banco (05 §5).
- **Arrisca:** sem credencial de sandbox no CI → o CI roda só o modo simulado; o modo sandbox é coberto por teste com `fetch` falso.

## 9. Privacidade e LGPD
- **Exige:** nenhum dado pessoal real; perfis de demonstração fictícios; e-mails só na caixa de saída de desenvolvimento, com domínio reservado (`.test` ou `example.com`).

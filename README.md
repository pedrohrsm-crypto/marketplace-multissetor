# Marketplace Multissetor

[![CI](https://github.com/pedrohrsm-crypto/marketplace-multissetor/actions/workflows/ci.yml/badge.svg)](https://github.com/pedrohrsm-crypto/marketplace-multissetor/actions/workflows/ci.yml)

Estudo de caso de portfólio: um marketplace com **três setores** — **comida**, **serviços** e
**aluguel por temporada** — feito de ponta a ponta: aprovação de anúncios pelo administrador,
checkout com pagamento simulado (ou sandbox), taxa da plataforma por setor, calendário de reservas
sem sobreposição, painel do anunciante e e-mails transacionais em caixa de saída de desenvolvimento.

> Projeto de demonstração. Os perfis, anúncios e pagamentos são fictícios, nenhum e-mail real é
> enviado e nenhuma marca real aparece nas telas. Há uma [demonstração online](#demonstração-online)
> somente leitura; o fluxo completo roda localmente em um minuto.

![Jornada completa em cerca de 23 segundos: anunciante cria o anúncio, administrador aprova, cliente compra, serviço, reserva de aluguel e caixa de e-mails](docs/img/jornada.gif)

*Jornada gravada por script (`npm run capturas`): anúncio → aprovação e taxa → compra com Pix →
serviço com cartão → reserva de aluguel → painel do anunciante → e-mails.*

## O que o projeto resolve

Um marketplace precisa de mais do que uma vitrine: alguém publica, alguém modera, alguém paga, e a
plataforma fica com uma parte. O desafio deste MVP foi manter **uma regra de negócio em um lugar
só** (taxa, estados do pedido, disponibilidade de datas) e **dinheiro sem erro de arredondamento**,
sem depender de conta paga nem de dados reais para rodar.

| Papel | O que faz |
|---|---|
| **Cliente** | Navega por setor, busca, compra comida, contrata serviço, reserva datas de aluguel, acompanha pedidos. |
| **Anunciante** | Cria anúncios (entram pendentes), vê status e motivo de rejeição, bloqueia datas do próprio imóvel. |
| **Administrador** | Aprova ou rejeita anúncios (rejeição exige motivo) e ajusta a taxa de cada setor. |

## Telas

Cada imagem existe nos temas **claro** e **escuro** (o README escolhe pela preferência do seu navegador) e em duas larguras: **1280 px** (desktop) e **360 px** (celular). Todas saem do mesmo script (`npm run capturas`), numa só jornada, e o script falha se uma tela mostrar uma taxa diferente da vigente naquele ponto: por isso a fila de aprovação foi capturada antes do ajuste da taxa de Comida e todas as telas seguintes, incluindo a página inicial e o catálogo, depois dele (13%).

### Desktop (1280 px)

<table>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/catalogo-comida-1280-escuro.png"><img alt="Catálogo do setor Comida com busca por título" src="docs/img/catalogo-comida-1280-claro.png"></picture><br><sub>Catálogo por setor, só anúncios aprovados (taxa vigente de Comida: 13%, depois do ajuste)</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/anuncio-1280-escuro.png"><img alt="Página de um anúncio de comida com preço e botão Comprar" src="docs/img/anuncio-1280-claro.png"></picture><br><sub>Anúncio: pílula de setor com ícone e rótulo, preço em monoespaçada</sub></td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/checkout-1280-escuro.png"><img alt="Checkout com quantidade, total e forma de pagamento" src="docs/img/checkout-1280-claro.png"></picture><br><sub>Checkout: total e forma de pagamento</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/pagamento-simulado-1280-escuro.png"><img alt="Tela neutra de pagamento simulado com Pix fictício" src="docs/img/pagamento-simulado-1280-claro.png"></picture><br><sub>Pagamento simulado (tela neutra, sem marca real)</sub></td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/reserva-calendario-1280-escuro.png"><img alt="Calendário de reserva com entrada, saída e total" src="docs/img/reserva-calendario-1280-claro.png"></picture><br><sub>Calendário de aluguel: entrada, saída e total</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/pedidos-1280-escuro.png"><img alt="Lista de pedidos do cliente com status" src="docs/img/pedidos-1280-claro.png"></picture><br><sub>Pedidos do cliente, com status</sub></td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/aprovacoes-1280-escuro.png"><img alt="Fila de aprovação de anúncios do administrador" src="docs/img/aprovacoes-1280-claro.png"></picture><br><sub>Administrador: fila de aprovação (capturada antes do ajuste da taxa de Comida)</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/taxas-1280-escuro.png"><img alt="Taxa por setor em pontos-base, Comida a 13%" src="docs/img/taxas-1280-claro.png"></picture><br><sub>Taxas por setor, em pontos-base (depois do ajuste: Comida a 13%)</sub></td>
</tr>
<tr>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/painel-anunciante-1280-escuro.png"><img alt="Painel do anunciante com vendas, taxa, líquido e pedidos recebidos" src="docs/img/painel-anunciante-1280-claro.png"></picture><br><sub>Painel do anunciante: R$ 83,80 de venda, R$ 10,89 de taxa (13%), R$ 72,91 líquidos</sub></td>
<td width="50%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/emails-1280-escuro.png"><img alt="Caixa de saída de e-mails de desenvolvimento" src="docs/img/emails-1280-claro.png"></picture><br><sub>Caixa de saída de desenvolvimento (<code>/dev/emails</code>)</sub></td>
</tr>
</table>

### Celular (360 px)

<table>
<tr>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/catalogo-comida-360-escuro.png"><img alt="Catálogo a 360 px" src="docs/img/catalogo-comida-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/anuncio-360-escuro.png"><img alt="Anúncio a 360 px" src="docs/img/anuncio-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/checkout-360-escuro.png"><img alt="Checkout a 360 px" src="docs/img/checkout-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/pagamento-simulado-360-escuro.png"><img alt="Pagamento simulado a 360 px" src="docs/img/pagamento-simulado-360-claro.png"></picture></td>
</tr>
<tr>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/reserva-calendario-360-escuro.png"><img alt="Calendário de reserva a 360 px" src="docs/img/reserva-calendario-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/pedidos-360-escuro.png"><img alt="Pedidos a 360 px" src="docs/img/pedidos-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/aprovacoes-360-escuro.png"><img alt="Fila de aprovação a 360 px" src="docs/img/aprovacoes-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/taxas-360-escuro.png"><img alt="Taxas a 360 px" src="docs/img/taxas-360-claro.png"></picture></td>
</tr>
<tr>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/painel-anunciante-360-escuro.png"><img alt="Painel do anunciante a 360 px" src="docs/img/painel-anunciante-360-claro.png"></picture></td>
<td width="25%"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/img/emails-360-escuro.png"><img alt="Caixa de e-mails a 360 px" src="docs/img/emails-360-claro.png"></picture></td>
</tr>
</table>

O visual segue o [guia visual](docs/GUIA-VISUAL.md). Os valores das legendas (R$ 83,80, R$ 10,89, R$ 72,91, 13%) foram medidos por `npm run capturas` em 06-Dez-2026, sobre a `main` em `a8ef68f`, e o próprio script confere cada um deles a cada rodada.

## Como rodar

Requer **Node 24** (`.nvmrc`). Nenhuma chave é necessária: sem variáveis, tudo roda em modo simulado.

```bash
npm ci
cp .env.example .env.local   # valores fictícios; opcional para rodar em desenvolvimento
npm run db:reset             # cria data/marketplace.db com o schema e o seed de demonstração
npm run dev                  # http://localhost:3000
```

Perfis de demonstração (em `/entrar`, sem senha — escolha um e entre):

| Perfil | Papel | O que testar |
|---|---|---|
| Elisa Cliente, Fábio Cliente | cliente | comprar, contratar, reservar, `/pedidos` |
| Bruno da Cozinha, Carla Serviços, Diego Temporada | anunciante | criar anúncio, `/anunciante` (painel), calendário do imóvel |
| Ana Admin | administrador | `/admin/aprovacoes`, `/admin/taxas` |

Outros endereços úteis: `/dev/emails` (e-mails gravados no banco) e `/pagamento/simulado/<id>`
(tela com "Aprovar" e "Recusar", aberta pelo checkout).

**Modo sandbox do Mercado Pago (opcional):** `PAGAMENTOS_MODO=mercadopago`, um `MP_ACCESS_TOKEN`
**de teste** e `MP_WEBHOOK_SECRET`; o aviso de pagamento só chega com `APP_URL` pública em https.
O CI e este README usam apenas o modo simulado; o sandbox é coberto por teste com `fetch` falso.

### Gerar de novo os prints e o GIF

```bash
npm run build && npm run capturas   # precisa de Chromium do Playwright e de ffmpeg no PATH
```

O script recria um banco próprio, percorre a jornada completa e grava em `docs/img/`: 4 passadas
de prints (1280 e 360 px × claro e escuro) e o GIF (limite de 30 s e 5 MB, verificado pelo script).
Em cada tela ele confere que nenhum percentual fora das taxas vigentes aparece, e que a tela de taxas
e o painel do anunciante concordam (13% de R$ 83,80 = R$ 10,89 de taxa e R$ 72,91 líquidos).

## Como testar

```bash
npm run lint        # exit 0 e saída vazia
npm run typecheck
npm test            # Vitest, banco SQLite em memória
npm run build
npm run e2e         # Playwright; sobe o app na porta 3100 (ou em PORT) com data/e2e.db
```

Números medidos em 06-Dez-2026, na `main` no commit `8fe4156` (lint, tipos, testes, build e e2e rodados localmente; CI da execução `47687264437`, nesse mesmo commit):

| O quê | Resultado | Como foi medido |
|---|---|---|
| Testes unitários e de integração | **292 testes em 18 arquivos**, verdes | `npm test` |
| Testes ponta a ponta | **78 testes** (a jornada completa é um deles), verdes | `npm run e2e` |
| Rotas | **18 rotas** + `/_not-found`, todas dinâmicas | tabela de `npm run build` |
| CI completo no GitHub Actions | **122 s** no total (110 s no job dos portões, com `npm ci`, lint, tipos, testes, build e e2e) | execução `47687264437` |

A jornada completa (`e2e/jornada-completa.spec.ts`) cobre: anunciante cria anúncio → administrador
aprova e muda a taxa → cliente compra com Pix → contrata serviço com cartão → reserva aluguel →
webhook confirma → painel do anunciante mostra a venda com taxa e líquido → e-mails na caixa de saída, conferindo no banco o valor, a taxa e o líquido de
cada pedido.

## Arquitetura

```mermaid
flowchart LR
  U[Navegador<br/>cliente · anunciante · admin] --> N[Next.js App Router<br/>telas e Server Functions]
  N --> D[lib/dominio<br/>taxa · pedidos · calendário · anúncios]
  D --> B[(SQLite local<br/>node:sqlite)]
  N --> P{Adaptador de pagamento}
  P -->|padrão| S[Simulado<br/>tela neutra]
  P -->|PAGAMENTOS_MODO=mercadopago| M[Mercado Pago sandbox]
  S --> W[POST /api/webhooks/pagamentos]
  M --> W
  W --> D
  D --> E[Adaptador de e-mail<br/>caixa de saída no banco]
  E --> V[/dev/emails/]
```

- **`app/`** — rotas e Server Functions; toda página e toda função de escrita chama `exigirPapel(...)` no servidor.
- **`lib/dominio/`** — as regras de negócio, cada uma em um arquivo: `taxa.ts`, `pedidos.ts`, `calendario.ts`, `anuncios.ts`.
- **`lib/pagamentos/`** — provedor simulado, provedor do sandbox, assinatura e tratamento do webhook.
- **`db/migrations/`** — SQL versionado e aplicado por script; o seed roda do zero.

Detalhe de funções, tabelas e restrições em [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Competências

**Principais:** Next.js · TypeScript · Webhooks · Integração de pagamentos · Modelagem de dados

**Também usadas:** Segurança de APIs (HMAC) · SQLite · Testes automatizados · Playwright · GitHub Actions

## Decisões técnicas

**Next.js (App Router) + TypeScript `strict`.** Telas renderizadas no servidor e mutações por
Server Functions, sem camada de API própria para o que é só formulário. Toda escrita autoriza o
papel no servidor, não só na interface; há teste que chama as funções de admin como cliente,
anunciante e sem sessão.

**SQLite local pelo módulo nativo `node:sqlite`.** Sem dependência nativa para compilar, sem banco
online e sem conta: `npm ci && npm run db:reset` basta. Tabelas `STRICT`, restrições no próprio
banco (taxa entre 0 e 10000, `taxa + líquido = subtotal`, e-mail só em domínio `.test`) e uma
transação `BEGIN IMMEDIATE` para as escritas que não podem correr juntas. Toda escrita confere as
linhas afetadas (`changes`) e falha alto se o número não bate.

**Adaptadores com modo simulado.** Pagamento e e-mail ficam atrás de uma interface. O modo padrão
roda sem chave e sem rede; o modo sandbox troca só o provedor. Assim o projeto roda no CI e na máquina
de quem visita, e a tela de pagamento simulado é neutra e rotulada, sem imitar nenhuma marca.

**Webhook com HMAC, anti-replay e idempotência.** O aviso de pagamento traz `x-signature`
(HMAC-SHA256 do manifesto `id`, `request-id` e `ts`), conferido em tempo constante e dentro de uma
janela de 5 minutos. O id do evento entra numa tabela com chave única (`eventos_webhook`), então o
mesmo aviso chegando duas vezes não paga duas vezes; o status é consultado na fonte antes de
confirmar, valor divergente não paga, e **falha de banco responde 500** para o provedor reenviar.
Há teste de corrida com avisos iguais simultâneos.

**Taxa em pontos-base com snapshot.** O dinheiro é sempre inteiro em centavos e a taxa em bps
(1% = 100). O arredondamento mora em uma função (`calcularTaxa`, meio para cima no centavo, com
`BigInt`), e cada pedido guarda a taxa do momento da compra: mudar a taxa do setor não altera
pedidos antigos. Exemplo conferido no e2e: 13% de R$ 83,80 = R$ 10,89 de taxa e R$ 72,91 líquidos.

**Calendário sem sobreposição.** Intervalos `[entrada, saída)`: a noite da saída não é ocupada,
então uma saída pode ser a entrada de outra reserva. A disponibilidade tem uma leitura só, e o
pedido e a reserva nascem na mesma transação. Datas voltam a ficar livres pelo prazo do pedido,
sem faxina em rota de leitura.

**Login de demonstração.** Escolha de perfil, sessão em cookie assinado (`httpOnly`, `SameSite=Lax`,
HMAC-SHA256), sem senha e sem dado pessoal. Em produção o `SESSION_SECRET` é obrigatório e o valor de
exemplo do `.env.example` é recusado.

**Sistema visual.** Toda cor vem de um token CSS com par nos temas claro e escuro (contraste AA, conferido
no [guia visual](docs/GUIA-VISUAL.md)), e os tamanhos são em `rem`. As fontes são locais (licença OFL,
via `next/font`), sem CDN em tempo de execução. Dinheiro, taxa e datas usam fonte monoespaçada de
algarismos tabulares, para alinhar os centavos. A pílula de setor nunca vai só com a cor: sempre com
ícone e rótulo. Um teste e2e guarda o reflow a 257 px (360 px com zoom de 140%), sem rolagem horizontal.

**Sem banco online.** Decisão deliberada para um projeto de portfólio: nada a configurar, nada a
pagar, nenhum dado de terceiros em risco. O custo é que a demonstração pública é somente leitura e
recomeça do seed a cada instância.

## Demonstração online

**https://marketplace-multissetor.vercel.app** — modo **somente leitura** (`DEMO_SOMENTE_LEITURA=1`),
com uma faixa "Demonstração somente leitura · dados fictícios" em todas as páginas. Como ela é somente
leitura, a demo já nasce com Comida a 13%, como fica depois do ajuste da jornada, e com Serviços a 15% e
Aluguel a 10%.

| Dá para fazer | Fica para a versão local |
|---|---|
| Navegar pelos três setores, buscar e abrir anúncios | Criar anúncio, aprovar ou rejeitar |
| Entrar com qualquer perfil de demonstração (cliente, anunciante, administrador) | Mudar a taxa de um setor |
| Ver o painel do anunciante, a fila de aprovação, as taxas e o calendário | Comprar, contratar, pagar e reservar |
| Ver a caixa de saída do seed em `/dev/emails` | Bloquear e desbloquear datas; receber o webhook (responde 403) |

Toda ação que gravaria leva a uma página que explica a recusa e aponta para [Como rodar](#como-rodar).

## Hospedagem

A demonstração online roda na Vercel (plano gratuito), onde o disco da função é só leitura. No modo
`DEMO_SOMENTE_LEITURA=1`:

- **Banco em memória por instância:** na primeira requisição, o app aplica as migrations de
  `db/migrations/` e o seed num SQLite `:memory:` e liga `PRAGMA query_only` (segunda barreira).
  `DATABASE_PATH` é ignorado e nada é gravado em `./data`; cada instância nova recomeça do seed.
- **Escrita recusada num lugar só:** `lib/demo.ts` decide o modo; `recusarEscritaNaDemo()` abre toda Server
  Function que grava e o webhook responde 403. Um teste varre `app/`, `components/` e `lib/` e falha se uma
  Server Function nova (exportada ou inline) não começar pela guarda.
- **Pagamento só simulado:** `PAGAMENTOS_MODO` e `MP_ACCESS_TOKEN` são ignorados.
- **Sessão:** o login de demonstração continua (só troca o cookie). `SESSION_SECRET` próprio é
  obrigatório; o valor de exemplo do `.env.example` é recusado.

Variáveis no projeto da Vercel: `DEMO_SOMENTE_LEITURA=1` e um `SESSION_SECRET` aleatório
(≥ 32 caracteres). O Node é o 24 (`engines` do `package.json`, o mesmo do `.nvmrc` e do CI).

Para conferir localmente: `npm run build && DEMO_SOMENTE_LEITURA=1 SESSION_SECRET=<32+ caracteres> npm start`.

## O que ficaria para a versão completa

- **Autenticação real** (cadastro, senha ou provedor de identidade, recuperação) no lugar do login de demonstração.
- **Repasse ao anunciante** (split de pagamento) em vez de só calcular a taxa e o líquido.
- **Estorno e cancelamento com devolução**, e conciliação de pagamentos tardios.
- **Postgres** (ou outro banco gerenciado) com demonstração pública persistente.
- **Upload de imagens** dos anúncios (hoje os cartões não têm foto).
- **Busca mais rica** (filtros por preço e região, ordenação) além da busca por título.
- **Avaliações** de clientes e anunciantes.
- **Notificações reais** (e-mail transacional de verdade, push).
- **LGPD completa** (termos, consentimento, exportação e exclusão de dados).
- **Observabilidade**: logs estruturados, métricas e alertas.

## Licença e uso de marca

Código de demonstração. Nenhuma marca, logotipo ou texto de empresa real aparece no projeto; o
"Pagamento simulado" é uma tela neutra, e todos os nomes e e-mails (domínio `.test`) são fictícios.

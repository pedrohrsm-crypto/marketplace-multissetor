# Arquitetura — fundação (F1, #1)

> Atualizado em 2026-12-03 pela frente `front/fundacao`. Fonte: o código desta árvore.

## Pastas

| Pasta | O que mora ali |
|---|---|
| `app/` | Rotas (App Router): `/`, `/entrar`, `/dev/emails`, `/dev/emails/[id]`; `acoes-sessao.ts` (Server Functions de entrar/sair); `forbidden.tsx` (403); `globals.css` (tokens). |
| `components/` | `Cabecalho` (setores, links por papel e perfil ativo), `CartaoAnuncio`, `ChipStatus` (mapa único de rótulos de status), `CascaPainel`/`NavPainel` (barra lateral e gaveta dos painéis), `ListaMeusAnuncios`, `CampoMotivo`. |
| `lib/db/` | Banco (`index.ts`), banco por requisição para o Next (`requisicao.ts`), executor de migrations (`migracoes.ts`), consultas de leitura (`consultas.ts`), seed (`seed.ts`). |
| `lib/sessao/` | Cookie assinado (`assinatura.ts`, puro) e helpers do servidor (`index.ts`). |
| `lib/email/` | Adaptador de e-mail em modo dev (`index.ts`) e templates (`templates.ts`). |
| `lib/dominio/` | Regras de negócio (uma em cada lugar): `taxa.ts` (F2), `anuncios.ts` (F2). |
| `lib/formato.ts` | Formatação pt-BR (moeda, %, data). Só apresentação. |
| `db/migrations/` | SQL versionado `NNN_nome.sql`. |
| `scripts/` | `migrar.ts`, `seed.ts`, `reset.ts` (rodam direto no Node 24, sem compilar). |
| `tests/`, `e2e/` | Vitest (banco em memória) e Playwright (servidor com `data/e2e.db`). |

Imports entre arquivos de `lib/` e `scripts/` usam caminho relativo com extensão `.ts`: o Node 24
roda TypeScript por remoção de tipos, então só sintaxe apagável (`erasableSyntaxOnly`) — nada de
`enum` nem `namespace`. Em `app/` e `components/` vale o atalho `@/`.

## Banco (SQLite local, `node:sqlite`)

- Arquivo em `DATABASE_PATH` (padrão `./data/marketplace.db`); testes usam `:memory:`.
- `npm run db:reset` apaga o arquivo, aplica todas as migrations e semeia. `db:migrar` aplica só as
  pendentes; `db:seed` semeia um banco migrado **vazio** (recusa banco com dados).
- O app **não migra sozinho**: `obterBanco()` lança com instrução se o arquivo não existe (sem
  criá-lo) ou se a versão em `migracoes` difere de `VERSAO_SCHEMA`.
- Nova mudança de schema = novo arquivo `db/migrations/002_<nome>.sql` (numeração contínua; o
  executor recusa buraco ou repetição) **e** `VERSAO_SCHEMA` em `lib/db/index.ts` sobe junto (um
  teste confere). Cada migration roda numa transação e fica em `migracoes`.

### Schema (001_schema_inicial)

Todas as tabelas são `STRICT`. Dinheiro em centavos inteiros, taxa em bps, instantes em ISO UTC,
datas de calendário `AAAA-MM-DD` com **fim exclusivo**.

| Tabela | Colunas principais | Restrições que já valem no banco |
|---|---|---|
| `usuarios` | `nome`, `email`, `papel` | e-mail único e só `@….test`; papel ∈ cliente/anunciante/admin |
| `setores` | `slug` (PK), `nome`, `taxa_bps`, `atualizado_em`, `atualizado_por` | slug ∈ comida/servicos/aluguel; 0 ≤ taxa ≤ 10000 |
| `anuncios` | `anunciante_id`, `setor`, `titulo`, `descricao`, `preco_centavos`, `unidade`, `imagem`, `status`, `motivo_rejeicao`, `moderado_em`, `moderado_por`, `criado_em`, `atualizado_em` | preço > 0; aluguel ⇔ `noite`; rejeitado ⇔ tem motivo; pendente ⇔ sem `moderado_em` e sem `moderado_por` |
| `pedidos` | `cliente_id`, `anuncio_id`, `quantidade`, `data_inicio`, `data_fim`, `subtotal_centavos`, `taxa_bps` (snapshot), `taxa_centavos`, `liquido_centavos`, `status`, `metodo`, `expira_em`, `pago_em` | datas reais `AAAA-MM-DD`, em par e fim > início; `taxa + líquido = subtotal`; pago ⇔ `pago_em` |
| `pagamentos` | `pedido_id`, `provedor`, `provedor_pagamento_id`, `status`, `valor_centavos` | único por (provedor, id no provedor) |
| `eventos_webhook` | `provedor`, `evento_id`, `tipo`, `payload`, `recebido_em`, `processado_em` | **único por (provedor, evento_id)** — base da idempotência |
| `bloqueios_calendario` | `anuncio_id`, `data_inicio`, `data_fim`, `motivo`, `pedido_id` | datas reais `AAAA-MM-DD`; fim > início; reserva ⇔ tem pedido |
| `emails` | `para`, `assunto`, `html`, `texto`, `template`, `criado_em` | destinatário só `@….test` |

Índices: `anuncios(setor, status)`, `anuncios(anunciante_id, status)`, `pedidos(cliente_id, criado_em)`,
`pedidos(anuncio_id, status)`, `pagamentos(pedido_id)`, `bloqueios_calendario(anuncio_id, data_inicio, data_fim)`,
`emails(criado_em)`.

### Schema (002_cobrancas_simuladas, F3)

| Tabela | Colunas principais | Restrições |
|---|---|---|
| `cobrancas_simuladas` | `id` (`sim_<uuid>`), `pedido_id`, `metodo`, `valor_centavos`, `status`, `decidido_em` | status ∈ pendente/aprovado/recusado; decidida ⇔ `decidido_em` |

É o "lado do provedor" no modo simulado: o webhook consulta o status aqui, como consultaria a API no
sandbox. Os registros do app seguem em `pagamentos` e `eventos_webhook`.

**Fica para as próximas frentes** (regra num lugar só): checagem de sobreposição de datas (F4, com
`emTransacao`, que abre `BEGIN IMMEDIATE`). A taxa e a moderação de anúncios moram em `lib/dominio/`
(F2); a máquina de status do pedido, em `lib/dominio/pedidos.ts` (F3).

## Funções públicas

### `lib/db/requisicao.ts` (telas, componentes, Server Functions)
- `bancoDaRequisicao(): Promise<Banco>` — `await connection()` e depois `obterBanco()`. O driver é
  síncrono: sem isso o Next executa a consulta no build (quebrou o CI do PR #11). Em `app/` e
  `components/` a regra `no-restricted-imports` do ESLint proíbe importar `obterBanco`/`abrirBanco`.

### `lib/db/index.ts`
- `obterBanco(): Banco` — conexão compartilhada do processo (scripts e `bancoDaRequisicao`).
- `VERSAO_SCHEMA`, `versaoDoSchema(db)` — versão esperada pelo código e a registrada no banco.
- `abrirBanco(caminho?)` — conexão nova (`:memory:` em teste), com `foreign_keys = ON`.
- `exigirMudancas(resultado, esperado, contexto)` — lança se `changes` ≠ esperado. **Toda escrita usa.**
- `inserir(db, sql, parametros, contexto): number` — `INSERT` + `exigirMudancas(…, 1)`; devolve o id.
- `emTransacao(db, fn)` — `BEGIN IMMEDIATE` / `COMMIT`, `ROLLBACK` em erro. Chamada aninhada abre
  `SAVEPOINT`: o erro da interna desfaz só a parte dela, mesmo se a externa capturar e seguir.

### `lib/db/migracoes.ts`
- `aplicarMigracoes(db, pasta?) : string[]` e `listarMigracoes(pasta?)`.

### `lib/db/consultas.ts`
- Tipos `Papel`, `SlugSetor`, `Usuario`, `Setor`, `AnuncioResumo`; constantes `PAPEIS`, `SETORES`.
- `obterUsuario`, `listarUsuarios`, `listarSetores`, `listarEmails`, `obterEmail`. Toda linha é
  validada antes de virar tipo; os validadores (`texto`, `textoOuNulo`, `inteiro`, `umDe`) são
  exportados para `lib/dominio/`. Anúncios aprovados: `buscarAnunciosAprovados` (F2), uma consulta só.

### `lib/sessao/index.ts` (só servidor)
- `obterSessao(): Promise<Sessao | null>` — `{ usuario, emitidaEm }`; cookie ausente, adulterado,
  vencido ou de usuário inexistente → `null`.
- `exigirPapel(...papeis): Promise<Sessao>` — sem sessão → `redirect('/entrar')`; papel fora da lista →
  `forbidden()` (403, `experimental.authInterrupts`). Chamar no caminho de renderização.
- `iniciarSessao(usuarioId)` / `encerrarSessao()` — só em Server Function ou Route Handler.

Cookie `sessao_demo`: `httpOnly`, `SameSite=Lax`, 7 dias; `Secure` quando `APP_URL` é https (sem
`APP_URL`, em produção). Sem revogação no servidor: "Sair" apaga o cookie do navegador.
Valor = `base64url(JSON {u, t}).base64url(HMAC-SHA256)`, conferido em tempo constante
(`lib/sessao/assinatura.ts`). Payload ilegível com assinatura válida lança (não é adulteração). `SESSION_SECRET` (≥ 32 caracteres) é obrigatório em produção; em
desenvolvimento, sem ele, o processo gera um segredo aleatório.

### `lib/email/index.ts`
- `enviarEmail({ para, template, dados }, db?)` — renderiza o template, grava em `emails`, confere a
  escrita e devolve `{ id, para, assunto, template }`. `template` e o tipo de `dados` vêm de
  `templatesEmail` (`lib/email/templates.ts`): nova mensagem = nova entrada nesse mapa. Dado variável
  passa por `escaparHtml`. Só existe o modo `EMAIL_MODO=dev`; qualquer outro valor lança.

## Catálogo, anúncios e taxa (F2, #2)

> Atualizado em 2026-12-03 pela frente `front/catalogo-admin`.

### Rotas
| Rota | Quem | O que faz |
|---|---|---|
| `/setor/[slug]` (`?q=`) | todos | Catálogo do setor, só aprovados; busca por título (contém). Slug fora de comida/servicos/aluguel → 404. |
| `/anuncio/[id]` | todos / dono / admin | Aprovado é público; pendente e rejeitado só para o dono e o admin (os demais recebem 404, igual a inexistente). Botão "Comprar"/"Contratar" leva a `/checkout/[id]` (F3); "Reservar" segue desabilitado ("em breve") até a F4. |
| `/anunciante/anuncios` | anunciante | Os próprios anúncios, com status e motivo da rejeição. |
| `/anunciante/anuncios/novo` | anunciante | Cria anúncio (entra `pendente`). Quem já publica tem o setor fixo (o do anúncio mais antigo). |
| `/admin/aprovacoes` | admin | Fila de pendentes; aprovar ou rejeitar (motivo obrigatório, 5–300 caracteres). |
| `/admin/taxas` | admin | Taxa por setor em bps, de 0 a 3000; grava `atualizado_por`/`atualizado_em`. |

Autorização: toda página e **toda Server Function** (`app/admin/acoes.ts`, `app/anunciante/anuncios/acoes.ts`)
chama `exigirPapel(...)` antes de ler o formulário; as escritas do domínio conferem o papel de novo no
banco (segunda barreira). Prova: `tests/autorizacao-admin.test.ts` chama as Server Functions como
cliente, anunciante e sem sessão.

### `lib/dominio/taxa.ts` — a regra da taxa mora só aqui
- `calcularTaxa(subtotalCentavos, taxaBps): { taxaCentavos, liquidoCentavos }` — arredondamento
  **meio para cima no centavo**, com BigInt (exato). `taxa + líquido = subtotal` sempre.
  Ex.: 1999 × 1250 bps = 249,875 → 250 / 1749. Aceita bps de 0 a 10000 (snapshot do pedido).
- `TAXA_BPS_MIN` (0), `TAXA_BPS_MAX` (3000), `validarTaxaBps(texto)`, `ehSlugSetor(valor)`.
- `atualizarTaxaSetor(db, { setor, taxaBps, adminId })` — confere o intervalo, o papel admin e `changes`.
- `listarTaxasSetores(db)` — taxa, quando e por quem.

### `lib/dominio/anuncios.ts` — F4 e F5 leem anúncios por aqui
- Tipos `Anuncio`, `StatusAnuncio`; `UNIDADE_POR_SETOR` (comida→item, servicos→hora, aluguel→noite).
- `transicionarAnuncio(atual, decisao)` — **única** transição: `pendente → aprovado | rejeitado`;
  rejeitar exige motivo; qualquer outra lança.
- `podeVerAnuncio(anuncio, usuario)` — regra de visibilidade.
- `obterAnuncio`, `buscarAnunciosAprovados(db, setor, termo?, limite = 60): { anuncios, truncado }`
  (única consulta do catálogo, usada pela home e por `/setor/[slug]`; busca sem diferenciar caixa nem
  acento pela função SQL `normalizar_busca`, registrada na conexão), `listarAnunciosDoAnunciante`,
  `listarPendentes`, `setorDoAnunciante`.
- `criarAnuncio(db, anuncianteId, dados)` e `moderarAnuncio(db, anuncioId, adminId, decisao)` —
  transação única com o e-mail (`anuncio_recebido`, `anuncio_aprovado`, `anuncio_rejeitado`); o
  UPDATE só casa com `status = 'pendente'` (duas moderações simultâneas não passam as duas).
- `validarNovoAnuncio` (CRLF do navegador conta como 1 caractere), `lerPrecoEmCentavos("28,90") → 2890`
  (sem ponto flutuante; ponto de milhar só em grupos de 3: "1.50,00" é recusado).

## Checkout e pagamentos (F3, #3)

Rotas: `/checkout/[anuncioId]` (cliente; comida e serviços; o botão "Comprar"/"Contratar" de `/anuncio/[id]` leva para cá), `/pagamento/simulado/[id]` (só no modo
simulado, só o dono do pedido), `/pedidos` (lista do cliente: pagar de novo, cancelar),
`POST /api/webhooks/pagamentos`. Server Functions em `app/checkout/acoes.ts` (todas com
`exigirPapel('cliente')` e conferência de dono).

### `lib/dominio/pedidos.ts` — a única máquina de status do pedido
- `criarPedido(db, { anuncioId, clienteId, metodo, quantidade?, dataInicio?, dataFim? })` — só anúncio
  aprovado e perfil cliente; snapshot de `taxa_bps`; `expira_em` = +60 min. Aluguel exige datas e a
  quantidade vira o número de noites (a **disponibilidade** é da F4: chame dentro do mesmo `emTransacao`).
- `transicionarPedido(db, id, para)` — **única escrita de `pedidos.status`**:
  `aguardando_pagamento → pago | cancelado | expirado`; os demais são finais; inválida lança `ErroPedido`.
- `marcarPedidoPago` (transição + e-mails `pedido_confirmado` e `nova_venda`, tudo numa transação),
  `cancelarPedido`, `expirarPedidosVencidos`, `aceitaPagamento` (regra única do prazo), `exigirPedidoPagavel`, `obterPedido`,
  `listarPedidosDoCliente`, `obterOfertaParaCheckout`.

### `lib/pagamentos/`
- `tipos.ts` — `ProvedorPagamento { criarCobranca(pedido, metodo), consultarPagamento(id) }`.
- `index.ts` — `modoPagamentos()`, `obterProvedor(db)`, `segredoWebhook()`, `urlDoApp()`.
- `simulado.ts` — cobrança em `cobrancas_simuladas`; a página decide e dispara o mesmo webhook.
- `mercadopago.ts` — sandbox: Pix por `POST /v1/payments` (`X-Idempotency-Key` por tentativa de cobrança),
  cartão por preferência do checkout hospedado, consulta por `GET /v1/payments/{id}`; `fetch` injetável.
- `assinatura.ts` — `x-signature: ts=…,v1=…`, HMAC-SHA256 hex do manifesto
  `id:<data.id>;request-id:<x-request-id>;ts:<ts>;`, comparação em tempo constante, janela de 5 min.
- `webhook.ts` — `tratarWebhook(request, deps)`: 401 assinatura inválida/expirada; 400 corpo inválido;
  evento repetido → 200 sem reprocessar (`eventos_webhook` UNIQUE); status sempre consultado na fonte;
  valor divergente não paga; **500 em falha de banco ou da consulta** (nada fica gravado, o reenvio processa).

## F4 · Calendário (aluguel por temporada, #4)

> Atualizado em 2026-12-04 pela frente `front/calendario-aluguel`. Sem migration: usa `bloqueios_calendario` da 001.

### Rotas
| Rota | Quem | O que faz |
|---|---|---|
| `/anuncio/[id]/reservar` (`?mes=AAAA-MM&entrada=&saida=&erro=`) | cliente | Calendário mensal; escolhe entrada e saída por links (sem JavaScript no navegador), vê noites, total e a taxa (só informação) e confirma. Anúncio que não é aluguel aprovado → 404. |
| `/anunciante/calendario` (`?anuncio=&mes=`) | anunciante | Calendário do próprio imóvel, formulário de bloquear/desbloquear datas e lista de ocupações. Outro papel → 403. |
| `/checkout/[anuncioId]` | cliente | Para aluguel, redireciona para `/anuncio/[id]/reservar`. |

A confirmação usa a Server Function `finalizarCompra` da F3: o formulário do calendário envia `entrada`/`saida`
no lugar de `quantidade` (gancho explicado no PR); erro volta para a tela de reserva.

### `lib/dominio/calendario.ts` — a única regra de disponibilidade
- Intervalo `[entrada, saída)`: a noite da saída **não** é ocupada, então saída = entrada de outra reserva é permitido.
  Sobreposição: `existente.início < novo.fim E existente.fim > novo.início`.
- **O que ocupa uma noite** (`ocupacoesNoPeriodo`, a leitura única): bloqueio manual; reserva de pedido `pago`; reserva
  de pedido que ainda `aceitaPagamento` (predicado de `pedidos.ts`: aguardando e dentro do prazo, ou sem prazo). Pedido `cancelado`/`expirado` (ou prazo vencido) libera
  as datas pela própria leitura, sem apagar linha: não há data presa por um status que ninguém atualizou.
- `validarPeriodo`: datas reais, mínimo 1 noite, máximo 30, entrada a partir de hoje (dia de Brasília), até 365 dias à frente.
- `reservar(db, { anuncioId, inicio, fim, pedidoId })`: em `emTransacao` (`BEGIN IMMEDIATE`, ou savepoint dentro de
  outra transação), confere o anúncio (aluguel aprovado) e as noites; `criarPedido` a chama na mesma transação do
  `INSERT` do pedido, então pedido e reserva nascem juntos ou nenhum dos dois. Erro: `ErroCalendario` (`codigo`).
- `disponibilidade(db, anuncioId, mes)` / `estadoDasNoites(db, anuncioId, inicio, fim)`: estado de cada noite
  (`livre | passado | bloqueado | reservado | pendente`).
- `bloquearPeriodo` / `desbloquearPeriodo`: só o dono do anúncio (conferido no domínio, além do `exigirPapel`). Desbloquear
  recorta o bloqueio (sobram as pontas) e recusa período com reserva paga ou aguardando pagamento, ou com noite não bloqueada.
- Datas puras (`dataValida`, `noitesEntre`, `somarDias`, `hojeEmBrasilia`…) moram aqui; `pedidos.ts` as importa.

### Costuras com a F3
- `criarPedido` (aluguel) chama `reservar` na mesma transação; `ErroCalendario` propaga ao chamador.
- **Expiração:** não há faxina em rota de leitura. As datas voltam a ficar livres porque a leitura do calendário olha o
  `expira_em` do pedido (`PRAZO_PAGAMENTO_MS`, 60 min); o status `expirado` segue o caminho da F3 (`/pedidos`).
  Um prazo menor (30 min) contradiria o Pix do sandbox, que exige 30 min de vencimento.
- **Aviso de pagamento tardio:** `aplicarPagamento` (webhook) consulta `datasSoDoPedido` antes de pagar um aluguel; se outra
  reserva ocupou as datas depois do prazo, o desfecho é `pedido_encerrado` (pagamento fica `aprovado` em `pagamentos`, para
  conciliação) e não nasce segunda reserva paga sobreposta.
- `calcularSubtotal` (`pedidos.ts`) é a conta preço × quantidade, usada por `criarPedido` e pela tela de reserva.
- `marcarPedidoPago` envia `reserva_confirmada` (`dataInicio`, `dataFim`, `noites`, `tituloAnuncio`, `totalCentavos`) ao cliente de aluguel, no lugar de `pedido_confirmado`.

### Componente
`components/CalendarioMensal.tsx` (servidor): tabela com cabeçalhos, cada dia com nome acessível ("5 de dezembro,
reservado"), estado também por símbolo (não só cor), foco visível, navegação de mês por links. Só tokens existentes.

## Variáveis de ambiente
Todas em `.env.example` com valor fictício. Sem nenhuma, `npm run dev` funciona (modo simulado).

## F5 · Painel do anunciante e e-mails (#5)

> Atualizado em 2026-12-04 pela frente `front/painel-anunciante`.

Rotas: `/anunciante` (só `anunciante`; sem sessão → `/entrar`, outro papel → 403) e `/dev/emails?para=` (filtro).

### `lib/dominio/relatorios.ts` — só leitura, sem regra de taxa
- `resumoMensal(db, anuncianteId, agora?)` — vendas pagas, bruto, taxa e líquido do mês corrente **em horário
  de Brasília** (UTC−3 fixo), somando os valores gravados em cada pedido (`subtotal`, `taxa`, `liquido`):
  mudar a taxa do setor depois não altera pedidos antigos. Também conta `aConciliar`.
- `listarPedidosRecebidos(db, anuncianteId, filtro?, limite = 50)` — o recorte por `anuncios.anunciante_id`
  mora na consulta. Filtro = status do pedido ou `a_conciliar` (`lerFiltroPedido` descarta valor desconhecido).
- **Pagamento a conciliar:** pedido `cancelado`/`expirado` com `pagamentos.status = 'aprovado'` (o caso
  `pedido_encerrado` do webhook). Aparece com etiqueta no painel e fica fora dos totais; estorno não existe no MVP.

### E-mails (`lib/email/templates/`)
- `layout.ts` — `montarEmail({ assunto, titulo, abertura, destaque?, detalhes?, fecho? })` gera HTML e texto da
  mesma estrutura; tokens de cor com par claro/escuro dentro do próprio documento; `escaparHtml` mora aqui.
- `anuncio.ts` (`anuncio_aprovado`, `anuncio_rejeitado` com motivo), `pedido.ts` (`pedido_confirmado`,
  `nova_venda`), `reserva.ts` (`reserva_confirmada`).
- `lib/email/templates.ts` mantém o mapa; o bloco "F5" espalha os modelos novos por cima dos genéricos de mesmo nome.
- **Contrato com a F4 (fixado pelo PM em 04-Dez-2026):** `enviarEmail({ template: 'reserva_confirmada', dados:
  { nome, pedidoId, tituloAnuncio, dataInicio, dataFim, noites, totalCentavos } })`; datas `AAAA-MM-DD` (colunas
  `data_inicio`/`data_fim`) e total em centavos inteiros — o modelo formata para `dd/mm/aaaa` e reais.
- `lib/email/caixa.ts` — `listarDestinatarios`, `listarEmailsDaCaixa(db, para)`; a prévia em `/dev/emails/[id]`
  segue em `iframe sandbox=""`.

## F8 · Demonstração somente leitura (#21)

> Atualizado em 2026-12-04 pela frente `front/demo-somente-leitura`.

Liga com `DEMO_SOMENTE_LEITURA=1` (só o valor exato `1`). Para hospedar as telas num disco só leitura.

- `lib/demo.ts` — **a regra mora aqui**, sem dependência do Next (roda no Node puro): `modoDemo()`, constantes e
  `respostaRecusaDemo()` (403 para Route Handler). `lib/demo-guarda.ts`: `recusarEscritaNaDemo()` (redirect para
  `/demo-somente-leitura` no modo demo; nada fora dele).
  Toda Server Function exportada de arquivo `'use server'` começa com `recusarEscritaNaDemo();`, exceto
  `entrarComo`/`sair` (só cookie). `tests/demo.test.ts` varre `app/`, `components/` e `lib/` (também `export const … = async` e `'use server'` inline) e reprova a que faltar, e reprova
  Route Handler com POST/PUT/PATCH/DELETE que não consulte `respostaRecusaDemo()`.
- `lib/db/demo.ts` — `obterBancoDemo()`: SQLite `:memory:` por processo, migrations de
  `process.cwd()/db/migrations` + seed, depois `PRAGMA query_only = ON`. Montagem síncrona (sem corrida).
  `bancoDaRequisicao()` escolhe entre ele e `obterBanco()`. `DATABASE_PATH` é ignorado.
- `lib/db/migracoes.ts` — `PASTA_MIGRACOES` sem `new URL(…, import.meta.url)` (o bundler tratava como
  import e quebrava o build) e `readdirSync`/`readFileSync` com `turbopackIgnore` (sem isso o build
  rastreia o projeto inteiro); `next.config.ts` inclui `db/migrations/*.sql` no rastreamento das rotas.
- `lib/pagamentos/index.ts` — `modoPagamentos()` devolve `simulado` no modo demo.
- `lib/sessao/assinatura.ts` — no modo demo, como em produção, `SESSION_SECRET` é obrigatório e o valor
  de exemplo é recusado.
- `app/pedidos/page.tsx` — não chama `expirarPedidosVencidos` no modo demo (escrita em rota de leitura).
- `app/layout.tsx` — faixa `.faixa-demo` no lugar do aviso comum; `app/demo-somente-leitura/page.tsx`
  (404 fora do modo demo).
- e2e: projeto `demo` do Playwright, segundo servidor (mesmo build) em `PORT_DEMO` (padrão `PORT + 100`) com
  `DEMO_SOMENTE_LEITURA=1`, `PAGAMENTOS_MODO=mercadopago` e token fictício (devem ser ignorados).

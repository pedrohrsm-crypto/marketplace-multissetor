# Marketplace Multissetor

MVP de portfólio: marketplace de **comida**, **serviços** e **aluguel por temporada**, com checkout
em modo sandbox ou simulado, taxa da plataforma por setor, aprovação de anúncios pelo administrador,
painel do anunciante, calendário de aluguel e e-mails transacionais em modo de desenvolvimento.

> Em construção. Plano e andamento em [`docs/BOARD.md`](docs/BOARD.md); arquitetura em
> [`docs/ARQUITETURA.md`](docs/ARQUITETURA.md).

## Rodar localmente

Requer Node 24 (`.nvmrc`). Nenhuma chave é necessária: sem variáveis, tudo roda em modo simulado.

```bash
npm ci
npm run db:reset   # cria data/marketplace.db com o schema e o seed de demonstração
npm run dev        # http://localhost:3000
```

- `/entrar` — escolha um perfil fictício (cliente, anunciante ou administrador).
- `/dev/emails` — caixa de saída de desenvolvimento (nenhum e-mail real é enviado).
- `/checkout/<id do anúncio>` — compra de comida ou serviço (perfil cliente). No modo simulado (padrão)
  a tela neutra "Pagamento simulado" tem os botões Aprovar e Recusar; `/pedidos` lista os pedidos.
- Modo sandbox: `PAGAMENTOS_MODO=mercadopago`, `MP_ACCESS_TOKEN` de **teste** e `MP_WEBHOOK_SECRET`
  (veja `.env.example`). O aviso de pagamento só chega com `APP_URL` pública em https.

## Portões

```bash
npm run lint       # exit 0 e saída vazia
npm run typecheck
npm test           # Vitest, banco em memória
npm run build
npm run e2e        # Playwright; localmente faz o build e sobe o app na porta 3100 com data/e2e.db
```

# Rascunho do post — LinkedIn (marketplace multissetor)

> Rascunho para o Pedro revisar e publicar. Sem dado pessoal; números medidos em 04-Dez-2026
> (testes no commit `e7df67f` da F6, CI na execução `47308164428` da `main`). Anexar o GIF `docs/img/jornada.gif`.

---

Montei um marketplace de três setores — **comida, serviços e aluguel por temporada** — como estudo de caso, e o que mais me interessou foi o que não aparece na vitrine.

O que tem dentro:
• Anunciante cria, administrador aprova (rejeição exige motivo) e ajusta a taxa de cada setor.
• Checkout com Pix e cartão em **modo simulado** (roda sem chave e sem conta) ou sandbox.
• Calendário de reservas sem sobreposição: a noite da saída não é ocupada, então uma saída pode ser a entrada de outra pessoa.
• Painel do anunciante com vendas, taxa e líquido do mês.
• E-mails transacionais numa caixa de saída de desenvolvimento.

Três decisões de que mais gostei:
1️⃣ **Dinheiro em centavos inteiros e taxa em pontos-base**, com o arredondamento em um único lugar e a taxa guardada em cada pedido: mudar a taxa hoje não reescreve o passado.
2️⃣ **Webhook de pagamento com assinatura HMAC, janela anti-replay e idempotência por id de evento**. Há teste de corrida: três avisos idênticos em paralelo viram um pagamento.
3️⃣ **Adaptadores com modo simulado**: tudo roda do zero com `npm ci && npm run db:reset`, sem banco online.

Os números: 292 testes unitários e de integração, 78 testes ponta a ponta (um deles percorre a jornada inteira); o GIF acima é gravado por um script com Playwright e ffmpeg. O CI completo — lint, tipos, testes, build e e2e — roda em cerca de 2 minutos (122 s na execução de 06-Dez-2026, no commit `8fe4156`).

Fica de fora de propósito, e está listado no README: autenticação real, repasse ao anunciante, estorno, banco gerenciado e avaliações.

Código e prints: <link do repositório>

#nextjs #typescript #sqlite #marketplace #portfolio

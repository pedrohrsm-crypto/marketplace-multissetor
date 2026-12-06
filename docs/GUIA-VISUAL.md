# Guia visual — marketplace-multissetor

> Origem: Estúdio dos MVPs, 06-Dez-2026, a partir da direção criativa do carrossel do LinkedIn (05-Dez-2026), adaptada para a web com par de tema escuro. Contrastes pela fórmula WCAG 2.x; todo par de texto listado passa de 4,5:1.

## Conceito
"Etiqueta de preço por setor". O motivo é a pílula com furo (etiqueta de preço) em três cores, uma por setor: comida, serviços e aluguel por temporada. A cor do setor nunca vem sozinha: sempre com ícone e rótulo. Base papel quente com texto tinta, roxo como cor da plataforma (ações, links) e números de dinheiro em monoespaçada, para transmitir precisão de centavo.

## Paleta
### Tema claro (padrão)
| Papel | Cor | Contraste |
|---|---|---|
| fundo (papel) | `#FBF7F0` | — |
| superfície | `#FFFFFF` | — |
| texto principal | `#1B1F2A` | 15,41:1 |
| texto de apoio | `#4A5263` | 7,34:1 |
| marca / ação primária / link (roxo) | `#4B2FBF` | 8,00:1; botão roxo com texto branco 8,54:1 |
| setor comida | `#B93A0E` | 5,35:1 |
| setor serviços | `#0B6A86` | 5,75:1 |
| setor aluguel | `#23744A` | 5,36:1 |
| pílula de setor | fundo na cor do setor, texto `#FBF7F0` | 5,35 a 8,00:1 |
| erro | `#B3261E` | 6,12:1 |
| borda decorativa | `#E3DCCF` | — |
| contorno de campo | `#8C8577` | 3,66:1 contra o branco |

Sucesso: ícone ✓ e palavra; não usar o verde de aluguel como "sucesso" genérico.

### Tema escuro
| Papel | Cor | Contraste |
|---|---|---|
| fundo | `#14161F` | — |
| superfície | `#1E2130` | — |
| texto | `#F5F1E8` | 16,00:1 / 14,16:1 |
| apoio | `#B4BAC8` | 9,27:1 / 8,21:1 |
| marca (lilás) | `#B9A8FF` | 8,68:1 / 7,68:1; botão lilás com texto `#14161F` 8,68:1 |
| comida | `#FF8F66` | 8,05:1 |
| serviços | `#5CC6E4` | 9,15:1 |
| aluguel | `#6CD19A` | 9,64:1 |
| pílula | fundo na cor do setor, texto `#14161F` | 8,05 a 9,64:1 |
| erro | `#FF8A8A` | 7,04:1 na superfície |
| bordas | `#2C3042` | — |

## Fontes
- Títulos: Bricolage Grotesque 800 (h1/display) e 700 (h2/h3).
- Corpo e interface: Plus Jakarta Sans 400, 500 e 600.
- Dinheiro, taxas, datas, IDs: DM Mono 500, algarismos tabulares.
- Servidas localmente (pacote npm ou arquivo, via `next/font`); nenhuma CDN em tempo de execução.

## Escala tipográfica (base 16 px)
- display (valor líquido no painel): 3rem / 1,05, DM Mono 500
- h1: 2,5rem / 1,1 (800) no desktop; encolhe em tela estreita até 1,5rem (`--texto-h1: clamp(1.5rem, 0.9rem + 3.5vw, 2.5rem)`, decidido na revisão da V1); h2: 1,75rem / 1,2 (700); h3: 1,25rem / 1,3 (700)
- corpo: 1rem / 1,55, Plus Jakarta Sans 500 (texto longo 400)
- pequeno: 0,875rem / 1,45 (mínimo)
- dinheiro em linha: 1rem DM Mono 500; total do checkout 1,5rem

## Espaçamento e grade
- Base 8 px; escala 4, 8, 12, 16, 24, 32, 48, 64, 112 px (em rem no código).
- Margem da página: 16 px em 360, 24 no tablet, 90 no desktop; conteúdo até 1240 px.
- Catálogo: 1 coluna em 360, 2 no tablet, 3–4 no desktop; calha 24.
- Imagem de anúncio nunca maior que 60% da altura da dobra.

## Raios e sombras
- Raio 24 px em cartões grandes e modais; 16 px em cartões de anúncio; 12 px em campos e botões; pílulas 999 px.
- Sombra única: `0 8px 24px rgba(27,31,42,.10)`. No escuro, sem sombra; borda `#2C3042`.

## Componentes
- **Cabeçalho:** papel, logotipo tipográfico em Bricolage 800, seletor de setor como 3 pílulas (ícone + rótulo) e busca; carrinho e conta à direita. No escuro: `#14161F` com borda `#2C3042`. Faixa tricolor de 4 px (comida, serviços, aluguel) na base, como assinatura.
- **Navegação:** abas de setor (pílulas) no topo do catálogo; painéis (anunciante, administrador) com barra lateral, item ativo em roxo com fundo `#EEEAFB` (escuro `#262840`); no celular, gaveta e alvo de 44 px.
- **Pílula de setor (assinatura):** forma de etiqueta com furo circular de 6 px à esquerda, ícone de 16 px + rótulo em Plus Jakarta 600, 0,8125rem.
- **Cartão de anúncio:** imagem (raio 16), pílula de setor no canto, título, preço em DM Mono. "Pendente de aprovação" em chip neutro com ícone de relógio; "rejeitado" em chip de erro com o motivo visível.
- **Botões:** primário roxo; secundário contorno roxo 1,5 px; destrutivo erro; altura 44 px, Plus Jakarta 600. Foco: anel 2 px roxo (escuro: lilás) com afastamento 2 px.
- **Checkout e painel de valores:** tabela "bruto → taxa (X%) → líquido", valores em DM Mono à direita; rótulo "taxa congelada no pedido".
- **Calendário do aluguel:** dias ocupados com fundo listrado + rótulo (não só cor); entrada e saída no mesmo dia permitidas, com o dia dividido ao meio.
- **Tabelas** (aprovação, pedidos, taxas): cabeçalho Plus Jakarta 600 0,875rem na cor de apoio, linhas de 48 px, dinheiro e datas em mono.
- **Formulários:** rótulo acima, campo branco com borda `#8C8577`, foco roxo 2 px; rejeitar exige motivo (textarea obrigatória com contador).
- **E-mails de dev:** mesmo papel, cabeçalho com a faixa tricolor e a pílula do setor.
- **Vazio / carregando / erro:** frase curta, ícone de etiqueta, uma ação.

## Ícones e ilustração
- Ícones de linha arredondados 2 px (Phosphor regular ou Lucide), 20/24 px; um ícone fixo por setor (prato, ferramenta, casa), sempre junto da cor.
- Ilustração: etiquetas, recibos e calendários em formas planas nas cores de setor; sem fotos de pessoas de banco de imagem, sem marcas reais.

## Evitar
- Cor de setor sem ícone e rótulo.
- Dinheiro em fonte proporcional.
- Logo de gateway de pagamento ou de marca real; nome de cliente real.
- Número que não esteja no README. A conta de referência é 13% de R$ 83,80 = R$ 10,89 de taxa → R$ 72,91. Um print antigo mostrava "Taxa da plataforma: 12%" ao lado de um título de 13%: as telas e prints novos não podem repetir essa divergência.

## Acréscimos (V4) — painéis e e-mails, 06-Dez-2026
- Token novo: `--largura-lateral: 15rem` (barra lateral dos painéis no desktop). O item ativo usa o token existente `--cor-ativo-fundo` (`#EEEAFB` claro, `#262840` escuro) e leva também uma barra de 4 px à esquerda, para não depender só da cor.
- Painéis (`/anunciante`, `/admin`): barra lateral a partir de 64 rem; abaixo disso vira gaveta ("Seções do painel", mesmo padrão da gaveta do cabeçalho) com alvos de 44 px. Dentro de um painel o cabeçalho esconde os links do perfil, que já estão na barra.
- Valor líquido em display: 3rem no desktop, encolhendo com a largura (`clamp`) para caber a 257 px.
- E-mails: as cores literais (e-mail não lê tokens CSS) ficam num lugar só, `lib/email/templates/layout.ts`, com os valores deste guia. Cabeçalho com a faixa tricolor; a pílula do setor aparece quando o modelo informa o setor.
- Erro de campo (`.campo__erro`, regra global): ✕ antes da mensagem, para o erro nunca depender só da cor. Vale também no checkout, na quantidade e na reserva.

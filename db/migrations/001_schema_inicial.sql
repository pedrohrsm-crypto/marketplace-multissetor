-- 001_schema_inicial: schema completo do MVP (frente fundacao, #1).
-- Convenções: dinheiro em centavos inteiros; taxa em pontos-base (1% = 100 bps);
-- instantes em texto ISO 8601 UTC; datas de calendário em 'AAAA-MM-DD' com fim exclusivo.
-- A tabela de controle `migracoes` é criada pelo executor (lib/db/migracoes.ts), não aqui.

CREATE TABLE usuarios (
  id         INTEGER PRIMARY KEY,
  nome       TEXT    NOT NULL CHECK (length(trim(nome)) > 0),
  -- Só endereços fictícios: domínio reservado .test (PLANEJAMENTO §9).
  email      TEXT    NOT NULL UNIQUE CHECK (email LIKE '%_@_%.test'),
  papel      TEXT    NOT NULL CHECK (papel IN ('cliente', 'anunciante', 'admin')),
  criado_em  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE TABLE setores (
  slug           TEXT    PRIMARY KEY CHECK (slug IN ('comida', 'servicos', 'aluguel')),
  nome           TEXT    NOT NULL,
  taxa_bps       INTEGER NOT NULL CHECK (taxa_bps BETWEEN 0 AND 10000),
  atualizado_em  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_por INTEGER REFERENCES usuarios (id)
) STRICT;

CREATE TABLE anuncios (
  id              INTEGER PRIMARY KEY,
  anunciante_id   INTEGER NOT NULL REFERENCES usuarios (id),
  setor           TEXT    NOT NULL REFERENCES setores (slug),
  titulo          TEXT    NOT NULL CHECK (length(trim(titulo)) > 0),
  descricao       TEXT    NOT NULL,
  preco_centavos  INTEGER NOT NULL CHECK (preco_centavos > 0),
  unidade         TEXT    NOT NULL CHECK (unidade IN ('item', 'hora', 'noite')),
  -- Caminho local (/imagens/...) ou URL de placeholder sem marca; NULL = placeholder do tema.
  imagem          TEXT,
  status          TEXT    NOT NULL DEFAULT 'pendente'
                          CHECK (status IN ('pendente', 'aprovado', 'rejeitado')),
  motivo_rejeicao TEXT,
  moderado_em     TEXT,
  moderado_por    INTEGER REFERENCES usuarios (id),
  criado_em       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Aluguel por temporada cobra por noite, e só ele.
  CHECK ((setor = 'aluguel') = (unidade = 'noite')),
  -- Rejeitado sempre tem motivo; os demais não.
  CHECK ((status = 'rejeitado') = (motivo_rejeicao IS NOT NULL)),
  -- Aprovado ou rejeitado registra quem moderou e quando.
  CHECK ((status = 'pendente') = (moderado_em IS NULL)),
  CHECK ((status = 'pendente') = (moderado_por IS NULL))
) STRICT;

CREATE INDEX idx_anuncios_setor_status ON anuncios (setor, status);
CREATE INDEX idx_anuncios_anunciante ON anuncios (anunciante_id, status);

CREATE TABLE pedidos (
  id                INTEGER PRIMARY KEY,
  cliente_id        INTEGER NOT NULL REFERENCES usuarios (id),
  anuncio_id        INTEGER NOT NULL REFERENCES anuncios (id),
  quantidade        INTEGER NOT NULL CHECK (quantidade > 0),
  data_inicio       TEXT,
  data_fim          TEXT,
  subtotal_centavos INTEGER NOT NULL CHECK (subtotal_centavos > 0),
  taxa_bps          INTEGER NOT NULL CHECK (taxa_bps BETWEEN 0 AND 10000),
  taxa_centavos     INTEGER NOT NULL CHECK (taxa_centavos >= 0),
  liquido_centavos  INTEGER NOT NULL CHECK (liquido_centavos >= 0),
  status            TEXT    NOT NULL DEFAULT 'aguardando_pagamento'
                            CHECK (status IN ('aguardando_pagamento', 'pago', 'cancelado', 'expirado')),
  metodo            TEXT    NOT NULL CHECK (metodo IN ('pix', 'cartao')),
  criado_em         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em     TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expira_em         TEXT,
  pago_em           TEXT,
  -- Datas só em aluguel e sempre em par, com fim exclusivo depois do início.
  CHECK ((data_inicio IS NULL) = (data_fim IS NULL)),
  -- Só datas reais em 'AAAA-MM-DD' (a comparação de texto depende desse formato).
  CHECK (data_inicio IS NULL OR (date(data_inicio) IS data_inicio AND date(data_fim) IS data_fim)),
  CHECK (data_inicio IS NULL OR data_fim > data_inicio),
  -- A taxa nunca cria nem some com dinheiro.
  CHECK (taxa_centavos + liquido_centavos = subtotal_centavos),
  CHECK ((status = 'pago') = (pago_em IS NOT NULL))
) STRICT;

CREATE INDEX idx_pedidos_cliente ON pedidos (cliente_id, criado_em);
CREATE INDEX idx_pedidos_anuncio_status ON pedidos (anuncio_id, status);

CREATE TABLE pagamentos (
  id                    INTEGER PRIMARY KEY,
  pedido_id             INTEGER NOT NULL REFERENCES pedidos (id),
  provedor              TEXT    NOT NULL CHECK (provedor IN ('simulado', 'mercadopago')),
  provedor_pagamento_id TEXT,
  status                TEXT    NOT NULL DEFAULT 'pendente'
                                CHECK (status IN ('pendente', 'aprovado', 'recusado', 'cancelado')),
  valor_centavos        INTEGER NOT NULL CHECK (valor_centavos > 0),
  criado_em             TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em         TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  UNIQUE (provedor, provedor_pagamento_id)
) STRICT;

CREATE INDEX idx_pagamentos_pedido ON pagamentos (pedido_id);

CREATE TABLE eventos_webhook (
  id            INTEGER PRIMARY KEY,
  provedor      TEXT    NOT NULL CHECK (provedor IN ('simulado', 'mercadopago')),
  evento_id     TEXT    NOT NULL,
  tipo          TEXT    NOT NULL,
  payload       TEXT    NOT NULL,
  recebido_em   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processado_em TEXT,
  -- Idempotência: o mesmo evento do mesmo provedor entra uma vez só.
  UNIQUE (provedor, evento_id)
) STRICT;

CREATE TABLE bloqueios_calendario (
  id          INTEGER PRIMARY KEY,
  anuncio_id  INTEGER NOT NULL REFERENCES anuncios (id),
  data_inicio TEXT    NOT NULL,
  data_fim    TEXT    NOT NULL, -- exclusivo: a noite de data_fim não está bloqueada
  motivo      TEXT    NOT NULL CHECK (motivo IN ('reserva', 'manual')),
  pedido_id   INTEGER REFERENCES pedidos (id),
  criado_em   TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  -- Só datas reais em 'AAAA-MM-DD' (a comparação de texto depende desse formato).
  CHECK (date(data_inicio) IS data_inicio AND date(data_fim) IS data_fim),
  CHECK (data_fim > data_inicio),
  -- Reserva aponta para o pedido; bloqueio manual não.
  CHECK ((motivo = 'reserva') = (pedido_id IS NOT NULL))
) STRICT;

-- A checagem de sobreposição (frente de calendário) consulta por anúncio + intervalo.
CREATE INDEX idx_bloqueios_anuncio_datas ON bloqueios_calendario (anuncio_id, data_inicio, data_fim);

CREATE TABLE emails (
  id        INTEGER PRIMARY KEY,
  para      TEXT    NOT NULL CHECK (para LIKE '%_@_%.test'),
  assunto   TEXT    NOT NULL,
  html      TEXT    NOT NULL,
  texto     TEXT    NOT NULL,
  template  TEXT    NOT NULL,
  criado_em TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
) STRICT;

CREATE INDEX idx_emails_criado_em ON emails (criado_em);

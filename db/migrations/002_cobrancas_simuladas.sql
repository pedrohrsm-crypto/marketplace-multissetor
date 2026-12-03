-- 002_cobrancas_simuladas: estado do provedor de pagamento SIMULADO (frente checkout-pagamentos, #3).
-- No modo simulado esta tabela faz o papel da API do provedor: o checkout cria a cobrança, a página
-- "Pagamento simulado" decide (aprovar/recusar) e o webhook consulta o status AQUI antes de mudar o
-- pedido — o mesmo caminho do modo sandbox, que consulta a API. Os registros do app continuam em
-- `pagamentos` e `eventos_webhook` (001).

CREATE TABLE cobrancas_simuladas (
  id              TEXT    PRIMARY KEY CHECK (id GLOB 'sim_*' AND length(id) BETWEEN 8 AND 64),
  pedido_id       INTEGER NOT NULL REFERENCES pedidos (id),
  metodo          TEXT    NOT NULL CHECK (metodo IN ('pix', 'cartao')),
  valor_centavos  INTEGER NOT NULL CHECK (valor_centavos > 0),
  status          TEXT    NOT NULL DEFAULT 'pendente'
                          CHECK (status IN ('pendente', 'aprovado', 'recusado')),
  criado_em       TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  decidido_em     TEXT,
  -- Decidida ⇔ tem instante da decisão.
  CHECK ((status = 'pendente') = (decidido_em IS NULL))
) STRICT;

CREATE INDEX idx_cobrancas_simuladas_pedido ON cobrancas_simuladas (pedido_id);

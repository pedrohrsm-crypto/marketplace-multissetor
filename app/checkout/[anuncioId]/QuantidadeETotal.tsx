'use client';
// Campo de quantidade e tabela de valores do checkout. O total mostrado aqui é só exibição, com as
// MESMAS regras do servidor (`valores-pedido.ts`, módulo puro); o valor cobrado é recalculado no
// servidor ao criar o pedido, e a tela de pagamento mostra o total gravado.
import { useEffect, useId, useRef, useState } from 'react';
import { Dinheiro } from '@/components/Dinheiro';
import { calcularSubtotal, QUANTIDADE_MAXIMA, quantidadeValida } from '@/lib/dominio/valores-pedido.ts';

type Props = {
  precoCentavos: number;
  /** "por item", "por hora"… */
  unidade: string;
  rotuloQuantidade: string;
  /** Mensagem de erro de quantidade vinda do servidor, mostrada junto do campo. */
  erro: string | null;
};

export function QuantidadeETotal({ precoCentavos, unidade, rotuloQuantidade, erro }: Props) {
  const [texto, setTexto] = useState('1');
  const campo = useRef<HTMLInputElement>(null);
  // Campo não controlado: o que a pessoa digitou antes da hidratação não é sobrescrito; aqui só se lê.
  useEffect(() => {
    if (campo.current) setTexto(campo.current.value);
  }, []);
  const id = useId();
  const idErro = `${id}-erro`;
  const quantidade = Number(texto);
  const valida = quantidadeValida(quantidade);
  const total = valida ? calcularSubtotal(precoCentavos, quantidade) : null;

  return (
    <>
      <div className="campo">
        <label htmlFor={id} className="campo__rotulo">
          {rotuloQuantidade}
        </label>
        <input
          id={id}
          type="number"
          name="quantidade"
          min={1}
          max={QUANTIDADE_MAXIMA}
          ref={campo}
          defaultValue={1}
          onInput={(evento) => setTexto(evento.currentTarget.value)}
          required
          inputMode="numeric"
          className="checkout__quantidade"
          aria-invalid={erro ? true : undefined}
          aria-describedby={erro ? idErro : undefined}
        />
        {erro ? (
          <p id={idErro} className="campo__erro" role="alert">
            {erro}
          </p>
        ) : null}
      </div>
      <dl className="valores" aria-label="Valores do pedido">
        <div>
          <dt>Preço {unidade}</dt>
          <dd>
            <Dinheiro centavos={precoCentavos} />
          </dd>
        </div>
        <div>
          <dt>{rotuloQuantidade}</dt>
          <dd className="mono">{valida ? quantidade : '—'}</dd>
        </div>
        <div className="valores__total">
          <dt>Total</dt>
          <dd aria-live="polite">
            {total === null ? (
              <span className="suave">Escolha uma quantidade</span>
            ) : (
              <Dinheiro centavos={total} tamanho="total" />
            )}
          </dd>
        </div>
      </dl>
    </>
  );
}

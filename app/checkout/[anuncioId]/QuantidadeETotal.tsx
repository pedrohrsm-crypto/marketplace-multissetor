'use client';
// Campo de quantidade e tabela de valores do checkout. O total mostrado aqui é só apresentação
// (preço × quantidade do campo); o valor cobrado é recalculado no servidor por `calcularSubtotal`
// ao criar o pedido, e a tela de pagamento mostra o total gravado.
import { useEffect, useId, useRef, useState } from 'react';
import { formatarCentavos } from '@/lib/formato.ts';

type Props = {
  precoCentavos: number;
  /** "por item", "por hora"… */
  unidade: string;
  rotuloQuantidade: string;
  maximo: number;
  /** Mensagem de erro de quantidade vinda do servidor, mostrada junto do campo. */
  erro: string | null;
};

export function QuantidadeETotal({ precoCentavos, unidade, rotuloQuantidade, maximo, erro }: Props) {
  const [texto, setTexto] = useState('1');
  const campo = useRef<HTMLInputElement>(null);
  // Campo não controlado: o que a pessoa digitou antes da hidratação não é sobrescrito; aqui só se lê.
  useEffect(() => {
    if (campo.current) setTexto(campo.current.value);
  }, []);
  const id = useId();
  const idErro = `${id}-erro`;
  const quantidade = Number(texto);
  const valida = Number.isSafeInteger(quantidade) && quantidade >= 1 && quantidade <= maximo;
  const total = valida ? precoCentavos * quantidade : null;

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
          max={maximo}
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
            <span className="dinheiro">{formatarCentavos(precoCentavos)}</span>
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
              <span className="dinheiro dinheiro--total">{formatarCentavos(total)}</span>
            )}
          </dd>
        </div>
      </dl>
    </>
  );
}

'use client';

import { useId, useState } from 'react';

type Props = {
  /** Sufixo único do campo (ex.: id do anúncio), para os ids de rótulo, ajuda e erro. */
  sufixo: string | number;
  min: number;
  max: number;
  /** Mensagem de erro do servidor para este campo, mostrada junto dele. */
  erro?: string | null;
};

/**
 * Motivo da rejeição: textarea obrigatória com contador de caracteres. A regra (mínimo e máximo)
 * é a do servidor, recebida por props; aqui só aparece. `aria-describedby` liga ajuda, contador e erro.
 */
export function CampoMotivo({ sufixo, min, max, erro }: Props) {
  const base = useId();
  const idCampo = `motivo-${sufixo}`;
  const idAjuda = `${base}-ajuda`;
  const idContador = `${base}-contador`;
  const idErro = `${base}-erro`;
  const [tamanho, setTamanho] = useState(0);
  const descricao = [idAjuda, idContador, erro ? idErro : null].filter(Boolean).join(' ');

  return (
    <div className="campo campo--motivo">
      <label htmlFor={idCampo} className="campo__rotulo">
        Motivo da rejeição
      </label>
      <textarea
        id={idCampo}
        name="motivo"
        rows={3}
        minLength={min}
        maxLength={max}
        aria-invalid={erro ? true : undefined}
        aria-describedby={descricao}
        onChange={(evento) => setTamanho(evento.currentTarget.value.length)}
        required
      />
      <p id={idAjuda} className="campo__ajuda suave">
        De {min} a {max} caracteres.
      </p>
      <p id={idContador} className="campo__ajuda suave mono" data-testid={`contador-motivo-${sufixo}`}>
        {tamanho}/{max}
      </p>
      {erro ? (
        <p id={idErro} className="campo__erro">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

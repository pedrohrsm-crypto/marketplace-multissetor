'use client';
import { useActionState } from 'react';
import { criarAnuncioAcao, type EstadoFormularioAnuncio } from '../acoes';

type OpcaoSetor = { slug: string; nome: string; unidade: string };

const ESTADO_INICIAL: EstadoFormularioAnuncio = {
  tentativa: 0,
  erros: {},
  erroGeral: null,
  valores: { setor: '', titulo: '', descricao: '', preco: '' },
};

/** Limites vindos de LIMITES_ANUNCIO (o módulo de domínio importa o banco: não entra no cliente). */
type Limites = { tituloMax: number; descricaoMax: number };

export function FormularioAnuncio({
  setores,
  setorFixo,
  limites,
}: {
  setores: OpcaoSetor[];
  setorFixo: OpcaoSetor | null;
  limites: Limites;
}) {
  const [estado, acao, enviando] = useActionState(criarAnuncioAcao, ESTADO_INICIAL);
  const { erros, valores } = estado;

  return (
    <form key={estado.tentativa} action={acao} className="formulario formulario--cartao" noValidate>
      {estado.erroGeral ? (
        <p role="alert" className="mensagem mensagem--erro">
          {estado.erroGeral}
        </p>
      ) : null}

      {setorFixo ? (
        <div className="campo">
          <span className="campo__rotulo">Setor</span>
          <p className="campo__fixo">
            {setorFixo.nome} <span className="suave">(cobra {setorFixo.unidade})</span>
          </p>
          <p className="campo__ajuda suave">Você publica no seu setor.</p>
          {erros.setor ? <p className="campo__erro">{erros.setor}</p> : null}
        </div>
      ) : (
        <div className="campo">
          <label htmlFor="setor" className="campo__rotulo">
            Setor
          </label>
          <select
            id="setor"
            name="setor"
            defaultValue={valores.setor}
            aria-invalid={erros.setor ? true : undefined}
            aria-describedby={erros.setor ? 'erro-setor' : undefined}
            required
          >
            <option value="" disabled>
              Escolha…
            </option>
            {setores.map((setor) => (
              <option key={setor.slug} value={setor.slug}>
                {setor.nome} (cobra {setor.unidade})
              </option>
            ))}
          </select>
          {erros.setor ? (
            <p id="erro-setor" className="campo__erro">
              {erros.setor}
            </p>
          ) : null}
        </div>
      )}

      <div className="campo">
        <label htmlFor="titulo" className="campo__rotulo">
          Título
        </label>
        <input
          id="titulo"
          name="titulo"
          type="text"
          defaultValue={valores.titulo}
          maxLength={limites.tituloMax}
          aria-invalid={erros.titulo ? true : undefined}
          aria-describedby={erros.titulo ? 'erro-titulo' : undefined}
          required
        />
        {erros.titulo ? (
          <p id="erro-titulo" className="campo__erro">
            {erros.titulo}
          </p>
        ) : null}
      </div>

      <div className="campo">
        <label htmlFor="descricao" className="campo__rotulo">
          Descrição
        </label>
        <textarea
          id="descricao"
          name="descricao"
          rows={4}
          defaultValue={valores.descricao}
          maxLength={limites.descricaoMax}
          aria-invalid={erros.descricao ? true : undefined}
          aria-describedby={erros.descricao ? 'erro-descricao' : undefined}
          required
        />
        {erros.descricao ? (
          <p id="erro-descricao" className="campo__erro">
            {erros.descricao}
          </p>
        ) : null}
      </div>

      <div className="campo">
        <label htmlFor="preco" className="campo__rotulo">
          Preço (R$)
        </label>
        <input
          id="preco"
          name="preco"
          type="text"
          inputMode="decimal"
          placeholder="28,90"
          defaultValue={valores.preco}
          aria-invalid={erros.preco ? true : undefined}
          aria-describedby={erros.preco ? 'erro-preco' : 'ajuda-preco'}
          required
        />
        {erros.preco ? (
          <p id="erro-preco" className="campo__erro">
            {erros.preco}
          </p>
        ) : (
          <p id="ajuda-preco" className="campo__ajuda suave">
            Valor por unidade do setor, com vírgula para os centavos.
          </p>
        )}
      </div>

      <p className="suave">O anúncio fica pendente até a aprovação da administração.</p>
      <button type="submit" className="botao" disabled={enviando}>
        {enviando ? 'Enviando…' : 'Enviar para aprovação'}
      </button>
    </form>
  );
}

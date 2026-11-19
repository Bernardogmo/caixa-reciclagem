// Abertura do dia numa tela só: o gestor confirma a data do dia — sugerida
// como o próximo dia útil, ajustável para feriado ou recesso — e monta o fundo
// de caixa com a mesma quebra do fechamento. A grade já vem com a contagem do
// último fechamento; o gestor completa com o que achar necessário.
// A data é conferida antes de gravar: um dia já registrado nunca é sobrescrito.
import { useState } from "react";
import {
  calcularQuebraTotal,
  centavosParaReal,
  ehDiaUtil,
  formatarData,
  formatarDataCurta,
  hojeISO,
  quantidadesDeQuebra,
  quantidadesVazias,
  quebraDeQuantidades,
  validarDataDisponivel,
} from "../dia";
import QuebraDeCaixa from "./QuebraDeCaixa";
import ModalConfirmar from "./ModalConfirmar";

// A data pode ser no passado ou no fim de semana: quem decide é o gestor.
// Só o dia já registrado é que impede a abertura.
function avisosDaData(data, datasOcupadas) {
  const avisos = [];
  if (!data) return avisos;
  if (data < hojeISO()) avisos.push("Essa data já passou. Confirme se é isso mesmo.");
  if (!ehDiaUtil(data)) avisos.push("Sábado e domingo não são dia útil no galpão.");
  if (datasOcupadas.includes(data)) avisos.push("Já existe um dia com essa data.");
  return avisos;
}

export default function AbrirDia({
  dataSugerida,
  quebraSugerida,
  origemData,
  datasOcupadas = [],
  onAbrir,
  onVoltar,
}) {
  const [data, setData] = useState(dataSugerida || hojeISO());
  const [qtds, setQtds] = useState(() =>
    quebraSugerida ? quantidadesDeQuebra(quebraSugerida) : quantidadesVazias(),
  );
  const [confirmando, setConfirmando] = useState(false);
  const [abrindo, setAbrindo] = useState(false);
  const [erro, setErro] = useState("");

  const quebra = quebraDeQuantidades(qtds);
  const total = calcularQuebraTotal(quebra);
  const erroData = validarDataDisponivel(data, datasOcupadas);
  const avisos = avisosDaData(data, datasOcupadas);

  async function abrir() {
    if (abrindo) return;
    setAbrindo(true);
    setErro("");
    try {
      await onAbrir(data, total, quebra);
    } catch (erroAbertura) {
      console.error("Abrir dia:", erroAbertura);
      setErro(erroAbertura?.message || "Não deu para abrir o dia. Tente de novo.");
      setAbrindo(false);
      setConfirmando(false);
    }
  }

  return (
    <div className="overlay">
      <div className="overlay-header">
        <button className="btn-voltar" onClick={onVoltar}>
          ← Voltar
        </button>
        <p className="overlay-titulo">Abrir o dia</p>
      </div>
      <div className="overlay-corpo">
        <p className="dica">Confirme a data do dia e conte o dinheiro da bolsa (o fundo de caixa).</p>

        <label className="campo-rotulo" htmlFor="data-do-dia">
          Data do dia
        </label>
        <input
          id="data-do-dia"
          className="campo-data"
          type="date"
          value={data}
          onChange={(e) => setData(e.target.value)}
        />
        {data && !erroData && <p className="dica">{formatarData(data)}</p>}
        {erroData && <p className="aviso-erro">{erroData}</p>}
        {avisos.map((aviso) => (
          <p className="aviso-atencao" key={aviso}>
            ⚠ {aviso}
          </p>
        ))}

        <p className="dica">
          {origemData
            ? `A grade já vem com a contagem do fechamento de ${formatarDataCurta(origemData)}. Complete com o que achar necessário.`
            : "Lance quantas cédulas e moedas estão na bolsa para começar o dia."}
        </p>

        <QuebraDeCaixa qtds={qtds} onMudar={(denom, valor) => setQtds((prev) => ({ ...prev, [denom]: valor }))} />

        <div className="confere">
          <div className="confere-linha">
            <span>FUNDO DE CAIXA</span>
            <strong>{centavosParaReal(total)}</strong>
          </div>
        </div>

        {erro && <p className="aviso-erro">{erro}</p>}

        <button className="btn btn-success" disabled={!!erroData || abrindo} onClick={() => setConfirmando(true)}>
          ✔ ABRIR O DIA DE {formatarDataCurta(data)} — {centavosParaReal(total)}
        </button>
        <button className="btn btn-ghost" onClick={onVoltar}>
          ✕ CANCELAR
        </button>
      </div>

      {confirmando && (
        <ModalConfirmar
          titulo="Abrir o dia?"
          rotuloBotao={abrindo ? "ABRINDO…" : "✔ CONFIRMAR E ABRIR"}
          onConfirmar={abrir}
          onCancelar={() => setConfirmando(false)}
        >
          <div className="confere">
            <div className="confere-linha">
              <span>DATA DO DIA</span>
              <strong>{formatarData(data)}</strong>
            </div>
            <div className="confere-linha">
              <span>FUNDO DE CAIXA</span>
              <strong>{centavosParaReal(total)}</strong>
            </div>
          </div>
          <p className="dica">
            O dia nasce com esta data, sem mexer em nenhum dia já registrado. Se a data ficar errada depois, o gestor
            pode corrigir.
          </p>
        </ModalConfirmar>
      )}
    </div>
  );
}

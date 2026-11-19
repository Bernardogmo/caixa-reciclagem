// Correção da data de um dia: o dia inteiro muda de data — fundo de caixa,
// movimentações, quebra e fechamento vão junto. Nenhum outro dia é alterado.
// A data de destino é conferida no servidor antes de gravar (repositório):
// nunca sobrescreve um dia que já existe.
import { useState } from "react";
import { ehDiaUtil, formatarData, formatarDataCurta, validarCorrecaoData } from "../dia";
import ModalConfirmar from "./ModalConfirmar";

export default function CorrigirData({ dia, datasOcupadas = [], onCorrigir, onVoltar }) {
  const [novaData, setNovaData] = useState(dia.data);
  const [confirmando, setConfirmando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const erroData = validarCorrecaoData({ dataAtual: dia.data, novaData, datasOcupadas });
  const avisoFimDeSemana = novaData && novaData !== dia.data && !ehDiaUtil(novaData);

  async function corrigir() {
    if (salvando) return;
    setSalvando(true);
    setErro("");
    try {
      await onCorrigir(novaData);
    } catch (erroCorrecao) {
      console.error("Corrigir data:", erroCorrecao);
      setErro(erroCorrecao?.message || "Não deu para corrigir a data. Tente de novo.");
      setSalvando(false);
      setConfirmando(false);
    }
  }

  return (
    <div className="overlay">
      <div className="overlay-header">
        <button className="btn-voltar" onClick={onVoltar}>
          ← Voltar
        </button>
        <p className="overlay-titulo">Corrigir data do dia</p>
      </div>
      <div className="overlay-corpo">
        <p className="dica">
          O dia inteiro muda de data: o fundo de caixa, as movimentações e a contagem do fechamento
          {dia.status === "fechado" ? " (o dia continua fechado)" : ""}. Nenhum outro dia é alterado.
        </p>
        <label className="campo-rotulo" htmlFor="data-atual">Data atual</label>
        <p className="campo-data-fixa">{formatarData(dia.data)}</p>
        <label className="campo-rotulo" htmlFor="data-nova">Nova data</label>
        <input
          id="data-nova"
          className="campo-data"
          type="date"
          value={novaData}
          onChange={(e) => setNovaData(e.target.value)}
        />
        {novaData && !erroData && <p className="dica">{formatarData(novaData)}</p>}
        {erroData && <p className="aviso-erro">{erroData}</p>}
        {avisoFimDeSemana && <p className="aviso-atencao">⚠ Sábado e domingo não são dia útil no galpão.</p>}
        <p className="aviso-atencao">
          ⚠ Se outro aparelho estiver com este dia aberto na data antiga, confira antes de lançar por ele
          depois da correção.
        </p>
        {erro && <p className="aviso-erro">{erro}</p>}
        <button className="btn btn-success" disabled={!!erroData || salvando} onClick={() => setConfirmando(true)}>
          📅 MOVER O DIA PARA {formatarDataCurta(novaData)}
        </button>
        <button className="btn btn-ghost" onClick={onVoltar}>
          ✕ CANCELAR
        </button>
      </div>

      {confirmando && (
        <ModalConfirmar
          titulo="Corrigir a data?"
          rotuloBotao={salvando ? "CORRIGINDO…" : "✔ CONFIRMAR A CORREÇÃO"}
          onConfirmar={corrigir}
          onCancelar={() => setConfirmando(false)}
        >
          <div className="confere">
            <div className="confere-linha">
              <span>DE</span>
              <strong>{formatarData(dia.data)}</strong>
            </div>
            <div className="confere-linha">
              <span>PARA</span>
              <strong>{formatarData(novaData)}</strong>
            </div>
            <div className="confere-linha">
              <span>SITUAÇÃO</span>
              <strong>{dia.status === "fechado" ? "dia fechado" : "dia aberto"}</strong>
            </div>
          </div>
          <p className="dica">
            Tudo o que está neste dia vai junto para a data nova. Nenhum dia já registrado é
            sobrescrito — se a data nova já tiver um dia, a correção é recusada.
          </p>
        </ModalConfirmar>
      )}
    </div>
  );
}

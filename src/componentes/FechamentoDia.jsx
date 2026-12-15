// Fechamento do dia: quebra de caixa (qtd por cédula/moeda), CONTADO/ESPERADO/
// DIFERENÇA ao vivo e FECHAR O DIA. A grade é a mesma da abertura do dia.
// Também serve para o gestor corrigir a contagem de um dia já fechado: aí a
// grade vem preenchida com a contagem gravada (quebraInicial).
import { useState } from "react";
import {
  calcularQuebraTotal,
  centavosParaReal,
  quantidadesDeQuebra,
  quantidadesVazias,
  quebraDeQuantidades,
} from "../dia";
import LancamentosExcluidos from "./LancamentosExcluidos";
import QuebraDeCaixa from "./QuebraDeCaixa";

const DICA_FECHAMENTO =
  "Conte o dinheiro que está na bolsa agora e lance a quantidade de cada cédula e moeda. O aplicativo compara com o que deveria ter.";

export default function FechamentoDia({
  dia,
  onFechar,
  onVoltar,
  quebraInicial = null,
  titulo = "Fechamento do dia",
  rotuloBotao = "✔ FECHAR O DIA",
  dica = DICA_FECHAMENTO,
}) {
  // Qtds digitadas por denominação (chave = centavos); string pro input.
  const [qtds, setQtds] = useState(() =>
    quebraInicial ? quantidadesDeQuebra(quebraInicial) : quantidadesVazias(),
  );

  const quebra = quebraDeQuantidades(qtds);
  const contado = calcularQuebraTotal(quebra);
  const esperado = dia.saldoEsperadoCentavos;
  const dif = contado - esperado;

  const difRotulo =
    dif === 0
      ? "R$ 0,00 ✔"
      : `${dif > 0 ? "+" : "−"}${centavosParaReal(Math.abs(dif))} ${dif > 0 ? "SOBRA" : "FALTA"}`;

  return (
    <div className="overlay">
      <div className="overlay-header">
        <button className="btn-voltar" onClick={onVoltar}>
          ← Voltar
        </button>
        <p className="overlay-titulo">{titulo}</p>
      </div>
      <div className="overlay-corpo">
        <p className="dica">{dica}</p>

        <div className="saldo">
          <p className="saldo-rotulo">Saldo esperado</p>
          <p className="saldo-valor">{centavosParaReal(esperado)}</p>
        </div>

        <QuebraDeCaixa qtds={qtds} onMudar={(denom, valor) => setQtds((prev) => ({ ...prev, [denom]: valor }))} />

        <div className="confere">
          <div className="confere-linha">
            <span>CONTADO</span>
            <strong>{centavosParaReal(contado)}</strong>
          </div>
          <div className="confere-linha">
            <span>ESPERADO</span>
            <strong>{centavosParaReal(esperado)}</strong>
          </div>
          <div className={`confere-linha ${dif > 0 ? "sobra" : dif < 0 ? "falta" : "dif-zero"}`}>
            <span>DIFERENÇA</span>
            <strong>{difRotulo}</strong>
          </div>
        </div>

        <p className="dica">Sobra: tem mais do que deveria. Falta: tem menos.</p>

        <LancamentosExcluidos excluidas={dia.excluidas} />

        <button className="btn btn-success" onClick={() => onFechar(quebra)}>
          {rotuloBotao}
        </button>
      </div>
    </div>
  );
}

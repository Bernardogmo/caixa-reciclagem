// Inclusão de um lançamento esquecido num dia já fechado (só o gestor).
// Mesmos formulários do dia aberto; o dia continua fechado e a sobra/falta
// é recalculada com o lançamento novo.
import { useState } from "react";
import { formatarData } from "../dia";
import FormCompra from "./FormCompra";
import FormVenda from "./FormVenda";
import FormOutras from "./FormOutras";

export default function IncluirLancamento({ data, materiais, contatos = [], onCompra, onVenda, onOutra, onVoltar }) {
  const [view, setView] = useState("escolher"); // 'escolher' | 'compra' | 'venda' | 'outras'

  const titulo =
    view === "compra" ? "Incluir compra" : view === "venda" ? "Incluir venda" : view === "outras" ? "Incluir outra" : "Incluir lançamento";

  return (
    <div className="overlay">
      <div className="overlay-header">
        <button className="btn-voltar" onClick={view === "escolher" ? onVoltar : () => setView("escolher")}>
          ← Voltar
        </button>
        <p className="overlay-titulo">{titulo}</p>
      </div>
      <div className="overlay-corpo">
        <p className="dica">Dia fechado de {formatarData(data)}. A diferença do fechamento será recalculada.</p>

        {view === "escolher" && (
          <div className="grid-acoes">
            <button className="btn btn-primary" onClick={() => setView("compra")}>
              <span className="btn-grande-emoji">🛒</span>
              COMPRA
            </button>
            <button className="btn btn-primary" onClick={() => setView("venda")}>
              <span className="btn-grande-emoji">💰</span>
              VENDA
            </button>
            <button className="btn btn-secondary" onClick={() => setView("outras")}>
              <span className="btn-grande-emoji">📋</span>
              OUTRAS
            </button>
          </div>
        )}
        {view === "compra" && <FormCompra materiais={materiais} contatos={contatos} onCompra={onCompra} />}
        {view === "venda" && <FormVenda materiais={materiais} contatos={contatos} onVenda={onVenda} />}
        {view === "outras" && <FormOutras onOutra={onOutra} />}
      </div>
    </div>
  );
}

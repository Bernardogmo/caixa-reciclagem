// Lançamentos excluídos do dia, com quem excluiu e quando. Não contam no caixa;
// servem para o gestor conferir no resumo e antes de fechar o dia.
import { centavosParaReal, descricaoMovimentacao, formatarHora, nomeDeQuemFez } from "../dia";

const ROTULOS = { compra: "Compra", venda: "Venda", outra: "Outra" };

export default function LancamentosExcluidos({ excluidas = [] }) {
  if (!excluidas.length) return null;
  return (
    <div className="pessoa-card">
      <div className="pessoa-card-titulo">
        <div className="pessoa-card-nome">🗑️ Excluídos ({excluidas.length})</div>
        <div className="pessoa-card-totais">Não contam no caixa</div>
      </div>
      {excluidas.map((m) => (
        <div className="pessoa-card-linha" key={m.id}>
          <span>
            {ROTULOS[m.tipo]}
            {m.pessoa ? ` · ${m.pessoa}` : ""}: {descricaoMovimentacao(m)}
            <br />
            <small>
              Lançado às {formatarHora(m.timestamp)} por {nomeDeQuemFez(m.registradoPor) || "—"}. Excluído em{" "}
              {new Date(m.excluidoEm).toLocaleString("pt-BR")} por {nomeDeQuemFez(m.excluidoPor) || "—"}.
            </small>
          </span>
          <span>{centavosParaReal(m.tipo === "outra" ? m.valorCentavos : m.totalCentavos)}</span>
        </div>
      ))}
    </div>
  );
}

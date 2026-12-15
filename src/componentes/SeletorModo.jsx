// Depois do login, o gestor escolhe como vai usar o aparelho agora:
// modo funcionário (só compras, vendas e histórico) ou modo gestor (tudo,
// inclusive fechar o dia e administrar). O funcionário comum não vê esta tela:
// entra direto no modo funcionário.
// Se o aparelho já foi deixado no modo funcionário (pedirSenha), o modo gestor
// só abre com a senha da conta.
import { useState } from "react";
import { confirmarSenha, traduzirErroAuth } from "../usuarios";

function mensagemDeErro(erro) {
  if (erro?.code === "auth/network-request-failed") {
    return "Sem internet. Para abrir o modo gestor neste aparelho é preciso internet.";
  }
  if (erro?.code === "auth/invalid-credential" || erro?.code === "auth/wrong-password") {
    return "Senha incorreta.";
  }
  return traduzirErroAuth(erro);
}

export default function SeletorModo({ nome, pedirSenha = false, onEscolher, onSair }) {
  const [digitando, setDigitando] = useState(false);
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function entrarComoGestor(evento) {
    evento.preventDefault();
    if (ocupado) return;
    if (senha === "") {
      setErro("Digite a senha.");
      return;
    }
    setErro("");
    setOcupado(true);
    try {
      await confirmarSenha(senha);
    } catch (e) {
      setErro(mensagemDeErro(e));
      setSenha("");
      setOcupado(false);
      return;
    }
    onEscolher("dono");
  }

  return (
    <main className="app-main">
      <h1 className="tela-titulo">Caixa da Reciclagem</h1>
      <p className="vazio">{nome ? `Olá, ${nome}!` : "Olá!"} Quem vai usar agora?</p>
      <p className="dica">Escolha o modo de uso deste aparelho.</p>
      <button className="btn btn-primary btn-perfil" onClick={() => onEscolher("funcionario")} disabled={ocupado}>
        <span>🧑‍🔧 Funcionário(a)</span>
        <span className="btn-perfil-sub">Registra compras e vendas</span>
      </button>

      {digitando ? (
        <form onSubmit={entrarComoGestor}>
          <div className="campo">
            <label htmlFor="gestor-senha">Senha do gestor</label>
            <input
              id="gestor-senha"
              className="input-grande"
              type="password"
              autoComplete="off"
              autoFocus
              value={senha}
              onChange={(e) => setSenha(e.target.value)}
              disabled={ocupado}
            />
          </div>
          {erro && <p className="aviso-erro">{erro}</p>}
          <button type="submit" className="btn btn-secondary" disabled={ocupado}>
            {ocupado ? "CONFERINDO..." : "✔ ENTRAR COMO GESTOR"}
          </button>
        </form>
      ) : (
        <button
          className="btn btn-secondary btn-perfil"
          onClick={() => (pedirSenha ? setDigitando(true) : onEscolher("dono"))}
        >
          <span>👨‍🌾 Gestor(a)</span>
          <span className="btn-perfil-sub">
            {pedirSenha ? "Administra tudo e fecha o dia · pede a senha" : "Administra tudo e fecha o dia"}
          </span>
        </button>
      )}

      {!pedirSenha && (
        <p className="dica">
          Se escolher Funcionário(a), este aparelho passa a pedir a senha para voltar ao modo gestor.
        </p>
      )}
      <button className="btn btn-ghost" onClick={onSair} disabled={ocupado}>
        Sair da conta
      </button>
    </main>
  );
}

// ===== Controlador raiz do caixa da reciclagem =====
// O caixa agora mora no Firestore (banco compartilhado) e chega por onSnapshot.
// Regras:
//  - A tela NUNCA persiste o dia inteiro: cada ação chama o repositório e o
//    novo estado chega pelo snapshot (o cache local do Firestore aplica na hora,
//    então funciona offline e sincroniza sozinho depois).
//  - Derivados (saldo, quebra, diferença) sempre via recalcular() no repositório.
//  - Escritas não bloqueiam a tela: chamamos sem `await` e só tratamos o erro.
import { useEffect, useMemo, useState } from "react";
import "./App.css";
import {
  atualizarMovimentacao,
  centavosParaReal,
  criarCompra,
  criarOutra,
  criarVenda,
  formatarData,
  hojeISO,
  novoDia,
  rotuloPerfil,
  sugerirDataDoFundo,
} from "./dia";
import * as dados from "./repositorio";
import { criarColetas, mesAtualISO, novoMes, recalcularMes } from "./shopping";
import { comIdsUnicos, contatosOrdenados } from "./contatos";
import { MATERIAIS_PADRAO } from "./materiais";
import { observarMeuUsuario, observarSessao, sair as sairConta } from "./usuarios";
import { resumoDadosAntigos, temDadosAntigos } from "./migracao";
import Login from "./componentes/Login";
import SemAcesso from "./componentes/SemAcesso";
import SemDiaAberto from "./componentes/SemDiaAberto";
import AbrirDia from "./componentes/AbrirDia";
import TelaFuncionario from "./componentes/TelaFuncionario";
import TelaDono from "./componentes/TelaDono";
import FechamentoDia from "./componentes/FechamentoDia";
import ResumoDia from "./componentes/ResumoDia";
import CorrigirData from "./componentes/CorrigirData";
import DiasFechados from "./componentes/DiasFechados";
import TabelaMateriais from "./componentes/TabelaMateriais";
import Backup from "./componentes/Backup";
import ColetaShopping from "./componentes/ColetaShopping";
import Contatos from "./componentes/Contatos";
import Usuarios from "./componentes/Usuarios";
import MigracaoDados from "./componentes/MigracaoDados";
import AvisoSemInternet from "./componentes/AvisoSemInternet";
import FormCompra from "./componentes/FormCompra";
import FormVenda from "./componentes/FormVenda";
import FormOutras from "./componentes/FormOutras";

const tabelaMateriaisInicial = () => ({
  version: 1,
  atualizadaEm: null,
  materiais: MATERIAIS_PADRAO,
});

const tabelaShoppingInicial = () => ({
  version: 1,
  atualizadaEm: null,
  materiais: MATERIAIS_PADRAO.map((m) => ({ nome: m.nome, precoPorKgCentavos: 0 })),
});

function TelaCarregando({ texto = "Carregando…" }) {
  return (
    <main className="app-main tela-carregando">
      <div className="login-logo">♻️</div>
      <p className="dica">{texto}</p>
    </main>
  );
}

export default function App() {
  // Sessão do Firebase Auth: undefined = ainda verificando, null = deslogado.
  const [sessao, setSessao] = useState(undefined);
  // Cadastro usuarios/{uid}: undefined = carregando, null = sem acesso liberado.
  const [usuario, setUsuario] = useState(undefined);
  // Modo escolhido pelo admin: null | "funcionario" | "dono".
  const [modo, setModo] = useState(null);
  // meta/geral: undefined = ainda sem snapshot, senão { diaAberto, fundoProximoDia, indiceDias }.
  const [meta, setMeta] = useState(undefined);
  const [dia, setDia] = useState(null); // dia aberto, já recalculado pelo repositório
  const [diaPronto, setDiaPronto] = useState(false); // snapshot do dia chegou?
  const [diasFechados, setDiasFechados] = useState(null); // null = carregando
  const [materiais, setMateriais] = useState(tabelaMateriaisInicial);
  // Coleta do shopping: separada do caixa (tabela e mês próprios).
  const [tabelaShopping, setTabelaShopping] = useState(tabelaShoppingInicial);
  const [mesShoppingKey, setMesShoppingKey] = useState(() => mesAtualISO());
  const [mesBruto, setMesBruto] = useState(() => novoMes(mesAtualISO()));
  // Contatos (catadores/clientes): só o gestor cadastra, mas os dois perfis
  // podem escolher um nome cadastrado na compra e na venda.
  const [contatos, setContatos] = useState([]);
  const [overlay, setOverlay] = useState(null); // 'abrirDia'|'fechamento'|'resumo'|'editar'|'diasFechados'|'materiais'|'backup'|'shopping'|'contatos'|'usuarios'|'sair'|null
  const [resumoDe, setResumoDe] = useState(null); // dia exibido no overlay 'resumo'
  const [editando, setEditando] = useState(null); // movimentação do dia aberto em edição
  // Contagem do último fechamento para pré-preencher a abertura (undefined = buscando).
  const [ultimaFechada, setUltimaFechada] = useState(undefined);
  // Dia recém-fechado, realçado na lista de dias fechados.
  const [destaqueDia, setDestaqueDia] = useState(null);
  // Correção de data: { dia, voltarPara } — de onde a tela de correção foi aberta.
  const [corrigindo, setCorrigindo] = useState(null);
  // Dados do app antigo (localStorage) ainda não migrados neste aparelho.
  const [migracao, setMigracao] = useState(() => (temDadosAntigos() ? resumoDadosAntigos() : null));
  const [erro, setErro] = useState("");

  // Perfil de uso: comum só usa o funcionário; o admin entra direto no gestor
  // e pode alternar para o modo funcionário.
  const perfil = usuario ? (usuario.papel === "admin" ? modo || "dono" : "funcionario") : null;
  const nome = usuario?.nome || usuario?.email || "";
  const uid = usuario?.uid || null;
  const diaAbertoISO = meta?.diaAberto || null;
  const datasOcupadas = useMemo(() => meta?.indiceDias || [], [meta]);
  const ultimaDataFechada = useMemo(() => {
    if (!datasOcupadas.length) return null;
    return [...datasOcupadas].sort()[datasOcupadas.length - 1];
  }, [datasOcupadas]);
  // Sugestão de abertura: próximo dia útil depois do último fechamento (o gestor
  // ajusta feriado/recesso na tela). A grade vem do último fechamento, ou do
  // fundo antigo (sem data) que ainda estiver no meta.
  const fundoLegado = meta?.fundoProximoDia || null;
  const dataSugerida = sugerirDataDoFundo({
    ultimaDataFechada,
    hoje: hojeISO(),
    datasOcupadas,
  });
  const quebraSugerida = ultimaFechada?.quebra || fundoLegado?.quebra || null;
  const origemData = ultimaFechada?.data || fundoLegado?.origemData || null;

  const mesShopping = useMemo(
    () => recalcularMes(mesBruto, tabelaShopping.materiais),
    [mesBruto, tabelaShopping],
  );
  const listaContatos = useMemo(() => contatosOrdenados(contatos), [contatos]);

  function aoFalhar(erroBanco) {
    console.error("Erro no banco:", erroBanco);
    setErro("Não deu para falar com o banco de dados. Confira a internet e tente de novo.");
  }

  // Pede ao navegador para não apagar o cache offline (índice do Firestore).
  useEffect(() => {
    if (navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  // Sessão do Auth.
  useEffect(() => observarSessao(setSessao), []);

  // Cadastro (nome/papel). Sem documento = sem acesso ao caixa.
  useEffect(() => {
    setUsuario(undefined);
    if (!sessao) {
      setModo(null);
      setOverlay(null);
      return undefined;
    }
    return observarMeuUsuario(sessao.uid, setUsuario, (erroUsuario) => {
      console.error("Não deu para ler o cadastro:", erroUsuario);
      setUsuario(null);
    });
  }, [sessao]);

  // Admin com acesso liberado cria meta/geral se ainda não existir: é o
  // documento que diz qual dia está aberto (funcionário não pode criá-lo).
  useEffect(() => {
    if (uid && usuario?.papel === "admin") {
      dados.garantirMeta().catch((erroMeta) => console.error("meta:", erroMeta));
    }
  }, [uid, usuario?.papel]);

  // Dados compartilhados que a tela inteira usa (tabelas, contatos, meta).
  useEffect(() => {
    if (!uid) {
      setMeta(undefined);
      return undefined;
    }
    const parar = [
      dados.assinarMeta(setMeta, aoFalhar),
      dados.assinarTabelaMateriais(setMateriais, aoFalhar),
      dados.assinarTabelaShopping(setTabelaShopping, aoFalhar),
      dados.assinarContatos(setContatos, aoFalhar),
    ];
    return () => parar.forEach((cancelar) => cancelar && cancelar());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid]);

  // Dia aberto: acompanha dias/{meta.diaAberto}. Se outro aparelho fechar o dia,
  // meta.diaAberto vira null e esta tela volta sozinha para "abrir o dia".
  useEffect(() => {
    if (!uid || meta === undefined) return undefined;
    if (!diaAbertoISO) {
      setDia(null);
      setDiaPronto(false);
      return undefined;
    }
    setDiaPronto(false);
    return dados.assinarDia(
      diaAbertoISO,
      (novoDiaDoc) => {
        setDia(novoDiaDoc);
        setDiaPronto(true);
      },
      (erroDia) => {
        console.error("Não deu para ler o dia:", erroDia);
        setDiaPronto(true);
      },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, diaAbertoISO]);

  // Mês do shopping (a tela troca de mês e a assinatura acompanha).
  useEffect(() => {
    if (!uid) return undefined;
    return dados.assinarMesColeta(mesShoppingKey, setMesBruto, aoFalhar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, mesShoppingKey]);

  // Contagem física do último fechamento: só serve para pré-preencher a abertura.
  useEffect(() => {
    if (!uid || meta === undefined) return undefined;
    if (perfil !== "dono" || meta.diaAberto) {
      setUltimaFechada(null);
      return undefined;
    }
    let ativo = true;
    dados
      .ultimaContagemFechada()
      .then((resultado) => {
        if (ativo) setUltimaFechada(resultado);
      })
      .catch(aoFalhar);
    return () => {
      ativo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uid, perfil, meta]);

  // ------------------------------------------------------------ ações do dia

  // A data vem da tela de abertura (confirmada pelo gestor), nunca do relógio.
  // O erro sobe para a tela: é ela que mostra "já existe um dia com essa data".
  async function abrirDiaNovo(dataISO, caixaInicialCentavos, quebraInicial) {
    const novo = novoDia(dataISO, caixaInicialCentavos, "dono", quebraInicial);
    novo.abertoPor = nome;
    await dados.abrirDia(novo);
    setOverlay(null);
  }

  function adicionarCompra({ pessoa, itens }) {
    if (!dia) return;
    // Preço fotocopiado por item a partir da tabela atual (fallback: o que o form já trouxe).
    const comPreco = itens.map((i) => {
      const mat = materiais.materiais.find((m) => m.nome === i.material);
      return { ...i, precoPorKgCentavos: mat ? mat.precoPorKgCentavos : i.precoPorKgCentavos };
    });
    const m = criarCompra({ pessoa, itens: comPreco, registradoPor: nome, data: dia.data });
    dados.adicionarMovimentacao(dia.data, m).catch(aoFalhar);
  }

  function adicionarVenda({ pessoa, itens, ajusteTotalCentavos }) {
    if (!dia) return;
    const v = criarVenda({ pessoa, itens, ajusteTotalCentavos, registradoPor: nome, data: dia.data });
    dados.adicionarMovimentacao(dia.data, v).catch(aoFalhar);
  }

  function adicionarOutra({ direcao, descricao, valorCentavos }) {
    if (!dia) return;
    const o = criarOutra({ direcao, descricao, valorCentavos, registradoPor: nome, data: dia.data });
    dados.adicionarMovimentacao(dia.data, o).catch(aoFalhar);
  }

  function excluirMovimentacao(id) {
    if (!dia) return;
    dados.removerMovimentacao(dia.data, id).catch(aoFalhar);
  }

  // Edição só no dia aberto (dia fechado é somente leitura). A movimentação
  // original é guardada enquanto o formulário está aberto.
  function iniciarEdicao(m) {
    setEditando(m);
    setOverlay("editar");
  }

  function salvarEdicao(novosDados) {
    if (!dia || !editando) return;
    const atualizada = atualizarMovimentacao(editando, novosDados, nome);
    dados.substituirMovimentacao(dia.data, atualizada).catch(aoFalhar);
    setEditando(null);
    setOverlay(null);
  }

  function fecharEdicao() {
    setEditando(null);
    setOverlay(null);
  }

  // Pós-fechamento: a tela vai direto para os dias fechados, com o dia
  // recém-fechado realçado. A lista só carrega depois que o fechamento gravar
  // (offline o lote entra no cache na hora, então isso não trava).
  function confirmarFechamento(quebra) {
    if (!dia) return;
    setDestaqueDia(dia.data);
    setDiasFechados(null);
    setOverlay("diasFechados");
    dados
      .fecharDia(dia, quebra, nome)
      .then(() => dados.carregarDiasFechados())
      .then(setDiasFechados)
      .catch((erroFechamento) => {
        aoFalhar(erroFechamento);
        setDiasFechados([]);
      });
  }

  function abrirDiasFechados() {
    setDestaqueDia(null);
    setDiasFechados(null);
    setOverlay("diasFechados");
    dados
      .carregarDiasFechados()
      .then(setDiasFechados)
      .catch((erroDias) => {
        aoFalhar(erroDias);
        setDiasFechados([]);
      });
  }

  // Correção da data: o dia inteiro muda de data. O repositório confere a data
  // de destino no servidor antes de gravar (erro sobe para a tela de correção).
  // Dia aberto: o snapshot do meta troca diaAberto e esta tela acompanha sozinha.
  // Dia fechado: volta para o resumo já na data nova e atualiza a lista atrás.
  async function corrigirData(novaData) {
    if (!corrigindo) return;
    const alvo = corrigindo.dia;
    await dados.corrigirDataDoDia({ dia: alvo, paraData: novaData, indiceDias: datasOcupadas });
    setCorrigindo(null);
    if (alvo.status === "aberto") {
      setOverlay(null);
      return;
    }
    const movido = await dados.carregarDia(novaData);
    setResumoDe(movido);
    setOverlay("resumo");
    dados.carregarDiasFechados().then(setDiasFechados).catch(aoFalhar);
  }

  function voltarDaCorrecao() {
    setOverlay(corrigindo?.voltarPara || null);
    setCorrigindo(null);
  }

  async function verResumoDeDia(data) {
    try {
      const d = await dados.carregarDia(data);
      if (d) {
        setResumoDe(d);
        setOverlay("resumo");
      }
    } catch (erroResumo) {
      aoFalhar(erroResumo);
    }
  }

  function salvarMateriais(lista) {
    dados.salvarMateriais(lista).catch(aoFalhar);
    setOverlay(null);
  }

  // ---- Coleta do shopping ----
  // Ao abrir, volta para o mês atual (o mês pode ter virado desde o último uso).
  function abrirShopping() {
    const mes = mesAtualISO();
    if (mes !== mesShoppingKey) {
      setMesBruto(novoMes(mes));
      setMesShoppingKey(mes);
    }
    setOverlay("shopping");
  }

  function mudarMesShopping(mes) {
    if (mes !== mesShoppingKey) {
      setMesBruto(novoMes(mes));
      setMesShoppingKey(mes);
    }
  }

  function registrarColetas(itens) {
    const novas = criarColetas(itens, nome);
    dados.adicionarColetas(mesShoppingKey, novas).catch(aoFalhar);
  }

  function excluirColeta(id) {
    dados.removerColeta(mesShoppingKey, id).catch(aoFalhar);
  }

  function fecharMesShopping() {
    dados.fecharMesColeta(mesShopping, nome, tabelaShopping.materiais).catch(aoFalhar);
  }

  function salvarPrecosShopping(lista) {
    // Mês aberto mostra previsão com os preços atuais; mês fechado usa os congela­dos.
    dados.salvarTabelaShopping(lista).catch(aoFalhar);
  }

  // ---- Contatos ----
  function salvarListaContatos(lista) {
    dados.salvarContatos(comIdsUnicos(lista)).catch(aoFalhar);
    setOverlay(null);
  }

  // ---- Conta ----
  function sairDaConta() {
    setOverlay(null);
    setModo(null);
    sairConta().catch((erroSair) => console.error("Sair:", erroSair));
  }

  // ---- Roteamento ----
  if (sessao === undefined) return <TelaCarregando />;
  if (!sessao) return <Login />;
  if (usuario === undefined) return <TelaCarregando />;
  if (!usuario) return <SemAcesso email={sessao.email} onSair={sairDaConta} />;
  // Só o gestor pode subir os dados antigos do aparelho para o caixa compartilhado.
  if (migracao && usuario.papel === "admin") {
    return <MigracaoDados resumo={migracao} onPronto={() => setMigracao(null)} />;
  }
  if (meta === undefined) return <TelaCarregando />;
  if (meta.diaAberto && !diaPronto) return <TelaCarregando />;

  const ehAdmin = usuario.papel === "admin";
  const diaAberto = meta.diaAberto ? dia : null;
  // Sem dia aberto, o admin cai no painel de gerenciamento mesmo que estivesse
  // no modo funcionário — é dali que o dia se abre.
  const perfilNaTela = !diaAberto && ehAdmin ? "dono" : perfil;

  // No dia de hoje os dois perfis editam/excluem (sempre com confirmação);
  // dia fechado é somente leitura.
  const tela = diaAberto ? (
    perfil === "dono" ? (
      <TelaDono
        dia={diaAberto}
        materiais={materiais}
        contatos={listaContatos}
        onCompra={adicionarCompra}
        onVenda={adicionarVenda}
        onOutra={adicionarOutra}
        onEditar={iniciarEdicao}
        onExcluir={excluirMovimentacao}
        onAbrirFechamento={() => setOverlay("fechamento")}
        onAbrirResumo={() => {
          setResumoDe(diaAberto);
          setOverlay("resumo");
        }}
        onAbrirDiasFechados={abrirDiasFechados}
        onAbrirMateriais={() => setOverlay("materiais")}
        onAbrirBackup={() => setOverlay("backup")}
        onAbrirShopping={abrirShopping}
        onAbrirContatos={() => setOverlay("contatos")}
        onAbrirUsuarios={() => setOverlay("usuarios")}
        onModoFuncionario={() => setModo("funcionario")}
      />
    ) : (
      <TelaFuncionario
        dia={diaAberto}
        materiais={materiais}
        contatos={listaContatos}
        onCompra={adicionarCompra}
        onVenda={adicionarVenda}
        onOutra={adicionarOutra}
        onEditar={iniciarEdicao}
        onExcluir={excluirMovimentacao}
        onModoGestor={ehAdmin ? () => setModo("dono") : undefined}
      />
    )
  ) : perfilNaTela === "dono" ? (
    <TelaDono
      dia={null}
      materiais={materiais}
      onAbrirDia={() => setOverlay("abrirDia")}
      onAbrirMateriais={() => setOverlay("materiais")}
      onAbrirShopping={abrirShopping}
      onAbrirContatos={() => setOverlay("contatos")}
      onAbrirUsuarios={() => setOverlay("usuarios")}
      onAbrirDiasFechados={abrirDiasFechados}
      onAbrirBackup={() => setOverlay("backup")}
    />
  ) : (
    <SemDiaAberto />
  );

  return (
    <div className="app">
      <AvisoSemInternet />
      <header className="app-header">
        <div className="app-header-info">
          <div className="app-header-data">
            {diaAberto && perfilNaTela === "dono" ? (
              // O gestor toca na data para corrigir o dia (feriado/recesso).
              <button
                className="btn-data"
                onClick={() => {
                  setCorrigindo({ dia: diaAberto, voltarPara: null });
                  setOverlay("corrigirData");
                }}
              >
                {formatarData(diaAberto.data)} <span aria-hidden="true">✏️</span>
              </button>
            ) : diaAberto ? (
              formatarData(diaAberto.data)
            ) : (
              "Sem dia aberto"
            )}
          </div>
          <div className="app-header-perfil">
            {nome ? `${nome} · ` : ""}
            {rotuloPerfil(perfilNaTela)}
          </div>
        </div>
        <button className="btn-trocar" onClick={() => setOverlay("sair")}>
          Sair
        </button>
      </header>

      <main className="app-main">
        {erro && <p className="aviso-erro">{erro}</p>}
        {diaAberto && (
          <div className="saldo">
            <div className="saldo-rotulo">SALDO ESPERADO</div>
            <div className="saldo-valor">{centavosParaReal(diaAberto.saldoEsperadoCentavos)}</div>
            <p className="saldo-dica">O dinheiro que deveria estar na bolsa neste momento.</p>
          </div>
        )}
        {tela}
      </main>

      {overlay === "sair" && (
        <div className="overlay">
          <div className="overlay-header">
            <button className="btn-voltar" onClick={() => setOverlay(null)}>
              ← Voltar
            </button>
            <p className="overlay-titulo">Sair da conta?</p>
          </div>
          <div className="overlay-corpo">
            <p className="dica">Para entrar de novo neste aparelho vai precisar de internet.</p>
            <button className="btn btn-danger" onClick={sairDaConta}>
              ✕ SAIR DA CONTA
            </button>
            <button className="btn btn-ghost" onClick={() => setOverlay(null)}>
              CANCELAR
            </button>
          </div>
        </div>
      )}
      {overlay === "abrirDia" && (
        <AbrirDia
          // Quando a contagem do último fechamento chega, a tela remonta com a
          // data e a grade sugeridas.
          key={ultimaFechada === undefined ? "buscando" : "pronto"}
          dataSugerida={dataSugerida}
          quebraSugerida={quebraSugerida}
          origemData={origemData}
          datasOcupadas={datasOcupadas}
          onAbrir={abrirDiaNovo}
          onVoltar={() => setOverlay(null)}
        />
      )}
      {overlay === "fechamento" && diaAberto && (
        <FechamentoDia dia={diaAberto} onFechar={confirmarFechamento} onVoltar={() => setOverlay(null)} />
      )}
      {overlay === "resumo" && resumoDe && (
        <ResumoDia
          dia={resumoDe}
          onVoltar={() => setOverlay(null)}
          onCorrigirData={
            perfilNaTela === "dono" && resumoDe.status === "fechado"
              ? () => {
                  setCorrigindo({ dia: resumoDe, voltarPara: "resumo" });
                  setOverlay("corrigirData");
                }
              : undefined
          }
        />
      )}
      {overlay === "corrigirData" && corrigindo && (
        <CorrigirData
          key={corrigindo.dia.data}
          dia={corrigindo.dia}
          datasOcupadas={datasOcupadas}
          onCorrigir={corrigirData}
          onVoltar={voltarDaCorrecao}
        />
      )}
      {overlay === "editar" && editando && (
        <div className="overlay">
          <div className="overlay-header">
            <button className="btn-voltar" onClick={fecharEdicao}>
              ← Voltar
            </button>
            <p className="overlay-titulo">
              {editando.tipo === "compra"
                ? "Editar compra"
                : editando.tipo === "venda"
                  ? "Editar venda"
                  : "Editar movimentação"}
            </p>
          </div>
          <div className="overlay-corpo">
            {editando.tipo === "compra" && (
              <FormCompra
                materiais={materiais.materiais}
                contatos={listaContatos}
                inicial={editando}
                modoEdicao
                onCompra={salvarEdicao}
              />
            )}
            {editando.tipo === "venda" && (
              <FormVenda
                materiais={materiais.materiais}
                contatos={listaContatos}
                inicial={editando}
                modoEdicao
                onVenda={salvarEdicao}
              />
            )}
            {editando.tipo === "outra" && <FormOutras inicial={editando} modoEdicao onOutra={salvarEdicao} />}
          </div>
        </div>
      )}
      {overlay === "diasFechados" && diasFechados === null && (
        <div className="overlay">
          <div className="overlay-header">
            <button className="btn-voltar" onClick={() => setOverlay(null)}>
              ← Voltar
            </button>
            <p className="overlay-titulo">Dias fechados</p>
          </div>
          <div className="overlay-corpo">
            <p className="dica">Buscando os dias fechados…</p>
          </div>
        </div>
      )}
      {overlay === "diasFechados" && diasFechados !== null && (
        <DiasFechados
          dias={diasFechados}
          destaque={destaqueDia}
          onAbrir={verResumoDeDia}
          onVoltar={() => setOverlay(null)}
        />
      )}
      {overlay === "materiais" && (
        <TabelaMateriais tabela={materiais} onSalvar={salvarMateriais} onVoltar={() => setOverlay(null)} />
      )}
      {overlay === "backup" && <Backup onVoltar={() => setOverlay(null)} />}
      {overlay === "contatos" && (
        <Contatos contatos={listaContatos} onSalvar={salvarListaContatos} onVoltar={() => setOverlay(null)} />
      )}
      {overlay === "usuarios" && <Usuarios meuUid={uid} onVoltar={() => setOverlay(null)} />}
      {overlay === "shopping" && (
        <ColetaShopping
          mes={mesShopping}
          tabela={tabelaShopping}
          onMudarMes={mudarMesShopping}
          onRegistrar={registrarColetas}
          onExcluir={excluirColeta}
          onFechar={fecharMesShopping}
          onSalvarPrecos={salvarPrecosShopping}
          onVoltar={() => setOverlay(null)}
        />
      )}
    </div>
  );
}

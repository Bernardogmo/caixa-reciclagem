// Testa firestore.rules no emulador, usando o repositório de verdade do app.
// Nunca toca no banco real: o projeto "demo-" só existe no emulador.
// Rodar (precisa de Java 21 no PATH): npm run test:regras
import { build } from "esbuild";
import { rmSync } from "node:fs";
import { deleteApp, initializeApp } from "firebase/app";
import {
  connectFirestoreEmulator, deleteField, doc, FieldPath, getDoc, getFirestore,
  setDoc, setLogLevel, updateDoc, writeBatch,
} from "firebase/firestore";

setLogLevel("silent");
if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("Rode pelo emulador: npm run test:regras");
const [host, porta] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const PROJETO = "demo-caixa";

// repositorio.js com o ./firebase trocado por um que aponta para o emulador.
const SAIDA = new URL("./.regras.tmp.mjs", import.meta.url);
await build({
  stdin: {
    contents: 'export * as repo from "./src/repositorio"; export * as dia from "./src/dia"; export { usarBanco } from "./firebase-teste";',
    resolveDir: process.cwd(),
  },
  bundle: true, format: "esm", platform: "node", external: ["firebase/*"],
  outfile: decodeURIComponent(SAIDA.pathname.replace(/^\/(\w:)/, "$1")),
  plugins: [{
    name: "firebase-teste",
    setup(b) {
      b.onResolve({ filter: /^\.\/firebase(-teste)?$/ }, () => ({ path: "teste", namespace: "t" }));
      b.onLoad({ filter: /.*/, namespace: "t" }, () => ({
        contents: "export let db; export function usarBanco(x) { db = x; }",
      }));
    },
  }],
});
const { repo, dia: d, usarBanco } = await import(SAIDA);
rmSync(SAIDA);

const apps = [];
function banco(uid) {
  const app = initializeApp({ projectId: PROJETO, apiKey: "x" }, uid || "anonimo");
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, host, Number(porta), uid ? { mockUserToken: uid === "owner" ? "owner" : { sub: uid } } : {});
  return db;
}
const raiz = banco("owner"); // ignora as regras: só prepara os dados
const maria = banco("maria");
const gestor = banco("gestor");
const semCadastro = banco("estranho");
const anonimo = banco(null);

let falhas = 0;
let total = 0;
async function verifica(nome, esperado, acao) {
  total += 1;
  let obtido = "aceita";
  let detalhe = "";
  try { await acao(); } catch (e) {
    obtido = e.code === "permission-denied" ? "nega" : "erro";
    detalhe = ` ${e.code || ""} ${e.message}`;
  }
  const ok = obtido === esperado;
  if (!ok) falhas += 1;
  console.log(`${ok ? "ok   " : "FALHA"} ${esperado.padEnd(6)} ${nome}${ok ? "" : ` -> ${obtido}${detalhe}`}`);
}
function confere(nome, cond) {
  total += 1;
  if (!cond) falhas += 1;
  console.log(`${cond ? "ok   " : "FALHA"} confere ${nome}`);
}
const aceita = (nome, db, acao) => verifica(nome, "aceita", () => { usarBanco(db); return acao(); });
const nega = (nome, db, acao) => verifica(nome, "nega", () => { usarBanco(db); return acao(); });

const somaDias = (n) => {
  const x = new Date(Date.now() + n * 86400000);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
};
const HOJE = d.hojeISO();
const FECHADO = somaDias(-1);
const refDia = (db, data = HOJE) => doc(db, "dias", data);
const refMeta = (db) => doc(db, "meta", "geral");
const campo = (id, ...resto) => new FieldPath("movimentacoes", id, ...resto);
const item = { material: "PET", pesoKg: 10, precoPorKgCentavos: 150 };
const compra = (por = "Maria") => d.criarCompra({ pessoa: "", itens: [item], registradoPor: por, data: HOJE });
const venda = (por = "Maria") => d.criarVenda({
  pessoa: "Recicle", itens: [{ material: "PET", quantidade: "", valorCentavos: 5000 }],
  ajusteTotalCentavos: -100, registradoPor: por, data: HOJE,
});
const outra = (extra = {}) => ({
  ...d.criarOutra({ direcao: "saida", descricao: "frete", valorCentavos: 2000, registradoPor: "Maria", data: HOJE }), ...extra,
});
const abertura = (data = HOJE, extra = {}) =>
  ({ ...d.novoDia(data, 10000, "funcionario", d.quebraVazia()), abertoPor: "Maria", ...extra });

// ---------------------------------------------------------------- preparo
await setDoc(doc(raiz, "usuarios", "maria"), { nome: "Maria", email: "maria@example.com", papel: "comum" });
await setDoc(doc(raiz, "usuarios", "gestor"), { nome: "Gestor", email: "gestor@example.com", papel: "admin" });
await setDoc(refMeta(raiz), { version: 1, fundoProximoDia: { quebra: d.quebraVazia() } });
const antiga = venda();
await setDoc(refDia(raiz, FECHADO), {
  version: 1, data: FECHADO, status: "fechado", caixaInicialCentavos: 0,
  quebraDeCaixa: d.quebraVazia(), movimentacoes: { [antiga.id]: antiga },
});

console.log("\n# Quem entra");
await nega("sem login lê o caixa", anonimo, () => getDoc(refMeta(anonimo)));
await nega("conta sem cadastro lê o caixa", semCadastro, () => getDoc(refMeta(semCadastro)));
await nega("conta sem cadastro cria o próprio cadastro", semCadastro, () =>
  setDoc(doc(semCadastro, "usuarios", "estranho"), { nome: "X", papel: "admin" }));
await nega("funcionário vira gestor", maria, () => updateDoc(doc(maria, "usuarios", "maria"), { papel: "admin" }));

console.log("\n# Abertura do dia");
await nega("funcionário define o fundo do próximo dia", maria, () =>
  repo.definirFundoProximoDia({ quebra: d.quebraVazia(), origemData: FECHADO, definidoPor: "Maria" }));
await nega("funcionário apaga o fundo sem abrir o dia", maria, () => updateDoc(refMeta(maria), { fundoProximoDia: null }));
await nega("aponta para dia fechado", maria, () => updateDoc(refMeta(maria), { diaAberto: FECHADO, fundoProximoDia: null }));
await nega("abre em nome de outro", maria, () => repo.abrirDia(abertura(HOJE, { abertoPor: "Gestor" })));
await nega("abre data antiga", maria, () => repo.abrirDia(abertura("2020-01-10")));
await nega("abre data futura", maria, () => repo.abrirDia(abertura(somaDias(5))));
await nega("abre com caixa inicial negativo", maria, () => repo.abrirDia(abertura(HOJE, { caixaInicialCentavos: -1 })));
await nega("cria dia já fechado", maria, () => setDoc(refDia(maria), { ...abertura(), status: "fechado" }));
await nega("cria dia já com lançamentos", maria, () => setDoc(refDia(maria), { ...abertura(), movimentacoes: { x: { id: "x" } } }));
await aceita("funcionário abre o dia de hoje", maria, () => repo.abrirDia(abertura()));
await nega("funcionário tira o dia aberto", maria, () => updateDoc(refMeta(maria), { diaAberto: null }));

console.log("\n# Lançar");
const c1 = compra(); const v1 = venda(); const o1 = outra(); const doGestor = venda("Gestor");
await aceita("compra", maria, () => repo.adicionarMovimentacao(HOJE, c1));
await aceita("venda com ajuste", maria, () => repo.adicionarMovimentacao(HOJE, v1));
await aceita("outra", maria, () => repo.adicionarMovimentacao(HOJE, o1));
await aceita("gestor lança", gestor, () => repo.adicionarMovimentacao(HOJE, doGestor));
const em = (nome, mov) => nega(nome, maria, () => repo.adicionarMovimentacao(HOJE, mov));
await em("em nome de outro", compra("Gestor"));
await em("valor negativo", outra({ valorCentavos: -5 }));
await em("valor quebrado", outra({ valorCentavos: 1.5 }));
await em("valor em texto", outra({ valorCentavos: "100" }));
await em("tipo inventado", outra({ tipo: "x" }));
await em("campo a mais", outra({ lixo: 1 }));
await em("já marcado como excluído", outra({ excluidoEm: "x", excluidoPor: "Maria" }));
await nega("chave diferente do id", maria, () => updateDoc(refDia(maria), campo("outro"), outra()));
await nega("dois de uma vez", maria, () => {
  const a = outra(); const b = outra();
  return updateDoc(refDia(maria), campo(a.id), a, campo(b.id), b);
});
await nega("lança e altera outro junto", maria, () => {
  const a = outra();
  return updateDoc(refDia(maria), campo(a.id), a, campo(v1.id, "totalCentavos"), 1);
});

console.log("\n# Editar");
const editada = d.atualizarMovimentacao(v1, { pessoa: "", itens: [{ material: "PET", valorCentavos: 6000 }] }, "Maria");
await aceita("a própria venda", maria, () => repo.substituirMovimentacao(HOJE, editada));
await aceita("a compra", maria, () => repo.substituirMovimentacao(HOJE, d.atualizarMovimentacao(c1, { pessoa: "Zé", itens: [item] }, "Maria")));
await aceita("lançamento do gestor, com o próprio nome", maria, () =>
  repo.substituirMovimentacao(HOJE, d.atualizarMovimentacao(doGestor, { pessoa: "", itens: doGestor.itens }, "Maria")));
await nega("assinando como outro", maria, () =>
  repo.substituirMovimentacao(HOJE, d.atualizarMovimentacao(o1, { direcao: "saida", descricao: "x", valorCentavos: 1 }, "Gestor")));
await nega("sem registrar a alteração", maria, () => repo.substituirMovimentacao(HOJE, { ...o1, valorCentavos: 1 }));
await nega("trocando quem registrou", maria, () =>
  repo.substituirMovimentacao(HOJE, { ...editada, registradoPor: "Gestor", alteradoEm: "agora" }));

console.log("\n# Excluir");
await nega("apagar de vez", maria, () => updateDoc(refDia(maria), campo(v1.id), deleteField(), "ultimaMov", v1.id));
await nega("esvaziar os lançamentos", maria, () => updateDoc(refDia(maria), { movimentacoes: {} }));
await nega("excluir em nome de outro", maria, () => repo.excluirMovimentacao(HOJE, v1.id, "Gestor"));
await aceita("excluir marcando", maria, () => repo.excluirMovimentacao(HOJE, v1.id, "Maria"));
await nega("desfazer a exclusão", maria, () => repo.substituirMovimentacao(HOJE, { ...editada, alteradoEm: "depois" }));
await nega("mudar quem excluiu", maria, () => repo.excluirMovimentacao(HOJE, v1.id, "Maria"));

usarBanco(maria);
const hoje = await repo.carregarDia(HOJE);
confere("excluída sai da lista", !hoje.movimentacoes.some((m) => m.id === v1.id) && hoje.movimentacoes.length === 3);
confere("excluída aparece com nome e hora", hoje.excluidas.length === 1 && hoje.excluidas[0].excluidoPor === "Maria" && Boolean(hoje.excluidas[0].excluidoEm));
confere("excluída não conta no saldo", hoje.saldoEsperadoCentavos === 10000 - 1500 - 2000 + 5000);

console.log("\n# Dia fechado");
await nega("funcionário fecha o dia", maria, () => repo.fecharDia(hoje, d.quebraVazia(), "Maria"));
await nega("funcionário edita", maria, () =>
  repo.substituirMovimentacao(FECHADO, d.atualizarMovimentacao(antiga, { pessoa: "", itens: antiga.itens }, "Maria")));
await nega("funcionário exclui", maria, () => repo.excluirMovimentacao(FECHADO, antiga.id, "Maria"));
await nega("funcionário corrige a contagem", maria, () => repo.corrigirContagemFechamento(FECHADO, d.quebraVazia(), "Maria"));
await nega("funcionário reabre", maria, () => updateDoc(refDia(maria, FECHADO), { status: "aberto" }));
await aceita("lançamento atrasado (offline) entra", maria, () => repo.adicionarMovimentacao(FECHADO, compra()));
await aceita("gestor exclui com correção", gestor, () => repo.excluirMovimentacao(FECHADO, antiga.id, "Gestor", { correcaoPor: "Gestor" }));
await aceita("gestor corrige a contagem", gestor, () => repo.corrigirContagemFechamento(FECHADO, d.quebraVazia(), "Gestor"));

console.log("\n# Ciclo do gestor");
await aceita("fecha o dia", gestor, () => repo.fecharDia(hoje, d.quebraVazia(), "Gestor"));
await aceita("define o fundo", gestor, () => repo.definirFundoProximoDia({ quebra: d.quebraVazia(), origemData: HOJE, definidoPor: "Gestor" }));
await nega("funcionário restaura backup", maria, async () => { const b = writeBatch(maria); b.delete(refDia(maria)); await b.commit(); });
await aceita("backup e restauração", gestor, async () => repo.gravarTudoBruto(await repo.lerTudoBruto()));
usarBanco(gestor);
const depois = await repo.carregarDia(HOJE);
confere("backup preserva os excluídos", depois.excluidas.length === 1 && depois.movimentacoes.length === 3);

console.log(`\n${total - falhas}/${total} verificações passaram.`);
await Promise.all(apps.map((a) => deleteApp(a)));
process.exit(falhas ? 1 : 0);

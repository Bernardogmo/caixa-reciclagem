// Datas do dia de caixa: sugestão do fundo e correção da data.
// Semana de referência: 13/11/2026 é sexta, 14 sábado, 15 domingo,
// 16 segunda, 17 terça, 18 quarta, 19 quinta, 20 sexta, 23 segunda.
import test from "node:test";
import assert from "node:assert/strict";
import {
  ehDiaUtil,
  proximoDiaUtil,
  somarDiasISO,
  sugerirDataDoFundo,
  validarCorrecaoData,
  validarDataDisponivel,
} from "../src/dia.js";

test("somarDiasISO anda no calendário local, inclusive virando mês e ano", () => {
  assert.equal(somarDiasISO("2026-11-16", 1), "2026-11-17");
  assert.equal(somarDiasISO("2026-11-30", 1), "2026-12-01");
  assert.equal(somarDiasISO("2026-12-31", 1), "2027-01-01");
  assert.equal(somarDiasISO("2026-11-16", -1), "2026-11-15");
  assert.equal(somarDiasISO("2026-11-16", 0), "2026-11-16");
});

test("ehDiaUtil considera segunda a sexta úteis e o fim de semana não", () => {
  assert.equal(ehDiaUtil("2026-11-13"), true); // sexta
  assert.equal(ehDiaUtil("2026-11-14"), false); // sábado
  assert.equal(ehDiaUtil("2026-11-15"), false); // domingo
  assert.equal(ehDiaUtil("2026-11-16"), true); // segunda
});

test("proximoDiaUtil: segunda → terça, sexta → segunda, sábado/domingo → segunda", () => {
  assert.equal(proximoDiaUtil("2026-11-16"), "2026-11-17");
  assert.equal(proximoDiaUtil("2026-11-20"), "2026-11-23");
  assert.equal(proximoDiaUtil("2026-11-21"), "2026-11-23");
  assert.equal(proximoDiaUtil("2026-11-22"), "2026-11-23");
});

test("sugerirDataDoFundo: sem dia fechado, sugere hoje quando é dia útil", () => {
  assert.equal(sugerirDataDoFundo({ hoje: "2026-11-19" }), "2026-11-19");
});

test("sugerirDataDoFundo: sem dia fechado, sugere o próximo dia útil do fim de semana", () => {
  assert.equal(sugerirDataDoFundo({ hoje: "2026-11-21" }), "2026-11-23");
  assert.equal(sugerirDataDoFundo({ hoje: "2026-11-22" }), "2026-11-23");
});

test("sugerirDataDoFundo: fechou sexta → segunda", () => {
  assert.equal(
    sugerirDataDoFundo({ ultimaDataFechada: "2026-11-20", hoje: "2026-11-20" }),
    "2026-11-23",
  );
});

test("sugerirDataDoFundo: fechou segunda → terça", () => {
  assert.equal(
    sugerirDataDoFundo({ ultimaDataFechada: "2026-11-16", hoje: "2026-11-16" }),
    "2026-11-17",
  );
});

test("sugerirDataDoFundo: nunca sugere data no passado", () => {
  assert.equal(
    sugerirDataDoFundo({ ultimaDataFechada: "2026-11-13", hoje: "2026-11-18" }),
    "2026-11-18",
  );
});

test("sugerirDataDoFundo: pula datas já ocupadas (feriado digitado manualmente)", () => {
  assert.equal(
    sugerirDataDoFundo({
      ultimaDataFechada: "2026-11-16",
      hoje: "2026-11-17",
      datasOcupadas: ["2026-11-17"],
    }),
    "2026-11-18",
  );
});

test("sugerirDataDoFundo: pula fim de semana e data ocupada na sequência", () => {
  assert.equal(
    sugerirDataDoFundo({
      ultimaDataFechada: "2026-11-13",
      hoje: "2026-11-14",
      datasOcupadas: ["2026-11-16"],
    }),
    "2026-11-17",
  );
});

test("validarDataDisponivel recusa data vazia, inválida e ocupada", () => {
  assert.equal(validarDataDisponivel(""), "Escolha a data do dia.");
  assert.equal(validarDataDisponivel(null), "Escolha a data do dia.");
  assert.equal(validarDataDisponivel("2026-02-30"), "Data inválida.");
  assert.equal(validarDataDisponivel("30/11/2026"), "Data inválida.");
  assert.equal(validarDataDisponivel("2026-11-18", ["2026-11-18"]), "Já existe um dia com essa data.");
  assert.equal(validarDataDisponivel("2026-11-18", ["2026-11-17"]), null);
  // Passado é aceito: é o gestor quem decide.
  assert.equal(validarDataDisponivel("2026-01-05", []), null);
});

test("validarCorrecaoData recusa a própria data e data ocupada", () => {
  assert.equal(
    validarCorrecaoData({ dataAtual: "2026-11-18", novaData: "2026-11-18", datasOcupadas: [] }),
    "O dia já está nessa data.",
  );
  // Dia fechado: a própria data está no índice e não pode ser lida como "ocupada".
  assert.equal(
    validarCorrecaoData({
      dataAtual: "2026-11-18",
      novaData: "2026-11-18",
      datasOcupadas: ["2026-11-18"],
    }),
    "O dia já está nessa data.",
  );
  assert.equal(
    validarCorrecaoData({
      dataAtual: "2026-11-18",
      novaData: "2026-11-19",
      datasOcupadas: ["2026-11-19"],
    }),
    "Já existe um dia com essa data.",
  );
  assert.equal(
    validarCorrecaoData({ dataAtual: "2026-11-18", novaData: "2026-11-19", datasOcupadas: [] }),
    null,
  );
});

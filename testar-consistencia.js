
require("dotenv").config();

const assert = require("node:assert/strict");

const {
  normalizarRegistros,
  compararFontes,
  validarConsistencia,
  formatarRelatorioConsistencia
} = require("./consistencia");

// ========================================
// DADOS SIMULADOS
// ========================================

function criarSheetsSimulado() {

  return [
    {
      regiao: "Sul",
      meta: 106,
      realizado: 9
    },
    {
      regiao: "Nordeste",
      meta: 138,
      realizado: 6
    }
  ];
}

function criarMetabaseSimulado() {

  return [
    {
      regiao: "Sul",
      sum: 106,
      sum_2: 9
    },
    {
      regiao: "Nordeste",
      sum: 138,
      sum_2: 6
    }
  ];
}

// ========================================
// TESTE 1 - FONTES REAIS
// ========================================

async function testarFontesReais() {

  const relatorio =
    await validarConsistencia();

  console.table(relatorio.comparacoes);

  console.log(
    JSON.stringify(relatorio.totais, null, 2)
  );

  console.log(
    formatarRelatorioConsistencia(relatorio)
  );

  assert.equal(relatorio.sucesso, true);
  assert.equal(relatorio.consistente, true);
  assert.equal(relatorio.totalRegioes, 5);
  assert.equal(relatorio.totalDivergencias, 0);
  assert.equal(relatorio.taxaConsistencia, 100);

  assert.equal(
    relatorio.consolidadoSheetsConsistente,
    true
  );

  assert.equal(
    relatorio.validacaoContratos.valoresIguais,
    true
  );
}

// ========================================
// TESTE 2 - FONTES IDÊNTICAS
// ========================================

async function testarFontesIdenticas() {

  const relatorio = compararFontes(
    criarSheetsSimulado(),
    criarMetabaseSimulado()
  );

  assert.equal(relatorio.consistente, true);
  assert.equal(relatorio.totalConsistentes, 2);
  assert.equal(relatorio.taxaConsistencia, 100);

  console.table(relatorio.comparacoes);
}

// ========================================
// TESTE 3 - DIVERGÊNCIA DE META
// ========================================

async function testarDivergenciaMeta() {

  const sheets = criarSheetsSimulado();
  const metabase = criarMetabaseSimulado();

  metabase[0].sum = 120;

  const relatorio = compararFontes(
    sheets,
    metabase
  );

  assert.equal(relatorio.consistente, false);
  assert.equal(relatorio.totalDivergencias, 1);

  assert.equal(
    relatorio.divergencias[0].diferencaMeta,
    14
  );

  console.table(relatorio.divergencias);
}

// ========================================
// TESTE 4 - DIVERGÊNCIA DE REALIZADO
// ========================================

async function testarDivergenciaRealizado() {

  const sheets = criarSheetsSimulado();
  const metabase = criarMetabaseSimulado();

  metabase[1].sum_2 = 15;

  const relatorio = compararFontes(
    sheets,
    metabase
  );

  assert.equal(relatorio.consistente, false);
  assert.equal(relatorio.totalDivergencias, 1);

  assert.equal(
    relatorio.divergencias[0].diferencaRealizado,
    9
  );

  console.table(relatorio.divergencias);
}

// ========================================
// TESTE 5 - REGIÃO AUSENTE
// ========================================

async function testarRegiaoAusente() {

  const sheets = criarSheetsSimulado();
  const metabase = criarMetabaseSimulado();

  metabase.pop();

  const relatorio = compararFontes(
    sheets,
    metabase
  );

  assert.equal(relatorio.consistente, false);
  assert.equal(relatorio.totalDivergencias, 1);

  assert.equal(
    relatorio.divergencias[0].status,
    "REGIAO_AUSENTE"
  );

  assert.equal(
    relatorio.divergencias[0].fonteAusente,
    "metabase"
  );

  console.log(relatorio.divergencias);
}

// ========================================
// TESTE 6 - REGIÃO DUPLICADA
// ========================================

async function testarRegiaoDuplicada() {

  const sheets = criarSheetsSimulado();

  sheets.push({
    regiao: "Sul",
    meta: 50,
    realizado: 5
  });

  assert.throws(
    () => normalizarRegistros(sheets, "sheets"),
    /duplicada/
  );

  console.log(
    "Região duplicada rejeitada corretamente."
  );
}

// ========================================
// TESTE 7 - DADOS INVÁLIDOS
// ========================================

async function testarDadosInvalidos() {

  const valoresInvalidos = [
    null,
    undefined,
    "",
    " ",
    "abc",
    -10,
    10.5,
    NaN,
    Infinity,
    true
  ];

  for (const valor of valoresInvalidos) {

    const sheets = criarSheetsSimulado();

    sheets[0].meta = valor;

    assert.throws(
      () => normalizarRegistros(sheets, "sheets"),
      /inválido/
    );
  }

  assert.throws(
    () => compararFontes([], []),
    /vazias/
  );

  console.log(
    "Dados inválidos rejeitados corretamente."
  );
}

// ========================================
// TESTE 8 - NORMALIZAÇÃO DE REGIÕES
// ========================================

async function testarNormalizacaoRegioes() {

  const sheets = criarSheetsSimulado();
  const metabase = criarMetabaseSimulado();

  metabase[0].regiao = "  SUL  ";
  metabase[1].regiao = "nordeste";

  const relatorio = compararFontes(
    sheets,
    metabase
  );

  assert.equal(relatorio.consistente, true);
  assert.equal(relatorio.taxaConsistencia, 100);

  console.log(
    "Diferenças de caixa e espaços normalizadas."
  );
}

// ========================================
// TESTE 9 - META SUPERADA
// ========================================

async function testarMetaSuperada() {

  const sheets = [
    {
      regiao: "Sul",
      meta: 100,
      realizado: 120
    }
  ];

  const metabase = [
    {
      regiao: "Sul",
      sum: 100,
      sum_2: 120
    }
  ];

  const relatorio = compararFontes(
    sheets,
    metabase
  );

  assert.equal(relatorio.consistente, true);

  assert.equal(
    relatorio.totais.metabase.atingimento,
    120
  );

  assert.equal(
    relatorio.totais.metabase.gap,
    -20
  );

  console.log(relatorio.totais);
}

// ========================================
// TESTE 10 - TOTAIS IGUAIS, REGIÕES DIFERENTES
// ========================================

async function testarDivergenciasCompensadas() {

  const sheets = criarSheetsSimulado();
  const metabase = criarMetabaseSimulado();

  metabase[0].sum_2 += 3;
  metabase[1].sum_2 -= 3;

  const relatorio = compararFontes(
    sheets,
    metabase
  );

  assert.equal(
    relatorio.totais.sheets.realizado,
    relatorio.totais.metabase.realizado
  );

  assert.equal(relatorio.consistente, false);
  assert.equal(relatorio.totalDivergencias, 2);

  console.table(relatorio.divergencias);

  console.log(
    "Totais iguais não ocultaram divergências regionais."
  );
}

// ========================================
// EXECUTAR TODOS OS TESTES
// ========================================

async function executarTestes() {

  const testes = [

    ["Consistência das fontes reais", testarFontesReais],

    ["Fontes idênticas", testarFontesIdenticas],

    ["Divergência de meta", testarDivergenciaMeta],

    ["Divergência de realizado", testarDivergenciaRealizado],

    ["Região ausente", testarRegiaoAusente],

    ["Região duplicada", testarRegiaoDuplicada],

    ["Dados inválidos", testarDadosInvalidos],

    ["Normalização de regiões", testarNormalizacaoRegioes],

    ["Meta superada", testarMetaSuperada],

    ["Divergências compensadas", testarDivergenciasCompensadas]

  ];

  let aprovados = 0;
  let reprovados = 0;

  console.log("================================");
  console.log("TESTE DE CONSISTÊNCIA DE DADOS");
  console.log("================================");
  console.log("Google Apps Script: REAL + SIMULAÇÕES");
  console.log("Metabase: REAL + SIMULAÇÕES");
  console.log("Gemini API: NÃO UTILIZADA");
  console.log("================================");

  for (const [nome, executar] of testes) {

    console.log("\nTESTE:", nome);

    try {

      await executar();

      aprovados++;

      console.log("\nSTATUS: APROVADO");

    } catch (erro) {

      reprovados++;

      console.error("\nSTATUS: REPROVADO");
      console.error("Motivo:", erro.message);
    }

    console.log("--------------------------------");
  }

  console.log("\n================================");
  console.log("RESULTADO FINAL DOS TESTES");
  console.log("================================");

  console.log("Total de testes:", testes.length);
  console.log("Testes aprovados:", aprovados);
  console.log("Testes reprovados:", reprovados);

  console.log(
    "Taxa de aprovação:",
    ((aprovados / testes.length) * 100)
      .toFixed(2) + "%"
  );

  console.log("\nTESTES FINALIZADOS!");

  process.exitCode = reprovados > 0 ? 1 : 0;
}

executarTestes().catch(erro => {

  console.error("ERRO FATAL:", erro.message);

  process.exitCode = 1;
});

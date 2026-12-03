
require("dotenv").config();

const assert = require("node:assert/strict");

const {
  consultarPerformance
} = require("./performance");

const {
  gerarAnalisePerformance
} = require("./analise");

const {
  adaptarDadosMetabase,
  consultarPerformanceMetabase,
  analisarPerformanceMetabase,
  formatarAnaliseMetabase
} = require("./metabase-analise");

// ========================================
// CRIAR RESPOSTA SIMULADA
// ========================================

function criarRespostaSimulada(registros) {

  return {
    perguntaId: 40,

    nome: "Metas vs Realizado - Renovações por Região",

    fonte: "metabase",

    colunas: [
      {
        nome: "regiao",
        exibicao: "Regiao"
      },
      {
        nome: "sum",
        exibicao: "Soma de Meta"
      },
      {
        nome: "sum_2",
        exibicao: "Soma de Realizado"
      }
    ],

    registros,

    link: "http://127.0.0.1:3000/question/40",

    data: new Date().toISOString()
  };
}

// ========================================
// TESTE 1 - RESUMO ESTRUTURADO
// ========================================

async function testarResumoEstruturado() {

  const resposta =
    await consultarPerformanceMetabase("resumo");

  assert.equal(resposta.sucesso, true);
  assert.equal(resposta.versao, "2.0");
  assert.equal(resposta.fonte, "metabase");
  assert.equal(resposta.tipo, "resumo");

  assert.equal(resposta.dados.metaTotal, 604);
  assert.equal(resposta.dados.realizadoTotal, 40);
  assert.equal(resposta.dados.atingimento, 6.62);
  assert.equal(resposta.dados.gap, 564);
  assert.equal(resposta.dados.totalRegioes, 5);

  console.log({
    fonte: resposta.fonte,
    versao: resposta.versao,
    meta: resposta.dados.metaTotal,
    realizado: resposta.dados.realizadoTotal,
    atingimento: resposta.dados.atingimento,
    gap: resposta.dados.gap
  });

  console.table(resposta.dados.regioes);
}

// ========================================
// TESTE 2 - CONSULTA REGIONAL
// ========================================

async function testarConsultaRegional() {

  const resposta =
    await consultarPerformanceMetabase(
      "regiao Nordeste"
    );

  assert.equal(resposta.tipo, "regiao");
  assert.equal(resposta.dados.regiao, "Nordeste");
  assert.equal(resposta.dados.meta, 138);
  assert.equal(resposta.dados.realizado, 6);
  assert.equal(resposta.dados.atingimento, 4.35);
  assert.equal(resposta.dados.pendente, 132);
  assert.equal(resposta.dados.participacaoGap, 23.4);
  assert.equal(resposta.dados.critica, true);

  console.log(resposta.dados);
}

// ========================================
// TESTE 3 - REGIÕES CRÍTICAS
// ========================================

async function testarRegioesCriticas() {

  const resposta =
    await consultarPerformanceMetabase(
      "criticos"
    );

  assert.equal(resposta.tipo, "criticos");

  assert.equal(
    resposta.dados.totalRegioesCriticas,
    5
  );

  assert.equal(
    resposta.dados.limiteCriticidade,
    80
  );

  console.table(resposta.dados.regioes);
}

// ========================================
// TESTE 4 - ANÁLISE EXECUTIVA
// ========================================

async function testarAnaliseExecutiva() {

  const analise =
    await analisarPerformanceMetabase(
      "resumo"
    );

  assert.equal(analise.sucesso, true);
  assert.equal(analise.fonte, "metabase");

  assert.equal(
    analise.classificacao,
    "MUITO CRÍTICO"
  );

  assert.equal(
    analise.indicadores.atingimento,
    6.62
  );

  assert.equal(
    analise.indicadores.concentracaoPrioridades,
    45.04
  );

  assert.equal(
    analise.prioridades[0].regiao,
    "Nordeste"
  );

  assert.equal(
    analise.prioridades[1].regiao,
    "Centro-Oeste"
  );

  assert.ok(analise.insights.length > 0);
  assert.ok(analise.recomendacoes.length > 0);

  console.log(
    formatarAnaliseMetabase(analise)
  );
}

// ========================================
// TESTE 5 - PARIDADE ANALÍTICA
// ========================================

async function testarParidadeAnalitica() {

  const [respostaSheets, respostaMetabase] =
    await Promise.all([

      consultarPerformance("resumo"),

      consultarPerformanceMetabase("resumo")

    ]);

  const analiseSheets =
    gerarAnalisePerformance(respostaSheets);

  const analiseMetabase =
    gerarAnalisePerformance(respostaMetabase);

  assert.equal(
    analiseSheets.classificacao,
    analiseMetabase.classificacao
  );

  assert.deepEqual(
    analiseSheets.indicadores,
    analiseMetabase.indicadores
  );

  assert.deepEqual(
    analiseSheets.prioridades,
    analiseMetabase.prioridades
  );

  assert.deepEqual(
    analiseSheets.diagnostico,
    analiseMetabase.diagnostico
  );

  assert.deepEqual(
    analiseSheets.insights,
    analiseMetabase.insights
  );

  assert.deepEqual(
    analiseSheets.recomendacoes,
    analiseMetabase.recomendacoes
  );

  assert.deepEqual(
    analiseSheets.ressalvas,
    analiseMetabase.ressalvas
  );

  console.log({
    classificacao: "IGUAL",
    indicadores: "IGUAIS",
    prioridades: "IGUAIS",
    diagnostico: "IGUAL",
    insights: "IGUAIS",
    recomendacoes: "IGUAIS",
    ressalvas: "IGUAIS"
  });

  console.log(
    "Paridade analítica entre as fontes aprovada."
  );
}

// ========================================
// TESTE 6 - META SUPERADA
// ========================================

async function testarMetaSuperada() {

  const resposta = criarRespostaSimulada([
    {
      regiao: "Sul",
      sum: 100,
      sum_2: 120
    }
  ]);

  const adaptada = adaptarDadosMetabase(
    resposta,
    "regiao Sul"
  );

  const analise =
    gerarAnalisePerformance(adaptada);

  assert.equal(adaptada.dados.atingimento, 120);
  assert.equal(adaptada.dados.gap, -20);
  assert.equal(adaptada.dados.pendente, 0);
  assert.equal(adaptada.dados.excedente, 20);
  assert.equal(adaptada.dados.critica, false);

  assert.equal(
    analise.classificacao,
    "META ATINGIDA"
  );

  console.log(adaptada.dados);
}

// ========================================
// TESTE 7 - SEM REGIÕES CRÍTICAS
// ========================================

async function testarSemRegioesCriticas() {

  const resposta = criarRespostaSimulada([
    {
      regiao: "Sul",
      sum: 100,
      sum_2: 95
    },
    {
      regiao: "Nordeste",
      sum: 100,
      sum_2: 105
    }
  ]);

  const adaptada = adaptarDadosMetabase(
    resposta,
    "criticos"
  );

  const analise =
    gerarAnalisePerformance(adaptada);

  assert.equal(
    adaptada.dados.totalRegioesCriticas,
    0
  );

  assert.equal(adaptada.dados.regioes.length, 0);

  assert.equal(
    analise.classificacao,
    "SEM REGIÕES CRÍTICAS"
  );

  console.log(analise.indicadores);
}

// ========================================
// TESTE 8 - REGIÃO INEXISTENTE
// ========================================

async function testarRegiaoInexistente() {

  const resposta = criarRespostaSimulada([
    {
      regiao: "Sul",
      sum: 100,
      sum_2: 90
    }
  ]);

  assert.throws(
    () => adaptarDadosMetabase(
      resposta,
      "regiao Exterior"
    ),
    /Região não encontrada/
  );

  console.log(
    "Região inexistente rejeitada corretamente."
  );
}

// ========================================
// TESTE 9 - ESTRUTURA ALTERADA
// ========================================

async function testarEstruturaAlterada() {

  const resposta = criarRespostaSimulada([
    {
      regiao: "Sul",
      sum: 100,
      sum_2: 90
    }
  ]);

  resposta.colunas[1].nome = "nova_coluna";

  assert.throws(
    () => adaptarDadosMetabase(resposta),
    /Coluna inesperada/
  );

  console.log(
    "Alteração na estrutura detectada."
  );
}

// ========================================
// TESTE 10 - DADOS INVÁLIDOS
// ========================================

async function testarDadosInvalidos() {

  const respostaVazia =
    criarRespostaSimulada([]);

  assert.throws(
    () => adaptarDadosMetabase(respostaVazia),
    /Nenhum registro/
  );

  const respostaInvalida =
    criarRespostaSimulada([
      {
        regiao: "Sul",
        sum: null,
        sum_2: 10
      }
    ]);

  assert.throws(
    () => adaptarDadosMetabase(respostaInvalida),
    /inválido/
  );

  const respostaDuplicada =
    criarRespostaSimulada([
      {
        regiao: "Sul",
        sum: 100,
        sum_2: 10
      },
      {
        regiao: "sul",
        sum: 100,
        sum_2: 10
      }
    ]);

  assert.throws(
    () => adaptarDadosMetabase(respostaDuplicada),
    /duplicada/
  );

  const respostaValida =
    criarRespostaSimulada([
      {
        regiao: "Sul",
        sum: 100,
        sum_2: 10
      }
    ]);

  assert.throws(
    () => adaptarDadosMetabase(
      respostaValida,
      "consulta desconhecida"
    ),
    /Consulta não suportada/
  );

  console.log(
    "Entradas inválidas rejeitadas corretamente."
  );
}

// ========================================
// TESTE 11 - PENDÊNCIAS E EXCEDENTES
// ========================================

async function testarPendenciasExcedentes() {

  const resposta = criarRespostaSimulada([
    {
      regiao: "Sul",
      sum: 100,
      sum_2: 120
    },
    {
      regiao: "Nordeste",
      sum: 100,
      sum_2: 50
    }
  ]);

  const adaptada = adaptarDadosMetabase(
    resposta,
    "resumo"
  );

  assert.equal(adaptada.dados.metaTotal, 200);
  assert.equal(adaptada.dados.realizadoTotal, 170);
  assert.equal(adaptada.dados.atingimento, 85);
  assert.equal(adaptada.dados.gap, 30);

  assert.equal(
    adaptada.dados.pendenciasRegionais,
    50
  );

  assert.equal(
    adaptada.dados.excedentesRegionais,
    20
  );

  const nordeste = adaptada.dados.regioes.find(
    item => item.regiao === "Nordeste"
  );

  assert.equal(nordeste.participacaoGap, 100);

  console.log({
    gap: adaptada.dados.gap,
    pendencias: adaptada.dados.pendenciasRegionais,
    excedentes: adaptada.dados.excedentesRegionais
  });
}

// ========================================
// EXECUTAR TESTES
// ========================================

async function executarTestes() {

  const testes = [

    [
      "Resumo estruturado",
      testarResumoEstruturado
    ],

    [
      "Consulta regional",
      testarConsultaRegional
    ],

    [
      "Regiões críticas",
      testarRegioesCriticas
    ],

    [
      "Análise executiva",
      testarAnaliseExecutiva
    ],

    [
      "Paridade analítica entre fontes",
      testarParidadeAnalitica
    ],

    [
      "Meta superada - simulado",
      testarMetaSuperada
    ],

    [
      "Sem regiões críticas - simulado",
      testarSemRegioesCriticas
    ],

    [
      "Região inexistente",
      testarRegiaoInexistente
    ],

    [
      "Estrutura alterada",
      testarEstruturaAlterada
    ],

    [
      "Dados inválidos",
      testarDadosInvalidos
    ],

    [
      "Pendências e excedentes",
      testarPendenciasExcedentes
    ]

  ];

  let aprovados = 0;
  let reprovados = 0;

  console.log("================================");
  console.log("TESTE DE INTEGRAÇÃO ANALÍTICA");
  console.log("================================");
  console.log("Metabase: REAL + SIMULAÇÕES");
  console.log("PostgreSQL: REAL");
  console.log("Google Apps Script: REAL");
  console.log("Motor analítico: REAL");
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
    (
      aprovados / testes.length * 100
    ).toFixed(2) + "%"
  );

  console.log("\nTESTES FINALIZADOS!");

  process.exitCode = reprovados > 0 ? 1 : 0;
}

executarTestes().catch(erro => {

  console.error("ERRO FATAL:", erro.message);

  process.exitCode = 1;
});

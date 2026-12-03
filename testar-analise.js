
const assert = require("node:assert/strict");

const {
  consultarPerformance
} = require("./performance");

const {

  classificarPerformance,

  identificarPrioridades,

  gerarAnalisePerformance,

  formatarAnalisePerformance

} = require("./analise");

// ========================================
// TESTE 1 - CLASSIFICAÇÕES
// ========================================

async function testarClassificacoes() {

  const cenarios = [

    { valor: 0, esperado: "MUITO CRÍTICO" },

    { valor: 6.62, esperado: "MUITO CRÍTICO" },

    { valor: 49.99, esperado: "MUITO CRÍTICO" },

    { valor: 50, esperado: "CRÍTICO" },

    { valor: 79.99, esperado: "CRÍTICO" },

    { valor: 80, esperado: "ATENÇÃO" },

    { valor: 89.99, esperado: "ATENÇÃO" },

    { valor: 90, esperado: "PRÓXIMO DA META" },

    { valor: 99.99, esperado: "PRÓXIMO DA META" },

    { valor: 100, esperado: "META ATINGIDA" },

    { valor: 120, esperado: "META ATINGIDA" }

  ];

  const resultados = cenarios.map(cenario => {

    const resultado =
      classificarPerformance(cenario.valor);

    assert.equal(
      resultado,
      cenario.esperado
    );

    return {

      atingimento: cenario.valor + "%",

      esperado: cenario.esperado,

      resultado,

      status: "APROVADO"

    };

  });

  console.table(resultados);
}

// ========================================
// TESTE 2 - ANÁLISE GERAL
// ========================================

async function testarAnaliseGeral() {

  const resposta =
    await consultarPerformance("resumo");

  const analise =
    gerarAnalisePerformance(resposta);

  assert.equal(analise.sucesso, true);

  assert.equal(analise.tipo, "resumo");

  assert.equal(
    analise.classificacao,
    "MUITO CRÍTICO"
  );

  assert.equal(
    analise.indicadores.meta,
    604
  );

  assert.equal(
    analise.indicadores.realizado,
    40
  );

  assert.equal(
    analise.indicadores.atingimento,
    6.62
  );

  assert.equal(
    analise.indicadores.gap,
    564
  );

  assert.equal(
    analise.indicadores.percentualCriticas,
    100
  );

  assert.equal(
    analise.indicadores.pendenciasPrioritarias,
    254
  );

  assert.equal(
    analise.indicadores.concentracaoPrioridades,
    45.04
  );

  assert.ok(analise.insights.length > 0);

  assert.ok(analise.recomendacoes.length > 0);

  console.log(
    formatarAnalisePerformance(analise)
  );
}

// ========================================
// TESTE 3 - ANÁLISE REGIONAL
// ========================================

async function testarAnaliseRegional() {

  const resposta =
    await consultarPerformance("regiao Nordeste");

  const analise =
    gerarAnalisePerformance(resposta);

  assert.equal(analise.sucesso, true);

  assert.equal(analise.tipo, "regiao");

  assert.equal(analise.regiao, "Nordeste");

  assert.equal(
    analise.classificacao,
    "MUITO CRÍTICO"
  );

  assert.equal(
    analise.indicadores.atingimento,
    4.35
  );

  assert.equal(
    analise.indicadores.pendente,
    132
  );

  assert.equal(
    analise.indicadores.participacaoGap,
    23.4
  );

  console.log(
    formatarAnalisePerformance(analise)
  );
}

// ========================================
// TESTE 4 - REGIÕES CRÍTICAS
// ========================================

async function testarAnaliseCriticos() {

  const resposta =
    await consultarPerformance("criticos");

  const analise =
    gerarAnalisePerformance(resposta);

  assert.equal(analise.sucesso, true);

  assert.equal(analise.tipo, "criticos");

  assert.equal(
    analise.indicadores.regioesCriticas,
    5
  );

  assert.equal(
    analise.indicadores.percentualCriticas,
    100
  );

  assert.equal(
    analise.indicadores.totalPendencias,
    564
  );

  console.log(
    formatarAnalisePerformance(analise)
  );
}

// ========================================
// TESTE 5 - PRIORIZAÇÃO
// ========================================

async function testarPriorizacao() {

  const resposta =
    await consultarPerformance("resumo");

  const prioridades =
    identificarPrioridades(
      resposta.dados.regioes
    );

  assert.equal(prioridades.length, 2);

  assert.equal(
    prioridades[0].regiao,
    "Nordeste"
  );

  assert.equal(
    prioridades[0].pendente,
    132
  );

  assert.equal(
    prioridades[1].regiao,
    "Centro-Oeste"
  );

  assert.equal(
    prioridades[1].pendente,
    122
  );

  console.table(prioridades);
}

// ========================================
// TESTE 6 - META SUPERADA (SIMULADO)
// ========================================

async function testarMetaSuperada() {

  const respostaSimulada = {

    sucesso: true,

    versao: "2.0",

    tipo: "regiao",

    consulta: "regiao Sul",

    dados: {

      regiao: "Sul",

      meta: 100,

      realizado: 120,

      atingimento: 120,

      gap: -20,

      pendente: 0,

      excedente: 20,

      critica: false,

      participacaoGap: 0,

      limiteCriticidade: 80

    },

    data: new Date().toISOString()

  };

  const analise =
    gerarAnalisePerformance(
      respostaSimulada
    );

  assert.equal(
    analise.classificacao,
    "META ATINGIDA"
  );

  assert.equal(
    analise.indicadores.pendente,
    0
  );

  assert.equal(
    analise.indicadores.excedente,
    20
  );

  console.log(
    formatarAnalisePerformance(analise)
  );
}

// ========================================
// TESTE 7 - DADOS INVÁLIDOS
// ========================================

async function testarDadosInvalidos() {

  assert.throws(
    () => gerarAnalisePerformance(null),
    /Resposta de performance inválida/
  );

  assert.throws(
    () => gerarAnalisePerformance({
      sucesso: true,
      versao: "1.0"
    }),
    /versão 2.0/
  );

  assert.throws(
    () => gerarAnalisePerformance({
      sucesso: true,
      versao: "2.0"
    }),
    /Dados estruturados não encontrados/
  );

  assert.throws(
    () => classificarPerformance(-10),
    /Atingimento inválido/
  );

  assert.throws(
    () => classificarPerformance(NaN),
    /Atingimento inválido/
  );

  console.log(
    "Entradas inválidas tratadas corretamente."
  );
}

// ========================================
// TESTE 8 - SEM REGIÕES CRÍTICAS
// ========================================

async function testarSemCriticos() {

  const respostaSimulada = {

    sucesso: true,

    versao: "2.0",

    tipo: "criticos",

    consulta: "criticos",

    dados: {

      limiteCriticidade: 80,

      totalRegioes: 5,

      totalRegioesCriticas: 0,

      regioes: []

    },

    data: new Date().toISOString()

  };

  const analise =
    gerarAnalisePerformance(
      respostaSimulada
    );

  assert.equal(
    analise.classificacao,
    "SEM REGIÕES CRÍTICAS"
  );

  assert.equal(
    analise.indicadores.percentualCriticas,
    0
  );

  assert.equal(
    analise.prioridades.length,
    0
  );

  console.log(
    formatarAnalisePerformance(analise)
  );
}

// ========================================
// EXECUTAR TODOS OS TESTES
// ========================================

async function executarTestes() {

  const testes = [

    {
      nome: "Classificações de performance",
      executar: testarClassificacoes
    },

    {
      nome: "Análise geral",
      executar: testarAnaliseGeral
    },

    {
      nome: "Análise regional",
      executar: testarAnaliseRegional
    },

    {
      nome: "Análise de regiões críticas",
      executar: testarAnaliseCriticos
    },

    {
      nome: "Priorização regional",
      executar: testarPriorizacao
    },

    {
      nome: "Meta superada - simulado",
      executar: testarMetaSuperada
    },

    {
      nome: "Tratamento de dados inválidos",
      executar: testarDadosInvalidos
    },

    {
      nome: "Sem regiões críticas - simulado",
      executar: testarSemCriticos
    }

  ];

  let aprovados = 0;

  let reprovados = 0;

  console.log("================================");
  console.log("TESTE DO MOTOR ANALÍTICO");
  console.log("================================");
  console.log("Google Apps Script: REAL + SIMULAÇÕES");
  console.log("Gemini API: NÃO UTILIZADA");
  console.log("================================");

  for (const teste of testes) {

    console.log("\nTESTE:", teste.nome);

    try {

      await teste.executar();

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

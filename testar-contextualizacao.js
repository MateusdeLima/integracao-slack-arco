
const assert = require("node:assert/strict");

const {

  consultarPerformance

} = require("./performance");

const {

  gerarAnalisePerformance,

  formatarAnalisePerformance

} = require("./analise");

const {

  contextualizarAnalise

} = require("./contextualizacao");

const {

  processarPergunta

} = require("./assistente");

// ========================================
// CONFIGURAÇÕES DOS TESTES
// ========================================

let analiseBase;

let chamadasSimuladas = 0;

const statusDisponivel = () => ({

  geminiBloqueada: false

});

// ========================================
// GEMINI SIMULADA
// ========================================

async function geminiValida(prompt) {

  chamadasSimuladas++;

  assert.ok(
    prompt.includes("indicadores")
  );

  return JSON.stringify({

    abordagem: "priorizacao",

    insights: [4, 2, 0],

    recomendacoes: [0, 1]

  });
}

// ========================================
// TESTE 1 - ASSISTENTE SEM IA
// ========================================

async function testarModoDeterministico() {

  const resposta = await processarPergunta(

    "Como está nossa performance geral?"

  );

  assert.equal(resposta.sucesso, true);

  assert.equal(resposta.consulta, "resumo");

  assert.equal(
    resposta.contextualizada,
    false
  );

  assert.equal(
    resposta.origemAnalise,
    "motor_analitico"
  );

  assert.equal(
    resposta.analise.indicadores.meta,
    604
  );

  assert.equal(
    resposta.analise.indicadores.gap,
    564
  );

  assert.ok(

    resposta.resultado.includes(
      "PRINCIPAIS INSIGHTS"
    )

  );

  analiseBase = resposta.analise;

  console.log(resposta.resultado);
}

// ========================================
// TESTE 2 - CONTEXTUALIZAÇÃO VÁLIDA
// ========================================

async function testarContextualizacao() {

  const resposta =
    await contextualizarAnalise(

      "Quais regiões devemos priorizar?",

      analiseBase,

      {

        usarIA: true,

        consultarIA: geminiValida,

        obterStatus: statusDisponivel

      }

    );

  assert.equal(
    resposta.contextualizada,
    true
  );

  assert.equal(
    resposta.origem,
    "gemini_contextualizada"
  );

  assert.equal(
    resposta.abordagem,
    "priorizacao"
  );

  assert.ok(

    resposta.resultado.includes(
      "45,04%"
    )

  );

  const posicaoPrimeiroInsight =
    resposta.resultado.indexOf(
      analiseBase.insights[4]
    );

  const posicaoSegundoInsight =
    resposta.resultado.indexOf(
      analiseBase.insights[2]
    );

  assert.ok(
    posicaoPrimeiroInsight >= 0
  );

  assert.ok(
    posicaoSegundoInsight >
    posicaoPrimeiroInsight
  );

  // Garantir que nenhum insight foi perdido

  for (const insight of analiseBase.insights) {

    assert.ok(
      resposta.resultado.includes(insight)
    );
  }

  // Garantir que as ressalvas foram mantidas

  for (const ressalva of analiseBase.ressalvas) {

    assert.ok(
      resposta.resultado.includes(ressalva)
    );
  }

  console.log(resposta.resultado);
}

// ========================================
// TESTE 3 - INTEGRAÇÃO COMPLETA
// ========================================

async function testarIntegracaoCompleta() {

  const resposta = await processarPergunta(

    "resumo",

    {

      usarIA: true,

      consultarIA: geminiValida,

      obterStatus: statusDisponivel

    }

  );

  assert.equal(resposta.sucesso, true);

  assert.equal(
    resposta.contextualizada,
    true
  );

  assert.equal(
    resposta.origemAnalise,
    "gemini_contextualizada"
  );

  assert.equal(
    resposta.dados.metaTotal,
    604
  );

  assert.equal(
    resposta.analise.indicadores
      .concentracaoPrioridades,
    45.04
  );

  console.log(

    JSON.stringify({

      sucesso: resposta.sucesso,

      consulta: resposta.consulta,

      origem: resposta.origem,

      origemAnalise:
        resposta.origemAnalise,

      contextualizada:
        resposta.contextualizada,

      abordagem: resposta.abordagem

    }, null, 2)

  );
}

// ========================================
// TESTE 4 - ID INVENTADO PELA IA
// ========================================

async function testarRespostaInvalida() {

  const resposta =
    await contextualizarAnalise(

      "Analise os resultados.",

      analiseBase,

      {

        usarIA: true,

        obterStatus: statusDisponivel,

        consultarIA: async () => {

          chamadasSimuladas++;

          return JSON.stringify({

            abordagem: "executiva",

            insights: [999],

            recomendacoes: [0]

          });
        }

      }

    );

  assert.equal(
    resposta.contextualizada,
    false
  );

  assert.equal(
    resposta.origem,
    "motor_analitico"
  );

  assert.equal(

    resposta.resultado,

    formatarAnalisePerformance(analiseBase)

  );

  console.log(
    "Resposta inválida descartada corretamente."
  );
}

// ========================================
// TESTE 5 - JSON INVÁLIDO
// ========================================

async function testarJsonInvalido() {

  const resposta =
    await contextualizarAnalise(

      "Analise a performance.",

      analiseBase,

      {

        usarIA: true,

        obterStatus: statusDisponivel,

        consultarIA: async () => {

          chamadasSimuladas++;

          return "Resposta sem estrutura JSON.";

        }

      }

    );

  assert.equal(
    resposta.contextualizada,
    false
  );

  assert.equal(
    resposta.origem,
    "motor_analitico"
  );

  console.log(
    "Fallback executado após JSON inválido."
  );
}

// ========================================
// TESTE 6 - GEMINI JÁ BLOQUEADA
// ========================================

async function testarGeminiBloqueada() {

  const chamadasAntes =
    chamadasSimuladas;

  const resposta =
    await contextualizarAnalise(

      "Analise os resultados.",

      analiseBase,

      {

        usarIA: true,

        consultarIA: geminiValida,

        obterStatus: () => ({

          geminiBloqueada: true

        })

      }

    );

  assert.equal(
    resposta.contextualizada,
    false
  );

  assert.equal(
    resposta.motivo,
    "limite_api"
  );

  assert.equal(

    chamadasSimuladas,

    chamadasAntes

  );

  console.log(
    "Nenhuma chamada realizada durante bloqueio."
  );
}

// ========================================
// TESTE 7 - ERRO 429
// ========================================

async function testarLimiteAPI() {

  const resposta =
    await contextualizarAnalise(

      "Analise a performance geral.",

      analiseBase,

      {

        usarIA: true,

        obterStatus: statusDisponivel,

        consultarIA: async () => {

          chamadasSimuladas++;

          throw new Error(

            JSON.stringify({

              error: {

                code: 429,

                status: "RESOURCE_EXHAUSTED",

                message: "Limite atingido.",

                details: [

                  {

                    "@type":

                      "type.googleapis.com/google.rpc.RetryInfo",

                    retryDelay: "120s"

                  }

                ]

              }

            })

          );
        }

      }

    );

  assert.equal(
    resposta.contextualizada,
    false
  );

  assert.equal(
    resposta.motivo,
    "limite_api"
  );

  assert.equal(

    resposta.resultado,

    formatarAnalisePerformance(analiseBase)

  );

  console.log(
    "Análise original preservada após erro 429."
  );
}

// ========================================
// TESTE 8 - EVITAR NOVA REQUISIÇÃO
// ========================================

async function testarBloqueioContextualizacao() {

  const chamadasAntes =
    chamadasSimuladas;

  const resposta =
    await contextualizarAnalise(

      "Quais são nossas prioridades?",

      analiseBase,

      {

        usarIA: true,

        consultarIA: geminiValida,

        obterStatus: statusDisponivel

      }

    );

  assert.equal(
    resposta.contextualizada,
    false
  );

  assert.equal(
    resposta.motivo,
    "limite_api"
  );

  assert.equal(

    chamadasSimuladas,

    chamadasAntes

  );

  console.log(
    "Circuit breaker da contextualização funcionando."
  );
}

// ========================================
// EXECUTAR TESTES
// ========================================

async function executarTestes() {

  const testes = [

    {

      nome: "Assistente sem IA",

      executar: testarModoDeterministico

    },

    {

      nome: "Contextualização válida",

      executar: testarContextualizacao

    },

    {

      nome: "Integração completa",

      executar: testarIntegracaoCompleta

    },

    {

      nome: "Resposta com ID inexistente",

      executar: testarRespostaInvalida

    },

    {

      nome: "JSON inválido",

      executar: testarJsonInvalido

    },

    {

      nome: "Gemini previamente bloqueada",

      executar: testarGeminiBloqueada

    },

    {

      nome: "Limite de requisições - 429",

      executar: testarLimiteAPI

    },

    {

      nome: "Circuit breaker da contextualização",

      executar: testarBloqueioContextualizacao

    }

  ];

  let aprovados = 0;

  let reprovados = 0;

  console.log("================================");

  console.log("TESTE DE CONTEXTUALIZAÇÃO");

  console.log("================================");

  console.log("Google Apps Script: REAL");

  console.log("Gemini API: SIMULADA");

  console.log("================================");

  // Carregar análise de referência

  const resposta =
    await consultarPerformance("resumo");

  analiseBase =
    gerarAnalisePerformance(resposta);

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

  console.log(
    "Total de testes:",
    testes.length
  );

  console.log(
    "Testes aprovados:",
    aprovados
  );

  console.log(
    "Testes reprovados:",
    reprovados
  );

  console.log(

    "Taxa de aprovação:",

    ((aprovados / testes.length) * 100)
      .toFixed(2) + "%"

  );

  console.log(

    "Chamadas simuladas à Gemini:",

    chamadasSimuladas

  );

  console.log(
    "Chamadas reais à Gemini: 0 (esperado neste cenário)"
  );

  console.log("\nTESTES FINALIZADOS!");

  process.exitCode = reprovados > 0 ? 1 : 0;
}

executarTestes().catch(erro => {

  console.error(
    "ERRO FATAL:",
    erro.message
  );

  process.exitCode = 1;

});

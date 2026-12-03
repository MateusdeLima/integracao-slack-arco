
const assert = require("node:assert/strict");

// ========================================
// SIMULAR A GEMINI API
// ========================================

const gemini = require("./gemini");

let chamadasGemini = 0;

// Substituir a função real somente neste teste
gemini.interpretarConsulta = async function () {

  chamadasGemini++;

  const erroSimulado = {
    error: {
      code: 429,

      message: "Limite de requisições atingido.",

      status: "RESOURCE_EXHAUSTED",

      details: [
        {
          "@type": "type.googleapis.com/google.rpc.RetryInfo",

          retryDelay: "3600s"
        }
      ]
    }
  };

  throw new Error(
    JSON.stringify(erroSimulado)
  );
};

// IMPORTANTE:
// Carregar o assistente depois de simular a Gemini

const {
  processarPergunta
} = require("./assistente");

const {
  statusInterpretador
} = require("./interpretador");

const {
  limparCache,
  estatisticasCache
} = require("./cache");

// ========================================
// EXECUTAR TESTES DE FALLBACK
// ========================================

async function testarFallback() {

  limparCache();

  const testes = [

    {
      nome: "Ativar fallback com erro 429",

      pergunta:
        "Gostaria de conhecer os números consolidados das renovações.",

      origemEsperada: "fallback",

      sucessoEsperado: false,

      chamadasEsperadas: 1
    },

    {
      nome: "Evitar nova chamada durante bloqueio",

      pergunta:
        "Poderia apresentar um panorama dos nossos resultados operacionais?",

      origemEsperada: "fallback",

      sucessoEsperado: false,

      chamadasEsperadas: 1
    },

    {
      nome: "Consultar resumo com Gemini bloqueada",

      pergunta: "resumo",

      origemEsperada: "regras",

      sucessoEsperado: true,

      chamadasEsperadas: 1
    },

    {
      nome: "Consultar região com Gemini bloqueada",

      pergunta: "regiao Nordeste",

      origemEsperada: "regras",

      sucessoEsperado: true,

      chamadasEsperadas: 1
    },

    {
      nome: "Utilizar cache com Gemini bloqueada",

      pergunta: "resumo",

      origemEsperada: "cache",

      sucessoEsperado: true,

      chamadasEsperadas: 1
    },

    {
      nome: "Consultar regiões críticas",

      pergunta: "criticos",

      origemEsperada: "regras",

      sucessoEsperado: true,

      chamadasEsperadas: 1
    }
  ];

  let aprovados = 0;
  let reprovados = 0;

  console.log("================================");
  console.log("TESTE CONTROLADO DE FALLBACK");
  console.log("================================");
  console.log("Gemini API: SIMULADA");
  console.log("Google Apps Script: REAL");
  console.log("================================");

  for (const teste of testes) {

    console.log("\nTESTE:", teste.nome);
    console.log("PERGUNTA:", teste.pergunta);

    try {

      const resposta = await processarPergunta(
        teste.pergunta
      );

      console.log("\nRESULTADO:");

      console.log(
        JSON.stringify(resposta, null, 2)
      );

      // Validar origem da interpretação
      assert.equal(
        resposta.origem,
        teste.origemEsperada,
        "Origem da interpretação incorreta."
      );

      // Validar resultado da consulta
      assert.equal(
        resposta.sucesso,
        teste.sucessoEsperado,
        "Status de sucesso incorreto."
      );

      // Validar quantidade de chamadas
      assert.equal(
        chamadasGemini,
        teste.chamadasEsperadas,
        "Quantidade inesperada de chamadas à Gemini."
      );

      // Validar circuit breaker
      const status = statusInterpretador();

      assert.equal(
        status.geminiBloqueada,
        true,
        "Circuit breaker deveria estar ativo."
      );

      const esperaRestante =
        Date.parse(status.novaTentativa) - Date.now();

      assert.ok(
        esperaRestante > 0 &&
        esperaRestante <= 3600000,
        "Tempo de bloqueio inválido."
      );

      if (teste.origemEsperada === "fallback") {

        assert.equal(
          resposta.motivo,
          "limite_api"
        );

        assert.equal(
          resposta.consulta,
          null
        );
      }

      aprovados++;

      console.log("\nSTATUS: APROVADO");

    } catch (erro) {

      reprovados++;

      console.error("\nSTATUS: REPROVADO");
      console.error("ERRO:", erro.message);
    }

    console.log("--------------------------------");
  }

  // ========================================
  // RESULTADO FINAL
  // ========================================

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

  console.log(
    "Chamadas simuladas à Gemini:",
    chamadasGemini
  );

  console.log(
    "Chamadas reais à Gemini:",
    0
  );

  console.log("\n================================");
  console.log("STATUS DO CIRCUIT BREAKER");
  console.log("================================");

  console.log(statusInterpretador());

  console.log("\n================================");
  console.log("ESTATÍSTICAS DO CACHE");
  console.log("================================");

  console.log(estatisticasCache());

  console.log("\nTESTES FINALIZADOS!");

  if (reprovados > 0) {
    process.exitCode = 1;
  }
}

testarFallback().catch(erro => {
  console.error("ERRO GERAL:", erro.message);
  process.exitCode = 1;
});
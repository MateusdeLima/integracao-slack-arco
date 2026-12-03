
const {
  processarPergunta
} = require("./assistente");

const {
  estatisticasCache
} = require("./cache");

const {
  statusInterpretador
} = require("./interpretador");

// ========================================
// TESTAR ASSISTENTE OTIMIZADO
// ========================================

async function testarAssistente() {

  const perguntas = [

    "Como está nossa performance geral?",

    "Quantas renovações foram realizadas no Sul?",

    "Como está o desempenho do Nordeste?",

    "Quais regiões estão em situação crítica?",

    "Como está nossa performance geral?",

    "Quantas renovações foram realizadas no Sul?",

    "regiao Centro-Oeste",

    "resumo",

    "Gostaria de conhecer os números consolidados das renovações.",

    "Qual é a previsão do tempo para amanhã?"

  ];

  const estatisticas = {
    total: perguntas.length,
    sucesso: 0,
    regras: 0,
    cache: 0,
    gemini: 0,
    fallback: 0,
    erros: 0
  };

  console.log("================================");
  console.log("TESTE DO ASSISTENTE OTIMIZADO");
  console.log("================================");

  for (const pergunta of perguntas) {

    try {

      console.log("\nPERGUNTA:");
      console.log(pergunta);

      console.log("\nPROCESSAMENTO:");

      const resposta = await processarPergunta(
        pergunta
      );

      console.log("\nRESULTADO:");

      console.log(
        JSON.stringify(resposta, null, 2)
      );

      // Contabilizar origem
      if (
        Object.prototype.hasOwnProperty.call(
          estatisticas,
          resposta.origem
        )
      ) {
        estatisticas[resposta.origem]++;
      }

      if (resposta.sucesso) {
        estatisticas.sucesso++;
      }

    } catch (erro) {

      estatisticas.erros++;

      console.error(
        "ERRO NO TESTE:",
        erro.message
      );
    }

    console.log("--------------------------------");
  }

  // ========================================
  // CALCULAR ECONOMIA GARANTIDA
  // ========================================

  const consultasLocais =
    estatisticas.regras + estatisticas.cache;

  const economia =
    (consultasLocais / estatisticas.total) * 100;

  console.log("\n================================");
  console.log("ESTATÍSTICAS DE OTIMIZAÇÃO");
  console.log("================================");

  console.log("Total de perguntas:", estatisticas.total);
  console.log("Consultas bem-sucedidas:", estatisticas.sucesso);
  console.log("Interpretadas por regras:", estatisticas.regras);
  console.log("Recuperadas do cache:", estatisticas.cache);
  console.log("Interpretadas pela Gemini:", estatisticas.gemini);
  console.log("Fallbacks:", estatisticas.fallback);
  console.log("Erros não tratados:", estatisticas.erros);

  console.log(
    "Consultas resolvidas localmente:",
    consultasLocais
  );

  console.log(
    "Economia mínima de chamadas à IA:",
    economia.toFixed(2) + "%"
  );

  console.log("\n================================");
  console.log("ESTATÍSTICAS DO CACHE");
  console.log("================================");

  console.log(estatisticasCache());

  console.log("\n================================");
  console.log("STATUS DA GEMINI");
  console.log("================================");

  console.log(statusInterpretador());

  console.log("\nTESTES FINALIZADOS!");
}

testarAssistente();


require("dotenv").config();

// ========================================
// CONSULTAR API DO GOOGLE APPS SCRIPT
// ========================================

async function consultarPerformance(consulta) {
  try {

    const resposta = await fetch(
      process.env.APPS_SCRIPT_URL,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          apiKey: process.env.APPS_SCRIPT_API_KEY,
          comando: "/performance",
          consulta: consulta
        }),

        signal: AbortSignal.timeout(30000)
      }
    );

    // Validar resposta HTTP
    if (!resposta.ok) {
      throw new Error(
        `Falha HTTP: ${resposta.status}`
      );
    }

    // Converter resposta para JSON
    const dados = await resposta.json();

    // Validar resposta do Apps Script
    if (!dados.sucesso) {
      throw new Error(
        dados.erro ||
        dados.mensagem ||
        "Falha na consulta de performance."
      );
    }

    // Retornar os dados completos da API
    return dados;

  } catch (erro) {

    console.error(
      "ERRO NA API DE PERFORMANCE:",
      erro.message
    );

    throw erro;
  }
}

// ========================================
// EXPORTAR FUNÇÕES DO MÓDULO
// ========================================

module.exports = {
  consultarPerformance
};

const { consultarGemini } = require("./gemini");

async function testarGemini() {
  try {
    console.log("================================");
    console.log("TESTANDO INTEGRAÇÃO COM GEMINI");
    console.log("================================");

    const pergunta = `
      Você é um analista de planejamento e performance.

      Explique brevemente o que significa atingimento
      de meta e como esse indicador é calculado.

      Utilize um exemplo com uma meta de 604
      renovações e um realizado de 40 renovações.
    `;

    console.log("Enviando pergunta para a IA...");

    const resposta = await consultarGemini(pergunta);

    console.log("================================");
    console.log("RESPOSTA DA INTELIGÊNCIA ARTIFICIAL");
    console.log("================================");

    console.log(resposta);

  } catch (erro) {
    console.error("ERRO NO TESTE:", erro.message);
  }
}

testarGemini();
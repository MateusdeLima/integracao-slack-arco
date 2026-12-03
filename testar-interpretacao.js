const { interpretarConsulta } = require("./gemini");

async function testarInterpretacao() {
  const perguntas = [
    "Como está nossa performance geral?",

    "Quantas renovações foram realizadas no Sul?",

    "Quais regiões estão em situação crítica?",

    "Como está o desempenho do Nordeste?",

    "Qual é o atingimento de meta do Centro-Oeste?",

    "Me mostre os indicadores da região Sudeste",

    "Qual é a previsão do tempo para amanhã?"
  ];

  console.log("================================");
  console.log("TESTE DE INTERPRETAÇÃO COM IA");
  console.log("================================");

  for (const pergunta of perguntas) {
    try {
      console.log("\nPERGUNTA:");
      console.log(pergunta);

      const consulta = await interpretarConsulta(pergunta);

      console.log("CONSULTA INTERPRETADA:");
      console.log(consulta);

      console.log("--------------------------------");

    } catch (erro) {
      console.error("ERRO:", erro.message);
    }
  }

  console.log("\nTESTES FINALIZADOS!");
}

testarInterpretacao();
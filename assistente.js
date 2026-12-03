
const {

  interpretarPergunta

} = require("./interpretador");

const {

  consultarPerformance

} = require("./performance");

const {

  gerarAnalisePerformance

} = require("./analise");

const {

  contextualizarAnalise

} = require("./contextualizacao");

// ========================================
// COMANDOS DISPONÍVEIS
// ========================================

const COMANDOS_DISPONIVEIS = [

  "• resumo",

  "• regiao Sul",

  "• regiao Sudeste",

  "• regiao Norte",

  "• regiao Nordeste",

  "• regiao Centro-Oeste",

  "• criticos"

].join("\n");

// ========================================
// PROCESSAR PERGUNTA
// ========================================

async function processarPergunta(

  pergunta,

  opcoes = {}

) {

  try {

    if (

      typeof pergunta !== "string" ||

      pergunta.trim().length === 0

    ) {

      throw new Error(
        "Pergunta inválida."
      );
    }

    // ====================================
    // ETAPA 1 - INTERPRETAR PERGUNTA
    // ====================================

    console.log(
      "Interpretando pergunta..."
    );

    const interpretacao =
      await interpretarPergunta(pergunta);

    const {

      consulta,

      origem,

      motivo

    } = interpretacao;

    console.log(
      "Consulta identificada:",
      consulta
    );

    console.log(
      "Origem da interpretação:",
      origem
    );

    // ====================================
    // ETAPA 2 - TRATAR FALLBACK
    // ====================================

    if (origem === "fallback") {

      const mensagem =

        motivo === "limite_api"

          ? "⚠️ A inteligência artificial atingiu seu limite temporário de requisições."

          : "⚠️ Não foi possível interpretar a pergunta automaticamente.";

      return {

        sucesso: false,

        pergunta,

        consulta: null,

        origem,

        motivo,

        resultado:

          mensagem +

          "\n\nVocê ainda pode consultar os indicadores utilizando:\n" +

          COMANDOS_DISPONIVEIS

      };
    }

    if (consulta === "desconhecido") {

      return {

        sucesso: false,

        pergunta,

        consulta,

        origem,

        resultado:

          "Não consegui identificar uma consulta de performance compatível com sua pergunta."

      };
    }

    // ====================================
    // ETAPA 3 - CONSULTAR API
    // ====================================

    console.log(
      "Consultando a base de dados..."
    );

    const resposta =
      await consultarPerformance(consulta);

    // ====================================
    // ETAPA 4 - GERAR ANÁLISE
    // ====================================

    console.log(
      "Executando motor analítico..."
    );

    const analise =
      gerarAnalisePerformance(resposta);

    // ====================================
    // ETAPA 5 - CONTEXTUALIZAR
    // ====================================

    const contextualizacao =
      await contextualizarAnalise(

        pergunta,

        analise,

        opcoes

      );

    // ====================================
    // ETAPA 6 - MONTAR RESPOSTA FINAL
    // ====================================

    return {

      sucesso: true,

      pergunta,

      consulta,

      origem,

      origemAnalise:
        contextualizacao.origem,

      contextualizada:
        contextualizacao.contextualizada,

      motivoContextualizacao:
        contextualizacao.motivo || null,

      abordagem:
        contextualizacao.abordagem || null,

      dados: resposta.dados,

      indicadoresFormatados:
        resposta.resultado,

      analise,

      resultado:
        contextualizacao.resultado

    };

  } catch (erro) {

    console.error(

      "ERRO NO ASSISTENTE:",

      erro.message

    );

    throw erro;
  }
}

// ========================================
// EXPORTAR FUNÇÃO
// ========================================

module.exports = {

  processarPergunta

};

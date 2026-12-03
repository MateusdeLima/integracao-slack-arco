
require("dotenv").config();

const express = require("express");
const { App } = require("@slack/bolt");

const {
  consultarPerformance
} = require("./performance");

const {
  processarPergunta
} = require("./assistente");

const {
  statusInterpretador
} = require("./interpretador");

const {
  estatisticasCache
} = require("./cache");

// ========================================
// CONFIGURAÇÕES DO SERVIDOR
// ========================================

const app = express();

const PORT = process.env.PORT || 3000;

const slackApp = new App({

  token: process.env.SLACK_BOT_TOKEN,

  appToken: process.env.SLACK_APP_TOKEN,

  socketMode: true

});

// ========================================
// COMANDOS DIRETOS
// ========================================

const REGIOES = [

  "Sul",

  "Sudeste",

  "Norte",

  "Nordeste",

  "Centro-Oeste"

];

const COMANDOS_DIRETOS = new Map([

  ["resumo", "resumo"],

  ["criticos", "criticos"],

  ...REGIOES.map(regiao => [

    `regiao ${regiao.toLowerCase()}`,

    `regiao ${regiao}`

  ])

]);

// ========================================
// NORMALIZAR TEXTO
// ========================================

function normalizarTexto(texto) {

  return String(texto)

    .normalize("NFD")

    .replace(/[\u0300-\u036f]/g, "")

    .toLowerCase()

    .replace(/\s+/g, " ")

    .trim();

}

// ========================================
// IDENTIFICAR MODALIDADE
// ========================================

function identificarModalidade(texto) {

  const entrada = String(texto || "").trim();

  const normalizado = normalizarTexto(entrada);

  if (!entrada) {

    return {

      modo: "indicadores",

      consulta: "resumo"

    };
  }

  if (

    normalizado === "ajuda" ||

    normalizado === "help"

  ) {

    return {

      modo: "ajuda"

    };
  }

  if (/^ia(?:\s|$)/i.test(entrada)) {

    return {

      modo: "ia",

      pergunta:

        entrada.replace(/^ia(?:\s+|$)/i, "").trim()

        || "resumo"

    };
  }

  if (/^an[aá]lise(?:\s|$)/i.test(entrada)) {

    return {

      modo: "analise",

      pergunta:

        entrada

          .replace(/^an[aá]lise(?:\s+|$)/i, "")

          .trim()

        || "resumo"

    };
  }

  if (COMANDOS_DIRETOS.has(normalizado)) {

    return {

      modo: "indicadores",

      consulta:

        COMANDOS_DIRETOS.get(normalizado)

    };
  }

  // Perguntas livres recebem análise.
  // A interpretação pode utilizar Gemini.

  return {

    modo: "analise",

    pergunta: entrada

  };
}

// ========================================
// MENSAGEM DE AJUDA
// ========================================

function gerarMensagemAjuda() {

  return [

    "📘 *ASSISTENTE DE PERFORMANCE — ARCO EDUCAÇÃO*",

    "",

    "*1. CONSULTA DE INDICADORES*",

    "`/performance resumo`",

    "`/performance regiao Sul`",

    "`/performance regiao Nordeste`",

    "`/performance criticos`",

    "",

    "*2. ANÁLISE EXECUTIVA*",

    "`/performance analise resumo`",

    "`/performance analise regiao Nordeste`",

    "`/performance analise criticos`",

    "",

    "*3. CONTEXTUALIZAÇÃO COM IA*",

    "`/performance ia resumo`",

    "`/performance ia regiao Nordeste`",

    "`/performance ia Quais regiões devemos priorizar?`",

    "",

    "*4. PERGUNTAS EM LINGUAGEM NATURAL*",

    "`/performance Como está nossa performance geral?`",

    "`/performance Quantas renovações foram realizadas no Sul?`",

    "",

    "ℹ️ Consultas diretas não utilizam IA.",

    "ℹ️ Perguntas livres podem utilizar IA para interpretação.",

    "ℹ️ O modo IA também contextualiza a análise.",

    "ℹ️ Em caso de indisponibilidade da contextualização, a análise original será preservada."

  ].join("\n");

}

// ========================================
// MENSAGEM DE PROCESSAMENTO
// ========================================

function gerarMensagemProcessamento(modo) {

  const mensagens = {

    indicadores:

      "⏳ Consultando indicadores de performance...",

    analise:

      "📊 Consultando dados e executando o motor analítico...",

    ia:

      "🤖 Consultando dados e contextualizando a análise com inteligência artificial..."

  };

  return mensagens[modo]

    || "⏳ Processando solicitação...";

}

// ========================================
// HEALTH CHECK
// ========================================

app.get("/", (req, res) => {

  res.json({

    sucesso: true,

    mensagem:

      "Servidor de Performance Arco funcionando!",

    status: "online",

    versao: "3.0",

    data: new Date().toISOString()

  });

});

// ========================================
// COMANDO PRINCIPAL DO SLACK
// ========================================

slackApp.command(

  "/performance",

  async ({ command, ack, respond }) => {

    // Confirmar imediatamente o recebimento
    // para evitar timeout do Slack.

    await ack();

    const inicio = Date.now();

    try {

      const solicitacao =

        identificarModalidade(command.text);

      console.log("\n================================");

      console.log("COMANDO RECEBIDO DO SLACK");

      console.log("Comando:", command.command);

      console.log("Texto:", command.text);

      console.log("Modo:", solicitacao.modo);

      console.log("================================");

      // ==================================
      // MODALIDADE: AJUDA
      // ==================================

      if (solicitacao.modo === "ajuda") {

        await respond({

          response_type: "ephemeral",

          text: gerarMensagemAjuda()

        });

        return;
      }

      // ==================================
      // INFORMAR PROCESSAMENTO
      // ==================================

      await respond({

        response_type: "ephemeral",

        text: gerarMensagemProcessamento(

          solicitacao.modo

        )

      });

      let resultadoFinal;

      // ==================================
      // MODALIDADE: INDICADORES
      // ==================================

      if (solicitacao.modo === "indicadores") {

        const resposta =

          await consultarPerformance(

            solicitacao.consulta

          );

        resultadoFinal = resposta.resultado;

        console.log(

          "[INDICADORES] Consulta direta realizada."

        );

      } else {

        // ================================
        // MODALIDADES: ANÁLISE E IA
        // ================================

        const resposta =

          await processarPergunta(

            solicitacao.pergunta,

            {

              usarIA:

                solicitacao.modo === "ia"

            }

          );

        resultadoFinal = resposta.resultado;

        console.log(

          "Sucesso:",

          resposta.sucesso

        );

        console.log(

          "Consulta:",

          resposta.consulta

        );

        console.log(

          "Origem da interpretação:",

          resposta.origem

        );

        console.log(

          "Origem da análise:",

          resposta.origemAnalise

        );

        console.log(

          "Contextualizada:",

          resposta.contextualizada

        );

        // ================================
        // INFORMAR FALLBACK DA IA
        // ================================

        if (

          resposta.sucesso &&

          solicitacao.modo === "ia" &&

          !resposta.contextualizada

        ) {

          resultadoFinal +=

            "\n\n⚠️ _A contextualização com IA está indisponível. A análise determinística foi preservada._";

          console.log(

            "Motivo do fallback:",

            resposta.motivoContextualizacao

          );
        }
      }

      // ==================================
      // ENVIAR RESPOSTA AO SLACK
      // ==================================

      await respond({

        response_type: "ephemeral",

        replace_original: true,

        text: resultadoFinal

      });

      // ==================================
      // REGISTRAR TEMPO DE EXECUÇÃO
      // ==================================

      const tempoExecucao =

        ((Date.now() - inicio) / 1000)

          .toFixed(2);

      console.log(

        "Tempo de execução:",

        `${tempoExecucao}s`

      );

      console.log(

        "Cache:",

        estatisticasCache()

      );

      console.log(

        "Status do interpretador:",

        statusInterpretador()

      );

      console.log(

        "SOLICITAÇÃO FINALIZADA!"

      );

      console.log("================================");

    } catch (erro) {

      console.error(

        "ERRO NA CONSULTA:",

        erro.message

      );

      await respond({

        response_type: "ephemeral",

        text:

          "❌ Não foi possível processar a solicitação. Tente novamente ou utilize `/performance ajuda`."

      });
    }
  }
);

// ========================================
// INICIAR SERVIDOR
// ========================================

async function iniciarServidor() {

  try {

    await slackApp.start();

    console.log("================================");

    console.log("SLACK SOCKET MODE CONECTADO!");

    console.log("================================");

    app.listen(PORT, () => {

      console.log(

        "SERVIDOR DE PERFORMANCE - ARCO"

      );

      console.log("Versão: 3.0");

      console.log(

        `Servidor iniciado na porta ${PORT}`

      );

      console.log(

        `Acesse: http://localhost:${PORT}`

      );

      console.log("================================");

      console.log("MODALIDADES DISPONÍVEIS:");

      console.log("• Indicadores");

      console.log("• Análise executiva");

      console.log("• Contextualização com IA");

      console.log("• Linguagem natural");

      console.log("================================");

    });

  } catch (erro) {

    console.error(

      "ERRO AO INICIAR:",

      erro.message

    );

    process.exit(1);
  }
}

iniciarServidor();

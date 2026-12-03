
require("dotenv").config();

const express = require("express");
const { App } = require("@slack/bolt");

// ========================================
// IMPORTAÇÕES - GOOGLE SHEETS E IA
// ========================================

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
// IMPORTAÇÕES - METABASE
// ========================================

const {
  obterLinkDashboard
} = require("./metabase");

const {
  executarIndicador
} = require("./comandos-metabase");

const {
  consultarPerformanceMetabase,
  analisarPerformanceMetabase,
  formatarAnaliseMetabase
} = require("./metabase-analise");

// ========================================
// IMPORTAÇÕES - CONSISTÊNCIA
// ========================================

const {
  validarConsistencia,
  formatarRelatorioConsistencia
} = require("./consistencia");

// ========================================
// CONFIGURAÇÕES DO SERVIDOR
// ========================================

const app = express();

const VERSAO = "4.0";

const PORT = Number(
  process.env.PORT || 3001
);

const slackApp = new App({

  token: process.env.SLACK_BOT_TOKEN,

  appToken: process.env.SLACK_APP_TOKEN,

  socketMode: true

});

// ========================================
// REGIÕES AUTORIZADAS
// ========================================

const REGIOES = [

  "Sul",
  "Sudeste",
  "Norte",
  "Nordeste",
  "Centro-Oeste"

];

// ========================================
// COMANDOS DIRETOS
// ========================================

const COMANDOS_DIRETOS = new Map([

  ["resumo", "resumo"],

  ["criticos", "criticos"],

  ...REGIOES.map(regiao => [

    `regiao ${regiao.toLowerCase()}`,

    `regiao ${regiao}`

  ])

]);

// ========================================
// INDICADORES ADICIONAIS DO METABASE
// ========================================

const INDICADORES_METABASE = new Set([

  "contratos",

  "receita",

  "renovacao",

  "conversao",

  "professores"

]);

// ========================================
// NORMALIZAR TEXTO
// ========================================

function normalizarTexto(texto) {

  return String(texto || "")

    .normalize("NFD")

    .replace(/[\u0300-\u036f]/g, "")

    .toLowerCase()

    .replace(/\s+/g, " ")

    .trim();

}

// ========================================
// FORMATAR NÚMEROS
// ========================================

function formatarNumero(valor) {

  return valor.toLocaleString("pt-BR");

}

function formatarPercentual(valor) {

  return valor.toLocaleString("pt-BR", {

    minimumFractionDigits: 2,

    maximumFractionDigits: 2

  }) + "%";

}

// ========================================
// ESCAPAR TEXTO PARA SLACK
// ========================================

function escaparSlack(valor) {

  return String(valor)

    .replace(/&/g, "&amp;")

    .replace(/</g, "&lt;")

    .replace(/>/g, "&gt;");

}

// ========================================
// IDENTIFICAR COMANDOS DO METABASE
// ========================================

function identificarComandoMetabase(texto) {

  const comando = normalizarTexto(texto);

  // METABASE SEM ARGUMENTOS

  if (!comando) {

    return {

      modo: "metabase_indicadores",

      consulta: "resumo"

    };
  }

  // ANÁLISE EXECUTIVA

  if (
    comando === "analise" ||
    comando.startsWith("analise ")
  ) {

    const argumento = comando

      .replace(/^analise(?:\s+|$)/, "")

      .trim() || "resumo";

    if (COMANDOS_DIRETOS.has(argumento)) {

      return {

        modo: "metabase_analise",

        consulta:
          COMANDOS_DIRETOS.get(argumento)

      };
    }

    return {

      modo: "comando_invalido"

    };
  }

  // RESUMO, REGIÃO E CRÍTICOS

  if (COMANDOS_DIRETOS.has(comando)) {

    return {

      modo: "metabase_indicadores",

      consulta:
        COMANDOS_DIRETOS.get(comando)

    };
  }

  // INDICADORES EMPRESARIAIS

  if (INDICADORES_METABASE.has(comando)) {

    return {

      modo: "metabase_kpi",

      indicador: comando

    };
  }

  // COMANDO NÃO AUTORIZADO

  return {

    modo: "comando_invalido"

  };
}

// ========================================
// IDENTIFICAR MODALIDADE PRINCIPAL
// ========================================

function identificarModalidade(texto) {

  const entrada = String(texto || "").trim();

  const normalizado =
    normalizarTexto(entrada);

  // COMANDO VAZIO

  if (!entrada) {

    return {

      modo: "indicadores",

      consulta: "resumo"

    };
  }

  // AJUDA

  if (
    normalizado === "ajuda" ||
    normalizado === "help"
  ) {

    return {

      modo: "ajuda"

    };
  }

  // DASHBOARD

  if (normalizado === "dashboard") {

    return {

      modo: "dashboard"

    };
  }

  // CONSISTÊNCIA DE DADOS

  if (normalizado === "consistencia") {

    return {

      modo: "consistencia"

    };
  }

  // METABASE

  if (
    normalizado === "metabase" ||
    normalizado.startsWith("metabase ")
  ) {

    const argumento = normalizado

      .replace(/^metabase(?:\s+|$)/, "")

      .trim();

    return identificarComandoMetabase(
      argumento
    );
  }

  // CONTEXTUALIZAÇÃO COM IA

  if (/^ia(?:\s|$)/i.test(entrada)) {

    return {

      modo: "ia",

      pergunta: entrada

        .replace(/^ia(?:\s+|$)/i, "")

        .trim() || "resumo"

    };
  }

  // ANÁLISE EXECUTIVA

  if (/^an[aá]lise(?:\s|$)/i.test(entrada)) {

    return {

      modo: "analise",

      pergunta: entrada

        .replace(/^an[aá]lise(?:\s+|$)/i, "")

        .trim() || "resumo"

    };
  }

  // GOOGLE SHEETS - CONSULTA DIRETA

  if (COMANDOS_DIRETOS.has(normalizado)) {

    return {

      modo: "indicadores",

      consulta:
        COMANDOS_DIRETOS.get(normalizado)

    };
  }

  // LINGUAGEM NATURAL

  return {

    modo: "analise",

    pergunta: entrada

  };
}

// ========================================
// MENU DE AJUDA
// ========================================

function gerarMensagemAjuda() {

  return [

    "📘 *ASSISTENTE DE PERFORMANCE — ARCO EDUCAÇÃO*",

    `Versão ${VERSAO}`,

    "",

    "*1. GOOGLE SHEETS — INDICADORES*",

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

    "*4. LINGUAGEM NATURAL*",

    "`/performance Como está nossa performance geral?`",

    "`/performance Quantas renovações foram realizadas no Sul?`",

    "",

    "*5. METABASE — PERFORMANCE*",

    "`/performance metabase resumo`",

    "`/performance metabase regiao Sul`",

    "`/performance metabase regiao Nordeste`",

    "`/performance metabase criticos`",

    "",

    "*6. METABASE — INDICADORES EMPRESARIAIS*",

    "`/performance metabase contratos`",

    "`/performance metabase receita`",

    "`/performance metabase renovacao`",

    "`/performance metabase conversao`",

    "`/performance metabase professores`",

    "",

    "*7. METABASE — ANÁLISE EXECUTIVA*",

    "`/performance metabase analise resumo`",

    "`/performance metabase analise regiao Nordeste`",

    "`/performance metabase analise criticos`",

    "",

    "*8. QUALIDADE DE DADOS E DASHBOARD*",

    "`/performance consistencia`",

    "`/performance dashboard`",

    "",

    "ℹ️ Consultas diretas não utilizam IA.",

    "ℹ️ Consultas do Metabase utilizam PostgreSQL.",

    "ℹ️ Perguntas livres podem utilizar Gemini.",

    "ℹ️ O modo IA contextualiza a análise.",

    "ℹ️ Em caso de indisponibilidade da contextualização, a análise original será preservada.",

    "ℹ️ Os comandos do Metabase utilizam consultas previamente autorizadas."

  ].join("\n");
}

// ========================================
// MENSAGENS DE PROCESSAMENTO
// ========================================

function gerarMensagemProcessamento(modo) {

  const mensagens = {

    indicadores:

      "⏳ Consultando indicadores no Google Sheets...",

    analise:

      "📊 Consultando dados e executando o motor analítico...",

    ia:

      "🤖 Consultando dados e contextualizando a análise com inteligência artificial...",

    metabase_indicadores:

      "🗄️ Consultando indicadores no Metabase...",

    metabase_kpi:

      "📊 Consultando indicador empresarial no Metabase...",

    metabase_analise:

      "📈 Consultando Metabase e executando análise executiva...",

    consistencia:

      "🔍 Comparando Google Sheets e Metabase..."

  };

  return mensagens[modo] ||

    "⏳ Processando solicitação...";

}

// ========================================
// FORMATAR INDICADORES DO METABASE
// ========================================

function formatarPerformanceMetabase(resposta) {

  const dados = resposta.dados;

  const mensagens = [

    "📊 *PERFORMANCE — METABASE*",

    ""

  ];

  // ======================================
  // RESUMO GERAL
  // ======================================

  if (resposta.tipo === "resumo") {

    mensagens.push(

      "*RESUMO CONSOLIDADO*",

      "",

      `Meta total: ${formatarNumero(dados.metaTotal)}`,

      `Realizado: ${formatarNumero(dados.realizadoTotal)}`,

      `Atingimento: ${formatarPercentual(dados.atingimento)}`,

      `Gap: ${formatarNumero(dados.gap)}`,

      `Pendências regionais: ${formatarNumero(dados.pendenciasRegionais)}`,

      `Excedentes regionais: ${formatarNumero(dados.excedentesRegionais)}`,

      `Regiões monitoradas: ${dados.totalRegioes}`,

      `Regiões críticas: ${dados.totalRegioesCriticas}`,

      "",

      "*RANKING DE ATINGIMENTO*",

      ""

    );

    dados.rankingAtingimento.forEach(
      (regiao, indice) => {

        mensagens.push(

          `${indice + 1}º — *${escaparSlack(regiao.regiao)}*`,

          `Meta: ${formatarNumero(regiao.meta)}`,

          `Realizado: ${formatarNumero(regiao.realizado)}`,

          `Atingimento: ${formatarPercentual(regiao.atingimento)}`,

          `Gap: ${formatarNumero(regiao.gap)}`,

          ""

        );
      }
    );

  // ======================================
  // CONSULTA REGIONAL
  // ======================================

  } else if (resposta.tipo === "regiao") {

    mensagens.push(

      `*REGIÃO — ${escaparSlack(dados.regiao.toUpperCase())}*`,

      "",

      `Meta: ${formatarNumero(dados.meta)}`,

      `Realizado: ${formatarNumero(dados.realizado)}`,

      `Atingimento: ${formatarPercentual(dados.atingimento)}`,

      `Gap: ${formatarNumero(dados.gap)}`,

      `Pendências: ${formatarNumero(dados.pendente)}`,

      `Excedentes: ${formatarNumero(dados.excedente)}`,

      `Participação nas pendências: ${formatarPercentual(dados.participacaoGap)}`,

      "",

      dados.critica

        ? "⚠️ Status: REGIÃO CRÍTICA"

        : "✅ Status: ACIMA OU NO LIMITE DE CRITICIDADE",

      `Limite de criticidade: ${dados.limiteCriticidade}%`,

      ""

    );

  // ======================================
  // REGIÕES CRÍTICAS
  // ======================================

  } else if (resposta.tipo === "criticos") {

    mensagens.push(

      "*REGIÕES CRÍTICAS*",

      "",

      `Limite de criticidade: ${dados.limiteCriticidade}%`,

      `Regiões monitoradas: ${dados.totalRegioes}`,

      `Regiões críticas: ${dados.totalRegioesCriticas}`,

      ""

    );

    if (dados.regioes.length === 0) {

      mensagens.push(

        "✅ Nenhuma região crítica encontrada.",

        ""

      );

    } else {

      const ranking = [...dados.regioes].sort(

        (a, b) =>

          b.pendente - a.pendente ||

          a.atingimento - b.atingimento

      );

      ranking.forEach((regiao, indice) => {

        mensagens.push(

          `${indice + 1}º — *${escaparSlack(regiao.regiao)}*`,

          `Meta: ${formatarNumero(regiao.meta)}`,

          `Realizado: ${formatarNumero(regiao.realizado)}`,

          `Atingimento: ${formatarPercentual(regiao.atingimento)}`,

          `Pendências: ${formatarNumero(regiao.pendente)}`,

          ""

        );
      });
    }

  } else {

    throw new Error(
      "Tipo de resposta do Metabase inválido."
    );
  }

  // ======================================
  // IDENTIFICAR FONTE DOS DADOS
  // ======================================

  mensagens.push(

    "🗄️ *FONTE DOS DADOS*",

    "PostgreSQL via Metabase",

    `Pergunta: ${escaparSlack(resposta.metadados.nome)}`,

    `ID da pergunta: ${resposta.metadados.perguntaId}`,

    `<${resposta.metadados.link}|Visualizar consulta no Metabase>`,

    "",

    "_A criticidade representa o atingimento da meta total, não necessariamente atraso no cronograma._"

  );

  return mensagens.join("\n");
}

// ========================================
// FORMATAR LINK DO DASHBOARD
// ========================================

function gerarMensagemDashboard() {

  const link = obterLinkDashboard();

  return [

    "📊 *DASHBOARD DE PLANEJAMENTO E PERFORMANCE*",

    "",

    "Arco Educação — Ambiente de treinamento",

    "",

    "Indicadores disponíveis:",

    "• Metas e renovações por região",

    "• Total de contratos renovados",

    "• Receita anual renovada",

    "• Taxa de renovação",

    "• Conversão comercial",

    "• Participação dos professores",

    "",

    `<${link}|Abrir dashboard no Metabase>`,

    "",

    "_O acesso ao dashboard depende da disponibilidade do Metabase e das permissões do usuário._"

  ].join("\n");
}

// ========================================
// PROCESSAR SOLICITAÇÃO
// ========================================

async function executarSolicitacao(solicitacao) {

  switch (solicitacao.modo) {

    // AJUDA

    case "ajuda":

      return gerarMensagemAjuda();

    // DASHBOARD

    case "dashboard":

      return gerarMensagemDashboard();

    // COMANDO INVÁLIDO

    case "comando_invalido":

      return [

        "⚠️ *Comando do Metabase não reconhecido.*",

        "",

        "Utilize `/performance ajuda` para consultar os comandos disponíveis."

      ].join("\n");

    // GOOGLE SHEETS

    case "indicadores": {

      const resposta =
        await consultarPerformance(
          solicitacao.consulta
        );

      console.log(
        "[INDICADORES] Google Sheets."
      );

      return resposta.resultado;
    }

    // METABASE - INDICADORES REGIONAIS

    case "metabase_indicadores": {

      const resposta =
        await consultarPerformanceMetabase(
          solicitacao.consulta
        );

      return formatarPerformanceMetabase(
        resposta
      );
    }

    // METABASE - KPIs EMPRESARIAIS

    case "metabase_kpi": {

      return await executarIndicador(
        solicitacao.indicador
      );
    }

    // METABASE - ANÁLISE EXECUTIVA

    case "metabase_analise": {

      const analise =
        await analisarPerformanceMetabase(
          solicitacao.consulta
        );

      return formatarAnaliseMetabase(
        analise
      );
    }

    // AUDITORIA DE CONSISTÊNCIA

    case "consistencia": {

      const relatorio =
        await validarConsistencia();

      return formatarRelatorioConsistencia(
        relatorio
      );
    }

    // ANÁLISE E IA - GOOGLE SHEETS

    case "analise":

    case "ia": {

      const resposta =
        await processarPergunta(

          solicitacao.pergunta,

          {

            usarIA:
              solicitacao.modo === "ia"

          }

        );

      let resultado = resposta.resultado;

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

      // FALLBACK DA CONTEXTUALIZAÇÃO

      if (

        resposta.sucesso &&

        solicitacao.modo === "ia" &&

        !resposta.contextualizada

      ) {

        resultado +=

          "\n\n⚠️ _A contextualização com IA está indisponível. A análise determinística foi preservada._";

        console.log(

          "Motivo do fallback:",

          resposta.motivoContextualizacao

        );
      }

      return resultado;
    }

    default:

      throw new Error(
        "Modalidade não suportada."
      );
  }
}

// ========================================
// TRATAMENTO DE ERROS
// ========================================

function gerarMensagemErro(modo) {

  if (modo === "consistencia") {

    return [

      "❌ *Não foi possível concluir a auditoria de consistência.*",

      "",

      "Verifique a disponibilidade do Google Apps Script e do Metabase.",

      "Nenhuma conclusão de consistência foi emitida."

    ].join("\n");
  }

  if (modo?.startsWith("metabase_")) {

    return [

      "❌ *Não foi possível consultar o Metabase.*",

      "",

      "Verifique:",

      "• Disponibilidade do Metabase e PostgreSQL.",

      "• Configuração e permissões da chave de API.",

      "• Estrutura e disponibilidade da consulta.",

      "",

      "Como alternativa, utilize `/performance resumo` para consultar os indicadores do Google Sheets."

    ].join("\n");
  }

  return [

    "❌ Não foi possível processar a solicitação.",

    "",

    "Tente novamente ou utilize `/performance ajuda`."

  ].join("\n");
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

    versao: VERSAO,

    fontesConfiguradas: [

      "Google Sheets",

      "Metabase / PostgreSQL"

    ],

    funcionalidades: [

      "Indicadores",

      "Análise executiva",

      "Contextualização com IA",

      "Linguagem natural",

      "Consultas Metabase",

      "Consistência de dados",

      "Dashboard"

    ],

    data: new Date().toISOString()

  });
});

// ========================================
// COMANDO PRINCIPAL DO SLACK
// ========================================

slackApp.command(

  "/performance",

  async ({ command, ack, respond }) => {

    // CONFIRMAR RECEBIMENTO IMEDIATAMENTE

    await ack();

    const inicio = Date.now();

    let solicitacao;

    let processamentoEnviado = false;

    try {

      solicitacao =
        identificarModalidade(command.text);

      console.log("\n================================");

      console.log("COMANDO RECEBIDO DO SLACK");

      console.log("Comando:", command.command);

      console.log("Texto:", command.text);

      console.log("Modo:", solicitacao.modo);

      console.log("================================");

      // COMANDOS QUE NÃO PRECISAM DE ESPERA

      const respostaImediata = [

        "ajuda",

        "dashboard",

        "comando_invalido"

      ].includes(solicitacao.modo);

      if (!respostaImediata) {

        await respond({

          response_type: "ephemeral",

          text: gerarMensagemProcessamento(
            solicitacao.modo
          )

        });

        processamentoEnviado = true;
      }

      // EXECUTAR SOLICITAÇÃO

      const resultadoFinal =
        await executarSolicitacao(
          solicitacao
        );

      if (
        typeof resultadoFinal !== "string" ||
        !resultadoFinal.trim()
      ) {

        throw new Error(
          "Resposta final inválida."
        );
      }

      // ENVIAR RESPOSTA FINAL

      await respond({

        response_type: "ephemeral",

        replace_original:
          processamentoEnviado,

        text: resultadoFinal

      });

      // MONITORAMENTO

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

      try {

        await respond({

          response_type: "ephemeral",

          replace_original:
            processamentoEnviado,

          text: gerarMensagemErro(
            solicitacao?.modo
          )

        });

      } catch (erroSlack) {

        console.error(

          "ERRO AO RESPONDER NO SLACK:",

          erroSlack.message

        );
      }
    }
  }
);

// ========================================
// INICIAR SERVIDOR
// ========================================

async function iniciarServidor() {

  try {

    if (

      !Number.isInteger(PORT) ||

      PORT <= 0 ||

      PORT > 65535

    ) {

      throw new Error(
        "PORT inválida no arquivo .env."
      );
    }

    await slackApp.start();

    console.log("================================");

    console.log("SLACK SOCKET MODE CONECTADO!");

    console.log("================================");

    const servidor = app.listen(PORT, () => {

      console.log(

        "SERVIDOR DE PERFORMANCE - ARCO"

      );

      console.log(`Versão: ${VERSAO}`);

      console.log(

        `Servidor iniciado na porta ${PORT}`

      );

      console.log(

        `Acesse: http://localhost:${PORT}`

      );

      console.log("================================");

      console.log("MODALIDADES DISPONÍVEIS:");

      console.log("• Indicadores Google Sheets");

      console.log("• Análise executiva");

      console.log("• Contextualização com IA");

      console.log("• Linguagem natural");

      console.log("• Indicadores Metabase");

      console.log("• KPIs empresariais");

      console.log("• Análise executiva Metabase");

      console.log("• Auditoria de consistência");

      console.log("• Dashboard");

      console.log("================================");

    });

    servidor.on("error", erro => {

      console.error(

        "ERRO NO SERVIDOR HTTP:",

        erro.message

      );

      process.exit(1);

    });

  } catch (erro) {

    console.error(

      "ERRO AO INICIAR:",

      erro.message

    );

    process.exit(1);
  }
}

// ========================================
// EXPORTAÇÕES PARA TESTES
// ========================================

module.exports = {

  identificarModalidade,

  identificarComandoMetabase,

  gerarMensagemAjuda,

  formatarPerformanceMetabase,

  gerarMensagemDashboard,

  executarSolicitacao

};

// ========================================
// EXECUTAR SERVIDOR
// ========================================

if (require.main === module) {

  iniciarServidor();

}

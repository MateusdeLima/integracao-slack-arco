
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

const {
  consultarStatusSincronizacao,
  consultarHistoricoSincronizacao,
  simularSincronizacao,
  formatarRelatorioSincronizacao
} = require("./sincronizacao");

const {
  gerarRelatorioPerformance,
  publicarRelatorioAppsScript
} = require("./relatorios");

// ========================================
// CONFIGURAÇÕES DO SERVIDOR
// ========================================

const app = express();

const VERSAO = "4.0";

const CONFIG_AGENDAMENTO_SIMULACAO = Object.freeze({
  habilitado: false,
  intervaloMs: 60 * 60 * 1000
});

const CONFIG_AGENDAMENTO_RELATORIO = Object.freeze({
  habilitado: false,
  fusoHorario: "America/Sao_Paulo",
  intervaloMs: 60 * 1000
});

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

    "*9. SINCRONIZAÇÃO — SOMENTE CONSULTA E SIMULAÇÃO*",

    "`/sincronizacao status`",

    "`/sincronizacao simular`",

    "`/sincronizacao historico [limite]`",

    "`/sincronizacao ajuda`",

    "",

    "*10. RELATÓRIOS AUTOMATIZADOS*",

    "`/relatorio gerencial`",

    "`/relatorio executivo`",

    "`/relatorio enviar`",

    "`/relatorio ajuda`",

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
// COMANDOS DE SINCRONIZAÇÃO NO SLACK
// ========================================

function identificarComandoRelatorio(texto) {
  const comando = normalizarTexto(texto);

  if (
    !comando ||
    comando === "ajuda" ||
    comando === "help"
  ) {
    return { acao: "ajuda" };
  }

  if (
    ["gerencial", "executivo", "enviar"].includes(comando)
  ) {
    return { acao: comando };
  }

  return { acao: "invalido" };
}

function gerarAjudaRelatorio() {
  return [
    "*Relatórios automatizados de performance*",
    "`/relatorio gerencial` — gera e atualiza o relatório gerencial.",
    "`/relatorio executivo` — gera e atualiza o resumo executivo.",
    "`/relatorio enviar` — atualiza as abas e distribui pelo Slack e e-mail configurados.",
    "`/relatorio ajuda` — mostra estes comandos.",
    "O agendamento diário às 9h (America/Sao_Paulo), em dias úteis, está desativado."
  ].join("\n");
}

function identificarComandoSincronizacao(texto) {
  const partes = normalizarTexto(texto)
    .split(" ")
    .filter(Boolean);

  if (
    partes.length === 0 ||
    partes[0] === "ajuda" ||
    partes[0] === "help"
  ) {
    return { acao: "ajuda" };
  }

  if (
    ["status", "simular"].includes(partes[0]) &&
    partes.length === 1
  ) {
    return { acao: partes[0] };
  }

  if (
    partes[0] === "historico" &&
    partes.length <= 2
  ) {
    if (partes.length === 1) {
      return { acao: "historico", limite: 10 };
    }

    if (/^\d+$/.test(partes[1])) {
      const limite = Number(partes[1]);

      if (
        Number.isSafeInteger(limite) &&
        limite >= 1 &&
        limite <= 50
      ) {
        return { acao: "historico", limite };
      }
    }
  }

  return { acao: "invalido" };
}

function gerarAjudaSincronizacao() {
  return [
    "*Comandos de sincronização*",
    "`/sincronizacao status` — consulta configuração e bloqueio de escrita.",
    "`/sincronizacao simular` — extrai do Metabase e envia uma simulação autenticada; não grava os dados principais.",
    "`/sincronizacao historico [limite]` — consulta até 50 registros (padrão: 10).",
    "Agendamento automático de simulações: desativado por padrão.",
    "A escrita de produção não é disponibilizada por estes comandos."
  ].join("\n");
}

function formatarStatusSincronizacao(status) {
  const seguranca = status.seguranca || {};
  const ultimaExecucao = status.ultimaExecucao;

  return [
    "📡 *STATUS DA SINCRONIZAÇÃO*",
    `Versão do motor: ${escaparSlack(status.versao || "-")}`,
    `Protocolo: ${escaparSlack(seguranca.versaoProtocolo || "-")}`,
    `Escrita de produção: ${status.escritaHabilitada ? "HABILITADA" : "BLOQUEADA"}`,
    `HMAC configurado: ${seguranca.hmacConfigurado ? "SIM" : "NÃO"}`,
    `Aprovação obrigatória: ${seguranca.aprovacaoObrigatoria ? "SIM" : "NÃO"}`,
    `Nonce obrigatório: ${seguranca.nonceObrigatorio ? "SIM" : "NÃO"}`,
    `Validação do cliente: ${escaparSlack(status.validacaoCliente?.classificacao || "-")}`,
    `Último registro: ${ultimaExecucao ? escaparSlack(ultimaExecucao.status || "-") : "nenhum"}`
  ].join("\n");
}

function formatarHistoricoSincronizacao(historico) {
  if (!Array.isArray(historico) || historico.length === 0) {
    return "📚 *HISTÓRICO DA SINCRONIZAÇÃO*\nNenhum registro encontrado.";
  }

  const linhas = [
    "📚 *HISTÓRICO DA SINCRONIZAÇÃO*",
    ...historico.map(registro => {
      const id = escaparSlack(
        registro.id_sincronizacao || "-"
      );
      const status = escaparSlack(
        registro.status || "-"
      );
      const modo = escaparSlack(
        registro.modo || "-"
      );
      const data = escaparSlack(
        registro.data_inicio || "-"
      );

      return (
        `• ${data} | ${status} (${modo}) | ID: ${id} | ` +
        `extraídos: ${registro.registros_extraidos ?? "-"} | ` +
        `atualizados: ${registro.registros_atualizados ?? "-"}`
      );
    })
  ];

  return linhas.join("\n");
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
// COMANDOS DE SINCRONIZAÇÃO DO SLACK
// ========================================

slackApp.command(
  "/relatorio",
  async ({ command, ack, respond }) => {
    await ack();

    const solicitacao =
      identificarComandoRelatorio(command.text);

    if (solicitacao.acao === "ajuda") {
      await respond({
        response_type: "ephemeral",
        text: gerarAjudaRelatorio()
      });
      return;
    }

    if (solicitacao.acao === "invalido") {
      await respond({
        response_type: "ephemeral",
        text:
          "Comando inválido.\n\n" +
          gerarAjudaRelatorio()
      });
      return;
    }

    let processamentoEnviado = false;

    try {
      const mensagensProcessamento = {
        gerencial: "Consultando Metabase e gerando o relatório gerencial...",
        executivo: "Consultando Metabase e preparando o resumo executivo...",
        enviar:
          "Gerando os relatórios, atualizando as abas configuradas e enviando aos destinos autorizados..."
      };

      await respond({
        response_type: "ephemeral",
        text: mensagensProcessamento[solicitacao.acao]
      });
      processamentoEnviado = true;

      const relatorio =
        await gerarRelatorioPerformance();

      const acaoAppsScript =
        solicitacao.acao === "enviar"
          ? "distribuir"
          : "atualizar";

      const resultado =
        await publicarRelatorioAppsScript(
          acaoAppsScript,
          relatorio
        );

      if (!resultado.atualizado) {
        throw new Error(
          resultado.erro ||
          "As abas dos relatórios não foram atualizadas."
        );
      }

      let mensagem;

      if (solicitacao.acao === "gerencial") {
        mensagem =
          relatorio.textoGerencial +
          "\n\nAbas Relatorio_Gerencial e Resumo_Executivo atualizadas.";
      } else if (solicitacao.acao === "executivo") {
        mensagem =
          relatorio.textoExecutivo +
          "\n\nAbas Relatorio_Gerencial e Resumo_Executivo atualizadas.";
      } else {
        const slackEnviado =
          resultado.envios?.slack?.sucesso === true;
        const emailEnviado =
          resultado.envios?.email?.sucesso === true;

        mensagem = [
          resultado.sucesso
            ? "✅ Relatórios atualizados e distribuídos."
            : "⚠️ Relatórios atualizados, mas a distribuição ficou parcial.",
          `Slack configurado: ${slackEnviado ? "enviado" : "não confirmado"}.`,
          `E-mail autorizado: ${emailEnviado ? "enviado" : "não confirmado"}.`,
          "Não houve novas tentativas automáticas."
        ].join("\n");
      }

      await respond({
        response_type: "ephemeral",
        replace_original: processamentoEnviado,
        text: mensagem
      });
    } catch (erro) {
      console.error(
        "ERRO NO COMANDO DE RELATÓRIO:",
        erro.message
      );

      try {
        await respond({
          response_type: "ephemeral",
          replace_original: processamentoEnviado,
          text:
            "❌ Não foi possível concluir o relatório. " +
            "Confira a disponibilidade do Metabase e do Apps Script. " +
            "Nenhum reenvio automático foi realizado."
        });
      } catch (erroSlack) {
        console.error(
          "ERRO AO RESPONDER RELATÓRIO NO SLACK:",
          erroSlack.message
        );
      }
    }
  }
);

// ========================================
// COMANDOS DE SINCRONIZAÇÃO DO SLACK
// ========================================

slackApp.command(
  "/sincronizacao",
  async ({ command, ack, respond }) => {
    await ack();

    const solicitacao =
      identificarComandoSincronizacao(command.text);

    if (solicitacao.acao === "ajuda") {
      await respond({
        response_type: "ephemeral",
        text: gerarAjudaSincronizacao()
      });
      return;
    }

    if (solicitacao.acao === "invalido") {
      await respond({
        response_type: "ephemeral",
        text:
          "Comando inválido.\n\n" +
          gerarAjudaSincronizacao()
      });
      return;
    }

    let processamentoEnviado = false;

    try {
      const mensagensProcessamento = {
        status: "Consultando o status da sincronização...",
        simular:
          "Executando uma simulação autenticada. Nenhuma escrita de produção será solicitada...",
        historico: "Consultando o histórico da sincronização..."
      };

      await respond({
        response_type: "ephemeral",
        text: mensagensProcessamento[solicitacao.acao]
      });
      processamentoEnviado = true;

      let mensagem;

      if (solicitacao.acao === "status") {
        const status =
          await consultarStatusSincronizacao();

        if (!status.sucesso) {
          throw new Error(
            status.erro ||
            status.mensagem ||
            "O servidor não confirmou o status."
          );
        }

        mensagem =
          formatarStatusSincronizacao(status);
      } else if (solicitacao.acao === "simular") {
        const resultado =
          await simularSincronizacao();

        mensagem =
          formatarRelatorioSincronizacao(resultado);

        if (!resultado.sucesso) {
          mensagem +=
            "\n\nConfira o histórico antes de repetir. " +
            "Nenhuma tentativa automática será feita.";
        }
      } else {
        const resultado =
          await consultarHistoricoSincronizacao(
            solicitacao.limite
          );

        if (!resultado.sucesso) {
          throw new Error(
            resultado.erro ||
            resultado.mensagem ||
            "O servidor não confirmou o histórico."
          );
        }

        mensagem =
          formatarHistoricoSincronizacao(
            resultado.historico
          );
      }

      await respond({
        response_type: "ephemeral",
        replace_original: processamentoEnviado,
        text: mensagem
      });
    } catch (erro) {
      console.error(
        "ERRO NO COMANDO DE SINCRONIZAÇÃO:",
        erro.message
      );

      const orientacao =
        solicitacao.acao === "simular"
          ? " Confira o histórico antes de repetir; nenhuma nova tentativa automática foi feita."
          : "";

      try {
        await respond({
          response_type: "ephemeral",
          replace_original: processamentoEnviado,
          text:
            "❌ Não foi possível confirmar a solicitação de sincronização." +
            orientacao
        });
      } catch (erroSlack) {
        console.error(
          "ERRO AO RESPONDER SINCRONIZAÇÃO NO SLACK:",
          erroSlack.message
        );
      }
    }
  }
);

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
// AGENDAMENTO OPCIONAL DE SIMULAÇÃO
// ========================================

function iniciarAgendamentoSimulacao() {
  if (!CONFIG_AGENDAMENTO_SIMULACAO.habilitado) {
    console.log(
      "[AGENDAMENTO] Simulação automática desativada."
    );
    return;
  }

  const agendarProximaSimulacao = () => {
    setTimeout(async () => {
      try {
        const resultado =
          await simularSincronizacao();

        if (
          resultado.sucesso !== true ||
          resultado.historicoRegistrado !== true
        ) {
          throw new Error(
            "Simulação ou registro no histórico não confirmado."
          );
        }

        console.log(
          "[AGENDAMENTO] Simulação concluída e registrada."
        );

        agendarProximaSimulacao();
      } catch (erro) {
        console.error(
          "[AGENDAMENTO] Simulação interrompida; " +
          "não haverá repetição automática:",
          erro.message
        );
      }
    }, CONFIG_AGENDAMENTO_SIMULACAO.intervaloMs);
  };

  console.log(
    "[AGENDAMENTO] Simulação ativada; intervalo: " +
    `${CONFIG_AGENDAMENTO_SIMULACAO.intervaloMs / 60000} minutos.`
  );
  agendarProximaSimulacao();
}

function obterHorarioLocalRelatorios(agora = new Date()) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: CONFIG_AGENDAMENTO_RELATORIO.fusoHorario,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(agora);

  const valores = Object.fromEntries(
    partes.map(parte => [parte.type, parte.value])
  );

  return {
    dia: `${valores.year}-${valores.month}-${valores.day}`,
    semana: valores.weekday,
    hora: Number(valores.hour),
    minuto: Number(valores.minute)
  };
}

async function iniciarAgendamentoRelatorios() {
  if (!CONFIG_AGENDAMENTO_RELATORIO.habilitado) {
    console.log(
      "[RELATÓRIOS] Agendamento diário desativado."
    );
    return;
  }

  try {
    const verificacao =
      await publicarRelatorioAppsScript(
        "verificar_agendamento"
      );

    if (
      verificacao.sucesso !== true ||
      verificacao.agendamentoSeguro !== true
    ) {
      console.error(
        "[RELATÓRIOS] Agendamento não iniciado: " +
        "há gatilho existente ou a verificação remota falhou."
      );
      return;
    }
  } catch (erro) {
    console.error(
      "[RELATÓRIOS] Agendamento não iniciado; " +
      "não foi possível verificar gatilhos existentes:",
      erro.message
    );
    return;
  }

  let ultimoDiaAgendado = null;

  const verificarHorario = async () => {
    const horario =
      obterHorarioLocalRelatorios();

    const diaUtil =
      ["Mon", "Tue", "Wed", "Thu", "Fri"]
        .includes(horario.semana);

    if (
      diaUtil &&
      horario.hora === 9 &&
      horario.minuto <= 5 &&
      ultimoDiaAgendado !== horario.dia
    ) {
      ultimoDiaAgendado = horario.dia;

      try {
        const relatorio =
          await gerarRelatorioPerformance();

        const resultado =
          await publicarRelatorioAppsScript(
            "distribuir_agendado",
            relatorio
          );

        if (
          resultado.sucesso !== true ||
          resultado.atualizado !== true
        ) {
          throw new Error(
            "Geração ou distribuição diária não confirmada."
          );
        }

        console.log(
          "[RELATÓRIOS] Relatório diário atualizado e distribuído."
        );
      } catch (erro) {
        console.error(
          "[RELATÓRIOS] Falha no agendamento de hoje; " +
          "não haverá repetição automática:",
          erro.message
        );
      }
    }

    setTimeout(
      verificarHorario,
      CONFIG_AGENDAMENTO_RELATORIO.intervaloMs
    );
  };

  console.log(
    "[RELATÓRIOS] Agendamento ativo: dias úteis às 9h " +
    `(${CONFIG_AGENDAMENTO_RELATORIO.fusoHorario}).`
  );
  verificarHorario();
}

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

    iniciarAgendamentoSimulacao();
    iniciarAgendamentoRelatorios();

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

  identificarComandoRelatorio,

  identificarComandoSincronizacao,

  gerarMensagemAjuda,

  gerarAjudaRelatorio,

  gerarAjudaSincronizacao,

  formatarStatusSincronizacao,

  formatarHistoricoSincronizacao,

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

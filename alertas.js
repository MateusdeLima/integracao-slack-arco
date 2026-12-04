const {
  consultarPerformanceMetabase
} = require("./metabase-analise");

const {
  obterLinkDashboard
} = require("./metabase");

const {
  CONFIGURACAO_ANALISE,
  classificarPerformance,
  gerarAnalisePerformance
} = require("./analise");

function exigirAlerta(condicao, mensagem) {
  if (!condicao) {
    throw new Error(mensagem);
  }
}

function escaparSlackAlerta(valor) {
  return String(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function formatarDataAlerta(valor) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(valor));
}

function validarRespostaAlertas(resposta) {
  exigirAlerta(
    resposta &&
    resposta.sucesso === true &&
    resposta.tipo === "resumo" &&
    resposta.dados &&
    typeof resposta.dados === "object",
    "Consulta regional do Metabase indisponível ou inválida."
  );

  const dados = resposta.dados;
  exigirAlerta(
    Number.isFinite(dados.metaTotal) &&
    dados.metaTotal > 0 &&
    Number.isFinite(dados.realizadoTotal) &&
    dados.realizadoTotal >= 0 &&
    Number.isFinite(dados.atingimento) &&
    dados.atingimento >= 0 &&
    Number.isFinite(dados.gap) &&
    Math.abs(dados.gap - (dados.metaTotal - dados.realizadoTotal)) < 0.02 &&
    Math.abs(
      dados.atingimento -
      dados.realizadoTotal / dados.metaTotal * 100
    ) < 0.02,
    "Indicadores consolidados inválidos; nenhum alerta foi gerado."
  );
  exigirAlerta(
    dados.limiteCriticidade ===
      CONFIGURACAO_ANALISE.limiteCriticidade &&
    Array.isArray(dados.regioes) &&
    dados.regioes.length > 0,
    "Regiões ou limite de criticidade incompatíveis com o motor analítico."
  );
  exigirAlerta(
    typeof resposta.data === "string" &&
    Number.isFinite(Date.parse(resposta.data)),
    "Data de referência dos dados indisponível ou inválida."
  );

  const nomes = new Set();
  for (const regiao of dados.regioes) {
    exigirAlerta(
      regiao &&
      typeof regiao.regiao === "string" &&
      regiao.regiao.trim() &&
      Number.isFinite(regiao.meta) &&
      regiao.meta > 0 &&
      Number.isFinite(regiao.realizado) &&
      regiao.realizado >= 0 &&
      Number.isFinite(regiao.atingimento) &&
      regiao.atingimento >= 0,
      "Dados regionais inválidos; nenhum alerta foi gerado."
    );

    const chave = regiao.regiao
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
    exigirAlerta(
      !nomes.has(chave),
      "Há regiões duplicadas; nenhum alerta foi gerado."
    );
    nomes.add(chave);
  }
}

function montarMensagemAlerta(alerta, contexto) {
  const linhas = [
    "🚨 *ALERTA PROATIVO DE PERFORMANCE*",
    "",
    `*${escaparSlackAlerta(alerta.classificacao)} — ${escaparSlackAlerta(alerta.indicador)}*`,
    `Valor atual: ${alerta.valorAtual.toFixed(2).replace(".", ",")}%`,
    `Limite configurado: <${alerta.limiteConfigurado}%`,
    ...(alerta.regiao
      ? [`Região: ${escaparSlackAlerta(alerta.regiao)}`]
      : []),
    "",
    "*Regiões prioritárias por pendências*",
    ...(contexto.prioridades.length
      ? contexto.prioridades.map((item, indice) =>
          `${indice + 1}. ${escaparSlackAlerta(item.regiao)} — ` +
          `${item.pendente.toLocaleString("pt-BR")} pendentes`
        )
      : ["Nenhuma pendência regional prioritária calculada."]),
    `Concentração das prioridades: ${contexto.concentracao.toFixed(2).replace(".", ",")}%`,
    "",
    "*Recomendações*",
    ...contexto.recomendacoes.map(
      (item, indice) =>
        `${indice + 1}. ${escaparSlackAlerta(item)}`
    ),
    "",
    `Consulta ao Metabase: ${formatarDataAlerta(contexto.dataDados)} (America/Sao_Paulo)`,
    `Verificação: ${formatarDataAlerta(contexto.dataVerificacao)} (America/Sao_Paulo)`,
    `Fonte: ${escaparSlackAlerta(contexto.fonte)}`
  ];

  if (contexto.dashboardUrl) {
    linhas.push(
      `<${contexto.dashboardUrl}|Abrir no Metabase>`
    );
  }

  return linhas.join("\n");
}

function montarMensagemAlertas(alertas, contexto) {
  if (alertas.length === 0) {
    return "Nenhum alerta crítico ou muito crítico identificado.";
  }
  return alertas
    .map(alerta =>
      alerta.mensagem ||
      montarMensagemAlerta(alerta, contexto)
    )
    .join("\n\n");
}

async function gerarAlertasPerformance(opcoes = {}) {
  const consultar =
    opcoes.consultarPerformance ||
    (() => consultarPerformanceMetabase("resumo"));
  const analisar =
    opcoes.gerarAnalise ||
    gerarAnalisePerformance;
  const classificar =
    opcoes.classificarPerformance ||
    classificarPerformance;

  const resposta = await consultar();
  validarRespostaAlertas(resposta);

  const analise = analisar(resposta);
  const dados = resposta.dados;
  const prioridades = analise.prioridades.map(item => ({
    regiao: item.regiao,
    pendente: item.pendente,
    atingimento: item.atingimento,
    classificacao: item.classificacao
  }));
  const contexto = {
    dataVerificacao: new Date(
      opcoes.agora || Date.now()
    ).toISOString(),
    dataDados: resposta.data,
    fonte: "PostgreSQL via Metabase",
    dashboardUrl: resposta.metadados?.link || null,
    prioridades,
    concentracao:
      analise.indicadores.concentracaoPrioridades,
    recomendacoes: analise.recomendacoes
  };

  if (
    typeof opcoes.obterLinkDashboard === "function" ||
    process.env.METABASE_DASHBOARD_ID
  ) {
    try {
      const link = (opcoes.obterLinkDashboard || obterLinkDashboard)();
      if (typeof link === "string" && link.trim()) {
        contexto.dashboardUrl = link;
      }
    } catch {
      // The Metabase question link remains available when no dashboard is configured.
    }
  }

  const alertas = [];
  const adicionarAlerta = ({
    chave,
    classificacao,
    indicador,
    regiao,
    valorAtual
  }) => {
    const limiteConfigurado =
      classificacao === "MUITO CRÍTICO"
        ? CONFIGURACAO_ANALISE.muitoCritico
        : CONFIGURACAO_ANALISE.limiteCriticidade;

    alertas.push({
      chave,
      classificacao,
      indicador,
      regiao: regiao || "",
      valorAtual,
      limiteConfigurado,
      unidade: "%",
      dataDados: contexto.dataDados,
      fonte: contexto.fonte,
      dashboardUrl: contexto.dashboardUrl
    });
  };

  const classificacaoConsolidada =
    classificar(dados.atingimento);
  if (
    classificacaoConsolidada === "CRÍTICO" ||
    classificacaoConsolidada === "MUITO CRÍTICO"
  ) {
    adicionarAlerta({
      chave: "atingimento_consolidado",
      classificacao: classificacaoConsolidada,
      indicador: "Atingimento consolidado",
      valorAtual: dados.atingimento
    });
  }

  for (const regiao of dados.regioes) {
    const classificacao = classificar(regiao.atingimento);
    if (
      classificacao !== "CRÍTICO" &&
      classificacao !== "MUITO CRÍTICO"
    ) {
      continue;
    }

    const chaveRegiao = regiao.regiao
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
    adicionarAlerta({
      chave: `atingimento_regional:${chaveRegiao}`,
      classificacao,
      indicador: "Atingimento regional",
      regiao: regiao.regiao,
      valorAtual: regiao.atingimento
    });
  }

  const alertasComMensagem = alertas.map(alerta => ({
    ...alerta,
    mensagem: montarMensagemAlerta(alerta, contexto)
  }));
  const textoLote =
    montarMensagemAlertas(alertasComMensagem, contexto);

  return {
    ...contexto,
    metaTotal: dados.metaTotal,
    realizadoTotal: dados.realizadoTotal,
    atingimento: dados.atingimento,
    gap: dados.gap,
    limiteCriticidade:
      CONFIGURACAO_ANALISE.limiteCriticidade,
    prioridades,
    concentracao: contexto.concentracao,
    recomendacoes: contexto.recomendacoes,
    alertas: alertasComMensagem,
    textoNotificacao: textoLote
  };
}

async function publicarAlertasAppsScript(
  acao,
  alertas,
  opcoes = {}
) {
  const ambiente = opcoes.ambiente || process.env;
  const requisitar = opcoes.fetch || global.fetch;

  exigirAlerta(
    typeof ambiente.APPS_SCRIPT_URL === "string" &&
    ambiente.APPS_SCRIPT_URL.trim() &&
    typeof ambiente.APPS_SCRIPT_API_KEY === "string" &&
    ambiente.APPS_SCRIPT_API_KEY.trim(),
    "Configuração do Apps Script incompleta."
  );
  exigirAlerta(
    [
      "status",
      "verificar",
      "enviar",
      "monitorar",
      "historico",
      "verificar_agendamento"
    ].includes(acao),
    "Ação de alertas inválida."
  );

  const payload = {
    apiKey: ambiente.APPS_SCRIPT_API_KEY,
    comando: "/alertas",
    acao
  };

  if (alertas) {
    Object.assign(payload, {
      dataVerificacao: alertas.dataVerificacao,
      dataDados: alertas.dataDados,
      fonte: alertas.fonte,
      dashboardUrl: alertas.dashboardUrl,
      prioridades: alertas.prioridades,
      concentracao: alertas.concentracao,
      recomendacoes: alertas.recomendacoes,
      metaTotal: alertas.metaTotal,
      realizadoTotal: alertas.realizadoTotal,
      atingimento: alertas.atingimento,
      gap: alertas.gap,
      limiteCriticidade: alertas.limiteCriticidade,
      alertas: alertas.alertas,
      textoNotificacao: alertas.textoNotificacao
    });
  }

  if (Number.isSafeInteger(opcoes.limite)) {
    payload.limite = opcoes.limite;
  }

  const resposta = await requisitar(
    ambiente.APPS_SCRIPT_URL,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload),
      redirect: "follow",
      signal: AbortSignal.timeout(60000)
    }
  );

  exigirAlerta(
    resposta.ok,
    "Falha HTTP ao comunicar com o Apps Script: " +
      resposta.status
  );

  let dados;
  try {
    dados = await resposta.json();
  } catch {
    throw new Error(
      "O Apps Script não retornou um JSON válido."
    );
  }

  exigirAlerta(
    dados && typeof dados.sucesso === "boolean",
    "Resposta inválida do Apps Script."
  );
  return dados;
}

module.exports = {
  gerarAlertasPerformance,
  montarMensagemAlertas,
  publicarAlertasAppsScript
};

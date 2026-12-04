const {
  consultarPerformanceMetabase
} = require("./metabase-analise");

const {
  executarConsultaCatalogo
} = require("./metabase");

const {
  formatarIndicador
} = require("./comandos-metabase");

const {
  gerarAnalisePerformance
} = require("./analise");

const CONSULTAS_KPI = Object.freeze([
  {
    chave: "contratos_renovados",
    comando: "contratos"
  },
  {
    chave: "receita_renovada",
    comando: "receita"
  },
  {
    chave: "taxa_renovacao",
    comando: "renovacao"
  },
  {
    chave: "conversao_comercial",
    comando: "conversao"
  },
  {
    chave: "participacao_professores",
    comando: "professores"
  }
]);

function exigir(condicao, mensagem) {
  if (!condicao) {
    throw new Error(mensagem);
  }
}

function formatarNumero(valor) {
  return Number(valor).toLocaleString("pt-BR");
}

function formatarPercentual(valor) {
  return Number(valor).toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + "%";
}

function dataLocal(data) {
  return new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    dateStyle: "short",
    timeStyle: "short"
  }).format(new Date(data));
}

function escaparSlack(valor) {
  return String(valor)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function detalhesDoIndicador(textoFormatado) {
  return textoFormatado
    .split("\n")
    .filter(linha =>
      linha.trim() &&
      !linha.startsWith("📊") &&
      !linha.startsWith("Fonte:") &&
      !linha.startsWith("Pergunta:") &&
      !linha.startsWith("<")
    )
    .map(linha => linha.replace(/\*([^*]+)\*/g, "$1"))
    .join("\n");
}

function formatarRelatorioGerencial(relatorio) {
  const dados = relatorio.dadosRegionais;
  const linhas = [
    "📊 *RELATÓRIO GERENCIAL DE PERFORMANCE*",
    "",
    `Gerado em: ${dataLocal(relatorio.geradoEm)} (America/Sao_Paulo)`,
    `Fonte: ${escaparSlack(relatorio.fonte)}`,
    "",
    "*RESULTADO CONSOLIDADO*",
    `Meta: ${formatarNumero(dados.metaTotal)}`,
    `Realizado: ${formatarNumero(dados.realizadoTotal)}`,
    `Atingimento: ${formatarPercentual(dados.atingimento)}`,
    `Gap: ${formatarNumero(dados.gap)}`,
    `Classificação: ${escaparSlack(relatorio.analise.classificacao)}`,
    "",
    "*RANKING REGIONAL — ATINGIMENTO*"
  ];

  relatorio.ranking.forEach((regiao, indice) => {
    linhas.push(
      `${indice + 1}. ${escaparSlack(regiao.regiao)} — ` +
      `${formatarPercentual(regiao.atingimento)} ` +
      `(${formatarNumero(regiao.realizado)}/${formatarNumero(regiao.meta)}; ` +
      `gap ${formatarNumero(regiao.gap)})`
    );
  });

  linhas.push(
    "",
    "*REGIÕES CRÍTICAS*",
    ...(relatorio.regioesCriticas.length
      ? relatorio.regioesCriticas.map(regiao =>
          `• ${escaparSlack(regiao.regiao)} — ` +
          `${formatarPercentual(regiao.atingimento)}`
        )
      : ["Nenhuma região abaixo do limite de criticidade."]),
    "",
    "*INDICADORES DO METABASE*"
  );

  for (const indicador of relatorio.indicadoresMetabase) {
    linhas.push(
      `*${escaparSlack(indicador.nome)}*`,
      indicador.detalhes
    );
  }

  linhas.push(
    "",
    "*INSIGHTS*",
    ...relatorio.analise.insights.map(
      insight => `• ${escaparSlack(insight)}`
    ),
    "",
    "*RECOMENDAÇÕES*",
    ...relatorio.analise.recomendacoes.map(
      (recomendacao, indice) =>
        `${indice + 1}. ${escaparSlack(recomendacao)}`
    ),
    "",
    "Não há histórico suficiente neste relatório para afirmar tendências ou causas."
  );

  return linhas.join("\n");
}

function formatarResumoExecutivo(relatorio) {
  const dados = relatorio.dadosRegionais;
  const prioridades = relatorio.analise.prioridades.length
    ? relatorio.analise.prioridades.map(item =>
        `${escaparSlack(item.regiao)} ` +
        `(${formatarPercentual(item.atingimento)}; ` +
        `${formatarNumero(item.pendente)} pendentes)`
      )
    : ["Nenhuma prioridade regional calculada pelo motor analítico."];

  return [
    "📌 *RESUMO EXECUTIVO DE PERFORMANCE*",
    "",
    `Meta ${formatarNumero(dados.metaTotal)} | ` +
      `Realizado ${formatarNumero(dados.realizadoTotal)} | ` +
      `${formatarPercentual(dados.atingimento)} | ` +
      `Gap ${formatarNumero(dados.gap)}`,
    `Classificação: ${escaparSlack(relatorio.analise.classificacao)}`,
    "",
    "*Prioridades*",
    ...prioridades.map(item => `• ${item}`),
    "",
    "*Recomendação*",
    ...relatorio.analise.recomendacoes
      .slice(0, 2)
      .map(item => `• ${escaparSlack(item)}`),
    "",
    `Gerado em: ${dataLocal(relatorio.geradoEm)} (America/Sao_Paulo)`,
    `Fonte: ${escaparSlack(relatorio.fonte)}`,
    "Análise determinística; sem projeção de tendência ou causa não observada."
  ].join("\n");
}

function montarRelatorio(
  respostaRegional,
  respostasKpi,
  geradoEm,
  formatadorIndicador = formatarIndicador,
  gerarAnalise = gerarAnalisePerformance
) {
  const analise = gerarAnalise(respostaRegional);
  const dadosRegionais = respostaRegional.dados;

  exigir(
    dadosRegionais &&
    Array.isArray(dadosRegionais.rankingAtingimento) &&
    dadosRegionais.rankingAtingimento.length > 0,
    "Ranking regional indisponível."
  );

  exigir(
    respostasKpi.length === CONSULTAS_KPI.length,
    "Nem todos os indicadores do Metabase foram consultados."
  );

  const ranking = dadosRegionais.rankingAtingimento.map(
    regiao => ({
      regiao: regiao.regiao,
      meta: regiao.meta,
      realizado: regiao.realizado,
      atingimento: regiao.atingimento,
      gap: regiao.gap,
      critica: regiao.critica
    })
  );

  const indicadoresMetabase = respostasKpi.map(
    (resposta, indice) => {
      const consulta = CONSULTAS_KPI[indice];
      const texto = formatadorIndicador(
        consulta.comando,
        resposta
      );

      return {
        chave: consulta.chave,
        nome: resposta.nome,
        detalhes: detalhesDoIndicador(texto)
      };
    }
  );

  const relatorio = {
    geradoEm: new Date(geradoEm).toISOString(),
    fonte: "PostgreSQL via Metabase",
    perguntaRegional: respostaRegional.metadados.nome,
    dadosRegionais: {
      metaTotal: dadosRegionais.metaTotal,
      realizadoTotal: dadosRegionais.realizadoTotal,
      atingimento: dadosRegionais.atingimento,
      gap: dadosRegionais.gap,
      limiteCriticidade: dadosRegionais.limiteCriticidade
    },
    ranking,
    regioesCriticas: ranking.filter(regiao => regiao.critica),
    indicadoresMetabase,
    analise
  };

  relatorio.textoGerencial =
    formatarRelatorioGerencial(relatorio);
  relatorio.textoExecutivo =
    formatarResumoExecutivo(relatorio);

  return relatorio;
}

async function gerarRelatorioPerformance(opcoes = {}) {
  const consultarRegional =
    opcoes.consultarRegional ||
    (() => consultarPerformanceMetabase("resumo"));

  const executarConsulta =
    opcoes.executarConsultaCatalogo ||
    executarConsultaCatalogo;

  const [respostaRegional, ...respostasKpi] =
    await Promise.all([
      consultarRegional(),
      ...CONSULTAS_KPI.map(consulta =>
        executarConsulta(consulta.chave)
      )
    ]);

  exigir(
    respostaRegional &&
    respostaRegional.sucesso === true,
    "Consulta regional do Metabase falhou."
  );

  return montarRelatorio(
    respostaRegional,
    respostasKpi,
    opcoes.geradoEm || new Date(),
    opcoes.formatarIndicador || formatarIndicador,
    opcoes.gerarAnalise || gerarAnalisePerformance
  );
}

async function publicarRelatorioAppsScript(
  acao,
  relatorio,
  opcoes = {}
) {
  const ambiente = opcoes.ambiente || process.env;
  const requisitar = opcoes.fetch || global.fetch;

  exigir(
    typeof ambiente.APPS_SCRIPT_URL === "string" &&
    ambiente.APPS_SCRIPT_URL.trim() &&
    typeof ambiente.APPS_SCRIPT_API_KEY === "string" &&
    ambiente.APPS_SCRIPT_API_KEY.trim(),
    "Configuração do Apps Script incompleta."
  );

  exigir(
    [
      "atualizar",
      "distribuir",
      "distribuir_agendado",
      "verificar_agendamento"
    ].includes(acao),
    "Ação de relatório inválida."
  );

  const payload = {
    apiKey: ambiente.APPS_SCRIPT_API_KEY,
    comando: "/relatorio",
    acao
  };

  if (relatorio) {
    payload.relatorio = relatorio;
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

  exigir(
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

  exigir(
    dados && typeof dados.sucesso === "boolean",
    "Resposta inválida do Apps Script."
  );

  return dados;
}

module.exports = {
  gerarRelatorioPerformance,
  formatarRelatorioGerencial,
  formatarResumoExecutivo,
  publicarRelatorioAppsScript,
  montarRelatorio
};

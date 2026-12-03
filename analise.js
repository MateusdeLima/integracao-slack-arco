
// ========================================
// CONFIGURAÇÕES DE NEGÓCIO
// ========================================

const CONFIGURACAO_ANALISE = Object.freeze({
  metaAtingida: 100,
  proximoDaMeta: 90,
  limiteCriticidade: 80,
  muitoCritico: 50,
  quantidadePrioridades: 2
});

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function arredondar(valor) {
  return Number(valor.toFixed(2));
}

function formatarPercentual(valor) {
  return valor.toFixed(2).replace(".", ",") + "%";
}

function formatarNumero(valor) {
  return valor.toLocaleString("pt-BR");
}

// ========================================
// CLASSIFICAR PERFORMANCE
// ========================================

function classificarPerformance(atingimento) {

  if (
    !Number.isFinite(atingimento) ||
    atingimento < 0
  ) {
    throw new Error("Atingimento inválido.");
  }

  if (
    atingimento >=
    CONFIGURACAO_ANALISE.metaAtingida
  ) {
    return "META ATINGIDA";
  }

  if (
    atingimento >=
    CONFIGURACAO_ANALISE.proximoDaMeta
  ) {
    return "PRÓXIMO DA META";
  }

  if (
    atingimento >=
    CONFIGURACAO_ANALISE.limiteCriticidade
  ) {
    return "ATENÇÃO";
  }

  if (
    atingimento >=
    CONFIGURACAO_ANALISE.muitoCritico
  ) {
    return "CRÍTICO";
  }

  return "MUITO CRÍTICO";
}

// ========================================
// VALIDAR RESPOSTA DA API
// ========================================

function validarDadosAnalise(resposta) {

  if (!resposta || resposta.sucesso !== true) {
    throw new Error(
      "Resposta de performance inválida."
    );
  }

  if (resposta.versao !== "2.0") {
    throw new Error(
      "O motor analítico exige a API versão 2.0."
    );
  }

  if (
    !resposta.dados ||
    typeof resposta.dados !== "object"
  ) {
    throw new Error(
      "Dados estruturados não encontrados."
    );
  }

  if (
    !["resumo", "regiao", "criticos"]
      .includes(resposta.tipo)
  ) {
    throw new Error(
      "Tipo de análise não suportado."
    );
  }

  if (
    resposta.dados.limiteCriticidade !==
    CONFIGURACAO_ANALISE.limiteCriticidade
  ) {
    throw new Error(
      "Limite de criticidade incompatível com a API."
    );
  }
}

// ========================================
// IDENTIFICAR REGIÕES PRIORITÁRIAS
// ========================================

function identificarPrioridades(regioes) {

  return [...regioes]

    .filter(r => r.pendente > 0)

    .sort((a, b) =>
      b.pendente - a.pendente ||
      a.atingimento - b.atingimento
    )

    .slice(
      0,
      CONFIGURACAO_ANALISE.quantidadePrioridades
    )

    .map((regiao, indice) => ({

      prioridade: indice + 1,

      regiao: regiao.regiao,

      atingimento: regiao.atingimento,

      pendente: regiao.pendente,

      participacaoGap: regiao.participacaoGap,

      classificacao: classificarPerformance(
        regiao.atingimento
      ),

      criterio: "Volume de renovações pendentes"

    }));
}

// ========================================
// GERAR ANÁLISE GERAL
// ========================================

function analisarResumo(dados) {

  const classificacao =
    classificarPerformance(dados.atingimento);

  const prioridades =
    identificarPrioridades(dados.regioes);

  const pendenciasPrioritarias =
    prioridades.reduce(
      (total, r) => total + r.pendente,
      0
    );

  const concentracao =
    dados.pendenciasRegionais > 0
      ? arredondar(
          pendenciasPrioritarias /
          dados.pendenciasRegionais * 100
        )
      : 0;

  const percentualCriticas =
    dados.totalRegioes > 0
      ? arredondar(
          dados.totalRegioesCriticas /
          dados.totalRegioes * 100
        )
      : 0;

  const diagnostico = [
    `A operação realizou ${formatarNumero(dados.realizadoTotal)} renovações de uma meta de ${formatarNumero(dados.metaTotal)}.`,
    `O atingimento consolidado é de ${formatarPercentual(dados.atingimento)}.`,
    `A classificação de performance é ${classificacao}.`
  ];

  if (dados.gap > 0) {

    diagnostico.push(
      `Restam ${formatarNumero(dados.gap)} renovações para atingir a meta consolidada.`
    );

  } else {

    diagnostico.push(
      "A meta consolidada foi atingida ou superada."
    );
  }

  const insights = [];

  if (dados.totalRegioesCriticas > 0) {

    insights.push(
      `${dados.totalRegioesCriticas} de ${dados.totalRegioes} regiões estão abaixo do limite de criticidade de ${dados.limiteCriticidade}%.`
    );

  } else {

    insights.push(
      "Nenhuma região está abaixo do limite de criticidade."
    );
  }

  if (dados.melhorRegiao) {

    insights.push(
      `${dados.melhorRegiao.regiao} apresenta o maior atingimento relativo, com ${formatarPercentual(dados.melhorRegiao.atingimento)}.`
    );
  }

  if (dados.menorAtingimento) {

    insights.push(
      `${dados.menorAtingimento.regiao} apresenta o menor atingimento, com ${formatarPercentual(dados.menorAtingimento.atingimento)}.`
    );
  }

  if (dados.maiorRealizado) {

    insights.push(
      `${dados.maiorRealizado.regiao} possui o maior volume realizado, com ${dados.maiorRealizado.realizado} renovações.`
    );
  }

  if (prioridades.length > 0) {

    const nomes = prioridades
      .map(r => r.regiao)
      .join(" e ");

    insights.push(
      `${nomes} concentram ${formatarPercentual(concentracao)} das pendências regionais.`
    );
  }

  // ========================================
  // RECOMENDAÇÕES
  // ========================================

  const recomendacoes = [];

  if (prioridades.length > 0) {

    const nomes = prioridades
      .map(r => r.regiao)
      .join(" e ");

    recomendacoes.push(
      `Priorizar a investigação das pendências em ${nomes}, considerando o volume de renovações ainda necessário.`
    );

    recomendacoes.push(
      "Mapear os motivos de não renovação e identificar possíveis gargalos operacionais."
    );
  }

  if (
    dados.melhorRegiao &&
    dados.totalRegioes > 1
  ) {

    recomendacoes.push(
      `Avaliar as práticas operacionais da região ${dados.melhorRegiao.regiao} e verificar se podem ser aplicadas às demais regiões.`
    );
  }

  if (dados.gap <= 0) {

    recomendacoes.push(
      "Monitorar a manutenção dos resultados e investigar eventuais pendências regionais."
    );
  }

  recomendacoes.push(
    "Acompanhar os resultados periodicamente e comparar o realizado com as metas acumuladas do período."
  );

  return {

    tipo: "resumo",

    classificacao,

    indicadores: {

      meta: dados.metaTotal,

      realizado: dados.realizadoTotal,

      atingimento: dados.atingimento,

      gap: dados.gap,

      totalRegioes: dados.totalRegioes,

      regioesCriticas:
        dados.totalRegioesCriticas,

      percentualCriticas,

      pendenciasPrioritarias,

      concentracaoPrioridades: concentracao

    },

    diagnostico,

    insights,

    prioridades,

    recomendacoes

  };
}

// ========================================
// GERAR ANÁLISE REGIONAL
// ========================================

function analisarRegiao(dados) {

  const classificacao =
    classificarPerformance(dados.atingimento);

  const diagnostico = [

    `A região ${dados.regiao} realizou ${dados.realizado} renovações de uma meta de ${dados.meta}.`,

    `O atingimento regional é de ${formatarPercentual(dados.atingimento)}.`,

    `A classificação é ${classificacao}.`

  ];

  const insights = [];

  const recomendacoes = [];

  if (dados.pendente > 0) {

    insights.push(
      `Ainda são necessárias ${dados.pendente} renovações para alcançar a meta regional.`
    );

    insights.push(
      `A região representa ${formatarPercentual(dados.participacaoGap)} das pendências regionais da operação.`
    );

    recomendacoes.push(
      "Investigar os motivos das renovações pendentes."
    );

    recomendacoes.push(
      "Avaliar a carteira de clientes e as oportunidades de recuperação."
    );

  } else {

    insights.push(
      "A meta regional foi atingida."
    );

    recomendacoes.push(
      "Manter o acompanhamento dos resultados e documentar as práticas operacionais."
    );
  }

  if (dados.critica) {

    insights.push(
      `O atingimento está abaixo do limite de criticidade de ${dados.limiteCriticidade}%.`
    );

    recomendacoes.push(
      "Avaliar a necessidade de um plano de ação regional."
    );
  }

  if (dados.excedente > 0) {

    insights.push(
      `A região superou a meta em ${dados.excedente} renovações.`
    );
  }

  recomendacoes.push(
    "Comparar o realizado com o planejamento acumulado do período."
  );

  return {

    tipo: "regiao",

    regiao: dados.regiao,

    classificacao,

    indicadores: {

      meta: dados.meta,

      realizado: dados.realizado,

      atingimento: dados.atingimento,

      gap: dados.gap,

      pendente: dados.pendente,

      excedente: dados.excedente,

      participacaoGap: dados.participacaoGap

    },

    diagnostico,

    insights,

    prioridades: [],

    recomendacoes

  };
}

// ========================================
// ANALISAR REGIÕES CRÍTICAS
// ========================================

function analisarCriticos(dados) {

  const prioridades =
    identificarPrioridades(dados.regioes);

  const percentualCriticas =
    dados.totalRegioes > 0
      ? arredondar(
          dados.totalRegioesCriticas /
          dados.totalRegioes * 100
        )
      : 0;

  const totalPendencias =
    dados.regioes.reduce(
      (total, r) => total + r.pendente,
      0
    );

  const diagnostico = [

    `${dados.totalRegioesCriticas} de ${dados.totalRegioes} regiões estão classificadas como críticas.`,

    `Isso representa ${formatarPercentual(percentualCriticas)} das regiões monitoradas.`

  ];

  const insights = [];

  const recomendacoes = [];

  if (dados.totalRegioesCriticas > 0) {

    insights.push(
      `As regiões críticas possuem ${totalPendencias} renovações pendentes.`
    );

    if (prioridades.length > 0) {

      insights.push(
        `${prioridades[0].regiao} possui o maior volume de pendências entre as regiões críticas.`
      );
    }

    recomendacoes.push(
      "Investigar os fatores associados ao baixo atingimento."
    );

    recomendacoes.push(
      "Estabelecer responsáveis e ações para as regiões prioritárias."
    );

    recomendacoes.push(
      "Monitorar a evolução dos indicadores após as ações realizadas."
    );

  } else {

    insights.push(
      "Nenhuma região está abaixo do limite de criticidade."
    );

    recomendacoes.push(
      "Manter o monitoramento periódico dos indicadores."
    );
  }

  return {

    tipo: "criticos",

    classificacao:
      dados.totalRegioesCriticas > 0
        ? "REGIÕES EM ATENÇÃO"
        : "SEM REGIÕES CRÍTICAS",

    indicadores: {

      totalRegioes: dados.totalRegioes,

      regioesCriticas:
        dados.totalRegioesCriticas,

      percentualCriticas,

      totalPendencias,

      limiteCriticidade:
        dados.limiteCriticidade

    },

    diagnostico,

    insights,

    prioridades,

    recomendacoes

  };
}

// ========================================
// FUNÇÃO PRINCIPAL DO MOTOR ANALÍTICO
// ========================================

function gerarAnalisePerformance(resposta) {

  validarDadosAnalise(resposta);

  let analise;

  switch (resposta.tipo) {

    case "resumo":

      analise = analisarResumo(resposta.dados);
      break;

    case "regiao":

      analise = analisarRegiao(resposta.dados);
      break;

    case "criticos":

      analise = analisarCriticos(resposta.dados);
      break;
  }

  return {

    sucesso: true,

    origem: "motor_analitico",

    versao: "1.0",

    consulta: resposta.consulta,

    ...analise,

    ressalvas: [

      "As classificações representam o atingimento da meta total e não necessariamente atraso em relação ao cronograma.",

      "Não há informações históricas suficientes para identificar tendências ou realizar projeções.",

      "As recomendações são hipóteses de ação e não representam causas comprovadas."

    ],

    dataReferencia: resposta.data,

    dataAnalise: new Date().toISOString()

  };
}

// ========================================
// FORMATAR ANÁLISE PARA O SLACK
// ========================================

function formatarAnalisePerformance(analise) {

  const mensagens = [

    "📊 *ANÁLISE EXECUTIVA DE PERFORMANCE*",

    "",

    `📌 *Classificação:* ${analise.classificacao}`,

    "",

    "🔎 *DIAGNÓSTICO*",

    ...analise.diagnostico.map(
      texto => `• ${texto}`
    ),

    "",

    "💡 *PRINCIPAIS INSIGHTS*",

    ...analise.insights.map(
      texto => `• ${texto}`
    )

  ];

  if (analise.prioridades.length > 0) {

    mensagens.push(
      "",
      "🎯 *REGIÕES PRIORITÁRIAS*"
    );

    analise.prioridades.forEach(r => {

      mensagens.push(
        `${r.prioridade}º — ${r.regiao}`,
        `Pendências: ${r.pendente}`,
        `Atingimento: ${formatarPercentual(r.atingimento)}`,
        `Participação nas pendências: ${formatarPercentual(r.participacaoGap)}`,
        ""
      );

    });
  }

  mensagens.push(

    "",

    "📋 *RECOMENDAÇÕES*",

    ...analise.recomendacoes.map(
      (texto, indice) => `${indice + 1}. ${texto}`
    ),

    "",

    "⚠️ *RESSALVAS ANALÍTICAS*",

    ...analise.ressalvas.map(
      texto => `• ${texto}`
    )

  );

  return mensagens.join("\n");
}

// ========================================
// EXPORTAR FUNÇÕES
// ========================================

module.exports = {

  CONFIGURACAO_ANALISE,

  classificarPerformance,

  identificarPrioridades,

  gerarAnalisePerformance,

  formatarAnalisePerformance

};

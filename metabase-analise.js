
const {
  executarConsultaCatalogo
} = require("./metabase");

const {
  normalizarRegiao,
  normalizarRegistros,
  consolidarIndicadores
} = require("./consistencia");

const {
  CONFIGURACAO_ANALISE,
  gerarAnalisePerformance,
  formatarAnalisePerformance
} = require("./analise");

const LIMITE_CRITICIDADE =
  CONFIGURACAO_ANALISE.limiteCriticidade;

// ========================================
// ARREDONDAMENTO
// ========================================

function arredondar(valor) {
  return Number(valor.toFixed(2));
}

// ========================================
// VALIDAR ESTRUTURA DO METABASE
// ========================================

function validarEstruturaMetabase(resposta) {

  if (
    !resposta ||
    resposta.perguntaId !== 40 ||
    !Array.isArray(resposta.colunas) ||
    !Array.isArray(resposta.registros)
  ) {
    throw new Error(
      "Resposta regional do Metabase inválida."
    );
  }

  const colunasEsperadas = [
    ["regiao", "Regiao"],
    ["sum", "Soma de Meta"],
    ["sum_2", "Soma de Realizado"]
  ];

  if (
    resposta.colunas.length !==
    colunasEsperadas.length
  ) {
    throw new Error(
      "Estrutura regional do Metabase alterada."
    );
  }

  for (const [nome, exibicao] of colunasEsperadas) {

    const coluna = resposta.colunas.find(
      item => item.nome === nome
    );

    if (!coluna || coluna.exibicao !== exibicao) {

      throw new Error(
        `Coluna inesperada: ${nome}`
      );
    }
  }
}

// ========================================
// CONSTRUIR INDICADORES REGIONAIS
// ========================================

function construirIndicadoresRegionais(registros) {

  const normalizados = normalizarRegistros(
    registros,
    "metabase"
  );

  if (!normalizados.length) {
    throw new Error(
      "Nenhum registro regional encontrado."
    );
  }

  const totalPendencias = normalizados.reduce(
    (total, item) =>
      total + Math.max(item.meta - item.realizado, 0),
    0
  );

  return normalizados.map(item => {

    const atingimentoBruto =
      item.realizado / item.meta * 100;

    const gap = item.meta - item.realizado;

    const pendente = Math.max(gap, 0);

    const excedente = Math.max(-gap, 0);

    const participacaoGap = totalPendencias > 0
      ? arredondar(
          pendente / totalPendencias * 100
        )
      : 0;

    return {
      regiao: item.regiao,
      meta: item.meta,
      realizado: item.realizado,
      atingimento: arredondar(atingimentoBruto),
      gap,
      pendente,
      excedente,
      critica:
        atingimentoBruto < LIMITE_CRITICIDADE,
      participacaoGap
    };
  });
}

// ========================================
// CONSTRUIR RESUMO CONSOLIDADO
// ========================================

function construirResumo(regioes) {

  const totais = consolidarIndicadores(regioes);

  const rankingAtingimento = [...regioes].sort(
    (a, b) =>
      b.realizado / b.meta -
      a.realizado / a.meta ||
      a.regiao.localeCompare(b.regiao, "pt-BR")
  );

  const rankingGap = [...regioes].sort(
    (a, b) =>
      b.gap - a.gap ||
      a.regiao.localeCompare(b.regiao, "pt-BR")
  );

  const rankingRealizado = [...regioes].sort(
    (a, b) =>
      b.realizado - a.realizado ||
      a.regiao.localeCompare(b.regiao, "pt-BR")
  );

  const regioesCriticas =
    rankingAtingimento.filter(
      item => item.critica
    );

  const pendenciasRegionais = regioes.reduce(
    (total, item) => total + item.pendente,
    0
  );

  const excedentesRegionais = regioes.reduce(
    (total, item) => total + item.excedente,
    0
  );

  return {
    metaTotal: totais.meta,
    realizadoTotal: totais.realizado,
    atingimento: totais.atingimento,
    gap: totais.gap,
    pendenciasRegionais,
    excedentesRegionais,
    totalRegioes: regioes.length,
    totalRegioesCriticas: regioesCriticas.length,
    limiteCriticidade: LIMITE_CRITICIDADE,

    melhorRegiao: rankingAtingimento[0],

    menorAtingimento:
      rankingAtingimento[
        rankingAtingimento.length - 1
      ],

    maiorGap: rankingGap[0],

    maiorRealizado: rankingRealizado[0],

    regioes,
    rankingAtingimento,
    rankingGap,
    regioesCriticas
  };
}

// ========================================
// ADAPTAR RESPOSTA DO METABASE
// ========================================

function adaptarDadosMetabase(
  resposta,
  consulta = "resumo"
) {

  validarEstruturaMetabase(resposta);

  const regioes =
    construirIndicadoresRegionais(
      resposta.registros
    );

  const resumo = construirResumo(regioes);

  if (
    typeof consulta !== "string" ||
    !consulta.trim()
  ) {
    throw new Error("Consulta inválida.");
  }

  const comando = consulta
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");

  let tipo;
  let dados;
  let consultaNormalizada;

  // CONSULTA GERAL

  if (comando === "resumo") {

    tipo = "resumo";
    dados = resumo;
    consultaNormalizada = "resumo";

  // CONSULTA DE REGIÕES CRÍTICAS

  } else if (comando === "criticos") {

    tipo = "criticos";

    dados = {
      limiteCriticidade: LIMITE_CRITICIDADE,
      totalRegioes: resumo.totalRegioes,
      totalRegioesCriticas:
        resumo.totalRegioesCriticas,
      regioes: resumo.regioesCriticas
    };

    consultaNormalizada = "criticos";

  // CONSULTA REGIONAL

  } else if (comando.startsWith("regiao ")) {

    const nomeRegiao = comando
      .substring(7)
      .trim();

    const regiao = regioes.find(
      item =>
        normalizarRegiao(item.regiao) ===
        nomeRegiao
    );

    if (!regiao) {
      throw new Error(
        `Região não encontrada: ${nomeRegiao}`
      );
    }

    tipo = "regiao";

    dados = {
      ...regiao,
      limiteCriticidade: LIMITE_CRITICIDADE
    };

    consultaNormalizada =
      `regiao ${regiao.regiao}`;

  } else {

    throw new Error(
      `Consulta não suportada: ${consulta}`
    );
  }

  return {
    sucesso: true,
    versao: "2.0",
    comando: "/performance",
    consulta: consultaNormalizada,
    tipo,
    fonte: "metabase",
    dados,

    metadados: {
      perguntaId: resposta.perguntaId,
      nome: resposta.nome,
      link: resposta.link,
      tempoExecucaoMs: resposta.tempoExecucaoMs
    },

    data: resposta.data ||
      new Date().toISOString()
  };
}

// ========================================
// CONSULTAR PERFORMANCE NO METABASE
// ========================================

async function consultarPerformanceMetabase(
  consulta = "resumo"
) {

  console.log(
    "[METABASE] Consultando dados de performance..."
  );

  const resposta =
    await executarConsultaCatalogo(
      "renovacoes_regiao"
    );

  console.log(
    "[ADAPTADOR] Padronizando dados do Metabase..."
  );

  return adaptarDadosMetabase(
    resposta,
    consulta
  );
}

// ========================================
// GERAR ANÁLISE EXECUTIVA
// ========================================

async function analisarPerformanceMetabase(
  consulta = "resumo"
) {

  const resposta =
    await consultarPerformanceMetabase(consulta);

  console.log(
    "[ANÁLISE] Executando motor analítico..."
  );

  const analise =
    gerarAnalisePerformance(resposta);

  return {
    ...analise,

    fonte: "metabase",

    metadados: resposta.metadados
  };
}

// ========================================
// FORMATAR ANÁLISE PARA SLACK
// ========================================

function formatarAnaliseMetabase(analise) {

  const mensagens = [

    "📊 *PERFORMANCE — METABASE*",
    "",
    formatarAnalisePerformance(analise),
    "",
    "🗄️ *FONTE DOS DADOS*",
    "PostgreSQL via Metabase",
    `Pergunta: ${analise.metadados.nome}`,
    `ID da pergunta: ${analise.metadados.perguntaId}`

  ];

  if (analise.metadados.link) {

    mensagens.push(
      `<${analise.metadados.link}|Visualizar consulta no Metabase>`
    );
  }

  return mensagens.join("\n");
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {
  validarEstruturaMetabase,
  construirIndicadoresRegionais,
  construirResumo,
  adaptarDadosMetabase,
  consultarPerformanceMetabase,
  analisarPerformanceMetabase,
  formatarAnaliseMetabase
};

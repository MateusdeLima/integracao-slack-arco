
const {
  consultarPerformance
} = require("./performance");

const {
  executarConsultaCatalogo
} = require("./metabase");

// ========================================
// NORMALIZAR REGIÃO
// ========================================

function normalizarRegiao(regiao) {

  if (
    typeof regiao !== "string" ||
    !regiao.trim()
  ) {
    throw new Error("Região inválida.");
  }

  return regiao
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

// ========================================
// VALIDAR NÚMEROS
// ========================================

function validarNumero(valor, campo) {

  if (
    valor === null ||
    valor === undefined ||
    !["number", "string"].includes(typeof valor) ||
    String(valor).trim() === ""
  ) {
    throw new Error(`Valor inválido: ${campo}`);
  }

  const numero = Number(valor);

  if (
    !Number.isSafeInteger(numero) ||
    numero < 0
  ) {
    throw new Error(`Valor inválido: ${campo}`);
  }

  return numero;
}

// ========================================
// NORMALIZIZAR REGISTROS
// ========================================

function normalizarRegistros(registros, fonte) {

  if (!Array.isArray(registros)) {
    throw new Error("Registros inválidos.");
  }

  if (!["sheets", "metabase"].includes(fonte)) {
    throw new Error("Fonte inválida.");
  }

  const regioes = new Set();

  return registros.map(registro => {

    const regiao = normalizarRegiao(
      registro.regiao
    );

    if (regioes.has(regiao)) {
      throw new Error(
        `Região duplicada: ${registro.regiao}`
      );
    }

    regioes.add(regiao);

    const meta = validarNumero(
      fonte === "metabase"
        ? registro.sum
        : registro.meta,
      "meta"
    );

    const realizado = validarNumero(
      fonte === "metabase"
        ? registro.sum_2
        : registro.realizado,
      "realizado"
    );

    if (meta === 0) {
      throw new Error(
        `Meta inválida para ${registro.regiao}.`
      );
    }

    return {
      chave: regiao,
      regiao: registro.regiao.trim(),
      meta,
      realizado
    };
  });
}

// ========================================
// CONSOLIDAR INDICADORES
// ========================================

function consolidarIndicadores(registros) {

  const meta = registros.reduce(
    (total, item) => total + item.meta,
    0
  );

  const realizado = registros.reduce(
    (total, item) => total + item.realizado,
    0
  );

  const atingimento = meta > 0
    ? Number(
        ((realizado / meta) * 100).toFixed(2)
      )
    : null;

  return {
    meta,
    realizado,
    atingimento,
    gap: meta - realizado,
    totalRegioes: registros.length
  };
}

// ========================================
// COMPARAR FONTES
// ========================================

function compararFontes(
  registrosSheets,
  registrosMetabase
) {

  const sheets = normalizarRegistros(
    registrosSheets,
    "sheets"
  );

  const metabase = normalizarRegistros(
    registrosMetabase,
    "metabase"
  );

  if (!sheets.length || !metabase.length) {
    throw new Error(
      "Não é possível comparar fontes vazias."
    );
  }

  const mapaSheets = new Map(
    sheets.map(item => [item.chave, item])
  );

  const mapaMetabase = new Map(
    metabase.map(item => [item.chave, item])
  );

  const chaves = new Set([
    ...mapaSheets.keys(),
    ...mapaMetabase.keys()
  ]);

  const comparacoes = [];

  for (const chave of chaves) {

    const origemSheets = mapaSheets.get(chave);
    const origemMetabase = mapaMetabase.get(chave);

    const regiao =
      origemSheets?.regiao ||
      origemMetabase?.regiao;

    if (!origemSheets || !origemMetabase) {

      comparacoes.push({
        regiao,
        status: "REGIAO_AUSENTE",
        fonteAusente: !origemSheets
          ? "sheets"
          : "metabase",
        sheets: origemSheets || null,
        metabase: origemMetabase || null
      });

      continue;
    }

    const diferencaMeta =
      origemMetabase.meta - origemSheets.meta;

    const diferencaRealizado =
      origemMetabase.realizado -
      origemSheets.realizado;

    const consistente =
      diferencaMeta === 0 &&
      diferencaRealizado === 0;

    comparacoes.push({
      regiao,
      metaSheets: origemSheets.meta,
      metaMetabase: origemMetabase.meta,
      realizadoSheets: origemSheets.realizado,
      realizadoMetabase: origemMetabase.realizado,
      diferencaMeta,
      diferencaRealizado,
      status: consistente
        ? "CONSISTENTE"
        : "DIVERGENTE"
    });
  }

  const divergencias = comparacoes.filter(
    item => item.status !== "CONSISTENTE"
  );

  const totalConsistentes =
    comparacoes.length - divergencias.length;

  return {
    sucesso: true,
    consistente: divergencias.length === 0,
    totalRegioes: comparacoes.length,
    totalConsistentes,
    totalDivergencias: divergencias.length,

    taxaConsistencia: Number(
      (
        totalConsistentes /
        comparacoes.length * 100
      ).toFixed(2)
    ),

    totais: {
      sheets: consolidarIndicadores(sheets),
      metabase: consolidarIndicadores(metabase)
    },

    comparacoes,
    divergencias,

    dataValidacao: new Date().toISOString()
  };
}

// ========================================
// CONSULTAR FONTES REAIS
// ========================================

async function validarConsistencia() {

  console.log(
    "[CONSISTÊNCIA] Consultando as duas fontes..."
  );

  const [sheets, metabase, contratos] =
    await Promise.all([

      consultarPerformance("resumo"),

      executarConsultaCatalogo(
        "renovacoes_regiao"
      ),

      executarConsultaCatalogo(
        "contratos_renovados"
      )

    ]);

  if (
    sheets.versao !== "2.0" ||
    sheets.tipo !== "resumo" ||
    !Array.isArray(sheets.dados?.regioes)
  ) {
    throw new Error(
      "Resposta estruturada do Sheets inválida."
    );
  }

  // Proteção contra alterações nas colunas
  // da pergunta salva no Metabase.

  const colunasEsperadas = [
    ["regiao", "Regiao"],
    ["sum", "Soma de Meta"],
    ["sum_2", "Soma de Realizado"]
  ];

  if (
    metabase.colunas.length !==
    colunasEsperadas.length
  ) {
    throw new Error(
      "Estrutura da consulta regional alterada."
    );
  }

  for (const [nome, exibicao] of colunasEsperadas) {

    const coluna = metabase.colunas.find(
      item => item.nome === nome
    );

    if (!coluna || coluna.exibicao !== exibicao) {
      throw new Error(
        `Coluna inesperada no Metabase: ${nome}`
      );
    }
  }

  const relatorio = compararFontes(
    sheets.dados.regioes,
    metabase.registros
  );

  // Validar também os totais fornecidos
  // pela API do Google Sheets.

  const totaisSheets = relatorio.totais.sheets;

  const consolidadoSheetsConsistente =
    totaisSheets.meta === sheets.dados.metaTotal &&
    totaisSheets.realizado ===
      sheets.dados.realizadoTotal &&
    totaisSheets.atingimento ===
      sheets.dados.atingimento &&
    totaisSheets.gap === sheets.dados.gap &&
    totaisSheets.totalRegioes ===
      sheets.dados.totalRegioes;

  if (
    contratos.registros.length !== 1 ||
    contratos.colunas.length !== 1 ||
    contratos.colunas[0].nome !== "count"
  ) {
    throw new Error(
      "Estrutura do KPI de contratos inválida."
    );
  }

  const totalContratos = validarNumero(
    contratos.registros[0].count,
    "contratos renovados"
  );

  const totalRegional =
    relatorio.totais.metabase.realizado;

  const diferencaContratos =
    totalContratos - totalRegional;

  return {
    ...relatorio,

    consistente:
      relatorio.consistente &&
      consolidadoSheetsConsistente,

    consolidadoSheetsConsistente,

    validacaoContratos: {
      perguntaId: 41,
      totalContratos,
      totalRegional,
      diferenca: diferencaContratos,
      valoresIguais: diferencaContratos === 0,
      regraNegocioConfirmada: false
    },

    fontes: {
      sheets: {
        versao: sheets.versao,
        data: sheets.data
      },
      metabase: {
        perguntaId: metabase.perguntaId,
        link: metabase.link,
        data: metabase.data
      }
    }
  };
}

// ========================================
// FORMATAR RELATÓRIO
// ========================================

function formatarRelatorioConsistencia(relatorio) {

  const percentual =
    relatorio.taxaConsistencia
      .toFixed(2)
      .replace(".", ",");

  const mensagens = [

    "🔍 *RELATÓRIO DE CONSISTÊNCIA DE DADOS*",
    "",
    "Fontes: Google Sheets e Metabase",
    "",

    relatorio.consistente
      ? "✅ Status: DADOS CONSISTENTES"
      : "⚠️ Status: DIVERGÊNCIAS IDENTIFICADAS",

    "",
    `Regiões verificadas: ${relatorio.totalRegioes}`,
    `Regiões consistentes: ${relatorio.totalConsistentes}`,
    `Regiões divergentes: ${relatorio.totalDivergencias}`,
    `Taxa de consistência: ${percentual}%`,
    "",
    "📊 *TOTAIS CONSOLIDADOS*",
    "",
    "*Google Sheets*",
    `Meta: ${relatorio.totais.sheets.meta}`,
    `Realizado: ${relatorio.totais.sheets.realizado}`,
    `Gap: ${relatorio.totais.sheets.gap}`,
    "",
    "*Metabase*",
    `Meta: ${relatorio.totais.metabase.meta}`,
    `Realizado: ${relatorio.totais.metabase.realizado}`,
    `Gap: ${relatorio.totais.metabase.gap}`,
    ""

  ];

  if (relatorio.divergencias.length > 0) {

    mensagens.push("⚠️ *DIVERGÊNCIAS*");

    for (const item of relatorio.divergencias) {

      mensagens.push(`• ${item.regiao}`);

      if (item.status === "REGIAO_AUSENTE") {

        mensagens.push(
          `  Fonte ausente: ${item.fonteAusente}`
        );

      } else {

        mensagens.push(
          `  Diferença de meta: ${item.diferencaMeta}`,
          `  Diferença de realizado: ${item.diferencaRealizado}`
        );
      }
    }
  }

  if (
    relatorio.consolidadoSheetsConsistente === false
  ) {
    mensagens.push(
      "",
      "⚠️ Totais do Sheets incompatíveis com os registros."
    );
  }

  if (relatorio.validacaoContratos) {

    const kpi = relatorio.validacaoContratos;

    mensagens.push(
      "",
      "📋 *VALIDAÇÃO DO KPI DE CONTRATOS*",
      `Total de contratos: ${kpi.totalContratos}`,
      `Realizado regional: ${kpi.totalRegional}`,
      `Diferença: ${kpi.diferenca}`,
      "",
      kpi.valoresIguais
        ? "✅ Valores numericamente iguais."
        : "⚠️ Valores numericamente diferentes.",
      "Regra de negócio e período ainda não confirmados."
    );
  }

  return mensagens.join("\n");
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {
  normalizarRegiao,
  normalizarRegistros,
  consolidarIndicadores,
  compararFontes,
  validarConsistencia,
  formatarRelatorioConsistencia
};

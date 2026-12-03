
const CONFIG = Object.freeze({

  contratos: [
    "contratos_renovados",
    "count",
    "TOTAL DE CONTRATOS RENOVADOS",
    "inteiro"
  ],

  receita: [
    "receita_renovada",
    "sum",
    "RECEITA ANUAL RENOVADA",
    "moeda"
  ],

  renovacao: [
    "taxa_renovacao",
    "taxa_renovacao_pct",
    "TAXA DE RENOVAÇÃO",
    "percentual"
  ],

  conversao: [
    "conversao_comercial",
    "conversao_comercial_pct",
    "CONVERSÃO COMERCIAL",
    "percentual"
  ],

  professores: [
    "participacao_professores",
    null,
    "PARTICIPAÇÃO DOS PROFESSORES",
    "tabela"
  ]

});

// ========================================
// VALIDAR E FORMATAR VALORES NUMÉRICOS
// ========================================

function numero(valor, tipo) {

  if (
    typeof valor !== "number" ||
    !Number.isFinite(valor) ||
    valor < 0 ||
    (
      tipo === "inteiro" &&
      !Number.isSafeInteger(valor)
    ) ||
    (
      tipo === "percentual" &&
      valor > 100
    )
  ) {

    throw new Error("Indicador inválido.");
  }

  // FORMATAÇÃO MONETÁRIA

  if (tipo === "moeda") {

    return valor.toLocaleString("pt-BR", {

      style: "currency",

      currency: "BRL"

    });
  }

  // FORMATAÇÃO PERCENTUAL

  if (tipo === "percentual") {

    return valor.toLocaleString("pt-BR", {

      minimumFractionDigits: 2,

      maximumFractionDigits: 2

    }) + "%";
  }

  // FORMATAÇÃO NUMÉRICA

  return valor.toLocaleString("pt-BR");
}

// ========================================
// ESCAPAR CARACTERES ESPECIAIS DO SLACK
// ========================================

function escapar(valor) {

  return String(valor)

    .replace(/&/g, "&amp;")

    .replace(/</g, "&lt;")

    .replace(/>/g, "&gt;");
}

// ========================================
// FORMATAR INDICADORES DO METABASE
// ========================================

function formatarIndicador(comando, resposta) {

  if (!Object.hasOwn(CONFIG, comando)) {

    throw new Error(
      "Indicador não autorizado."
    );
  }

  const [
    ,
    campo,
    titulo,
    tipo
  ] = CONFIG[comando];

  if (
    !resposta?.sucesso ||
    !Array.isArray(resposta.registros) ||
    !resposta.registros.length
  ) {

    throw new Error(
      "Consulta sem dados válidos."
    );
  }

  let linhas;

  // ======================================
  // INDICADORES TABULARES
  // ======================================

  if (tipo === "tabela") {

    linhas = resposta.registros.map(registro => {

      if (
        typeof registro.regiao !== "string" ||
        !registro.regiao.trim()
      ) {

        throw new Error("Região inválida.");
      }

      const regiao = escapar(
        registro.regiao
      );

      const percentual = numero(
        registro.taxa_participacao_pct,
        "percentual"
      );

      const concluintes = numero(
        registro.professores_concluintes,
        "inteiro"
      );

      const convidados = numero(
        registro.professores_convidados,
        "inteiro"
      );

      return (
        `• *${regiao}*: ${percentual} ` +
        `(${concluintes} concluintes / ` +
        `${convidados} convidados)`
      );

    });

  // ======================================
  // INDICADORES INDIVIDUAIS
  // ======================================

  } else {

    if (resposta.registros.length !== 1) {

      throw new Error(
        "Esperado um único registro."
      );
    }

    const valor = numero(
      resposta.registros[0][campo],
      tipo
    );

    linhas = [

      `*${valor}*`

    ];
  }

  // ======================================
  // MONTAR RESPOSTA PARA O SLACK
  // ======================================

  return [

    `📊 *${titulo}*`,

    "",

    ...linhas,

    "",

    "Fonte: PostgreSQL via Metabase",

    `Pergunta: ${escapar(resposta.nome)}`,

    `<${resposta.link}|Visualizar consulta no Metabase>`

  ].join("\n");
}

// ========================================
// EXECUTAR INDICADOR AUTORIZADO
// ========================================

async function executarIndicador(
  comando,
  api = require("./metabase")
) {

  if (!Object.hasOwn(CONFIG, comando)) {

    throw new Error(
      "Indicador não autorizado."
    );
  }

  const chaveConsulta = CONFIG[comando][0];

  const resposta =
    await api.executarConsultaCatalogo(
      chaveConsulta
    );

  return formatarIndicador(
    comando,
    resposta
  );
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {

  executarIndicador,

  formatarIndicador

};

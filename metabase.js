
require("dotenv").config();

const {

  obterConsultaCatalogo,
  consultaAutorizada

} = require("./catalogo-metabase");

// ========================================
// CONFIGURAÇÕES
// ========================================

const METABASE_URL = String(
  process.env.METABASE_URL || ""
).replace(/\/+$/, "");

const METABASE_API_KEY =
  process.env.METABASE_API_KEY;

// ========================================
// VALIDAR CONFIGURAÇÕES
// ========================================

function validarConfiguracoes() {

  if (!METABASE_URL) {

    throw new Error(
      "METABASE_URL não configurada no .env."
    );
  }

  if (!METABASE_API_KEY) {

    throw new Error(
      "METABASE_API_KEY não configurada no .env."
    );
  }
}

// ========================================
// COMUNICAÇÃO COM A API
// ========================================

async function requisitarMetabase(
  endpoint,
  metodo = "GET",
  corpo = null
) {

  validarConfiguracoes();

  const url = `${METABASE_URL}${endpoint}`;

  const opcoes = {

    method: metodo,

    headers: {

      "Content-Type": "application/json",
      "Accept": "application/json",
      "X-API-Key": METABASE_API_KEY

    },

    signal: AbortSignal.timeout(30000)

  };

  if (corpo !== null) {

    opcoes.body = JSON.stringify(corpo);

  }

  console.log(
    `[METABASE] ${metodo} ${endpoint}`
  );

  const resposta = await fetch(url, opcoes);

  if (!resposta.ok) {

    if (resposta.status === 401) {

      throw new Error(
        "Metabase: autenticação inválida (401)."
      );
    }

    if (resposta.status === 403) {

      throw new Error(
        "Metabase: acesso não autorizado (403)."
      );
    }

    if (resposta.status === 404) {

      throw new Error(
        `Metabase: recurso não encontrado (404): ${endpoint}`
      );
    }

    throw new Error(
      `Metabase: erro HTTP ${resposta.status}.`
    );
  }

  return await resposta.json();
}

// ========================================
// FUNÇÕES DE CONEXÃO E DESCOBERTA
// ========================================

async function verificarConexao() {

  return await requisitarMetabase(
    "/api/health"
  );
}

async function obterUsuarioAtual() {

  return await requisitarMetabase(
    "/api/user/current"
  );
}

async function listarBancos() {

  return await requisitarMetabase(
    "/api/database"
  );
}

async function listarPerguntas() {

  return await requisitarMetabase(
    "/api/card"
  );
}

async function listarColecoes() {

  return await requisitarMetabase(
    "/api/collection"
  );
}

async function obterDashboard(id) {

  if (!Number.isInteger(id) || id <= 0) {

    throw new Error(
      "ID do dashboard inválido."
    );
  }

  return await requisitarMetabase(
    `/api/dashboard/${id}`
  );
}

async function obterVersao() {

  const resposta = await requisitarMetabase(
    "/api/session/properties"
  );

  return resposta.version || null;
}

// ========================================
// OBTER METADADOS DE PERGUNTA
// ========================================

async function obterPergunta(id) {

  if (!consultaAutorizada(id)) {

    throw new Error(
      `Pergunta não autorizada: ${id}`
    );
  }

  return await requisitarMetabase(
    `/api/card/${id}`
  );
}

// ========================================
// NORMALIZAR RESULTADOS
// ========================================

function normalizarResultado(resposta) {

  if (
    resposta?.status === "failed" ||
    resposta?.status === "interrupted" ||
    resposta?.error
  ) {

    throw new Error(
      "O Metabase não concluiu a consulta."
    );
  }

  const dados = resposta?.data;

  if (
    !dados ||
    !Array.isArray(dados.cols) ||
    !Array.isArray(dados.rows)
  ) {

    throw new Error(
      "Formato de resultado do Metabase inválido."
    );
  }

  const nomesUtilizados = new Set();

  const colunas = dados.cols.map(
    (coluna, indice) => {

      const nomeOriginal =
        coluna.name ||
        coluna.display_name ||
        `coluna_${indice + 1}`;

      let nome = nomeOriginal;
      let sufixo = 2;

      while (nomesUtilizados.has(nome)) {

        nome = `${nomeOriginal}_${sufixo}`;
        sufixo++;

      }

      nomesUtilizados.add(nome);

      return {

        nome,
        exibicao: coluna.display_name || nome,
        tipo: coluna.base_type || null

      };
    }
  );

  const registros = dados.rows.map(linha => {

    if (
      !Array.isArray(linha) ||
      linha.length !== colunas.length
    ) {

      throw new Error(
        "Linha incompatível com as colunas."
      );
    }

    return Object.fromEntries(

      colunas.map((coluna, indice) => [

        coluna.nome,
        linha[indice]

      ])

    );
  });

  return {

    colunas,
    registros,
    totalRegistros: registros.length

  };
}

// ========================================
// EXECUTAR PERGUNTA AUTORIZADA
// ========================================

async function executarPergunta(id) {

  if (!Number.isInteger(id)) {

    throw new Error(
      "ID da pergunta inválido."
    );
  }

  if (!consultaAutorizada(id)) {

    throw new Error(
      `Pergunta não autorizada: ${id}`
    );
  }

  const inicio = Date.now();

  const resposta = await requisitarMetabase(

    `/api/card/${id}/query`,
    "POST",
    {
      parameters: []
    }

  );

  const resultado =
    normalizarResultado(resposta);

  return {

    sucesso: true,

    fonte: "metabase",

    perguntaId: id,

    ...resultado,

    tempoExecucaoMs: Date.now() - inicio,

    link: `${METABASE_URL}/question/${id}`,

    data: new Date().toISOString()

  };
}

// ========================================
// EXECUTAR CONSULTA PELO CATÁLOGO
// ========================================

async function executarConsultaCatalogo(chave) {

  const consulta = obterConsultaCatalogo(chave);

  const resultado = await executarPergunta(
    consulta.id
  );

  return {

    ...resultado,

    chave,

    nome: consulta.nome,

    categoria: consulta.categoria,

    tipo: consulta.tipo

  };
}

// ========================================
// LINK DO DASHBOARD
// ========================================

function obterLinkDashboard() {

  const id = Number(
    process.env.METABASE_DASHBOARD_ID
  );

  if (!Number.isInteger(id) || id <= 0) {

    throw new Error(
      "METABASE_DASHBOARD_ID inválido."
    );
  }

  return `${METABASE_URL}/dashboard/${id}`;
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {

  verificarConexao,
  obterUsuarioAtual,
  listarBancos,
  listarPerguntas,
  listarColecoes,
  obterDashboard,
  obterVersao,
  obterPergunta,
  normalizarResultado,
  executarPergunta,
  executarConsultaCatalogo,
  obterLinkDashboard

};

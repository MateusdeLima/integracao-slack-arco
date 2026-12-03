
const {
  interpretarConsulta
} = require("./gemini");

const {
  normalizarTexto,
  consultarCache,
  salvarCache
} = require("./cache");

// ========================================
// CONFIGURAÇÕES
// ========================================

const REGIOES = [
  "Centro-Oeste",
  "Nordeste",
  "Sudeste",
  "Norte",
  "Sul"
];

const COMANDOS_VALIDOS = new Set([
  "resumo",
  "criticos",
  ...REGIOES.map(regiao => `regiao ${regiao}`)
]);

let geminiBloqueadaAte = 0;

// ========================================
// INTERPRETAR POR REGRAS
// ========================================

function interpretarPorRegras(pergunta) {

  const texto = normalizarTexto(pergunta);

  // Comandos diretos
  if (texto === "resumo") {
    return "resumo";
  }

  if (texto === "criticos") {
    return "criticos";
  }

  for (const regiao of REGIOES) {
    if (texto === `regiao ${normalizarTexto(regiao)}`) {
      return `regiao ${regiao}`;
    }
  }

  // Perguntas regionais simples
  for (const regiao of REGIOES) {

    const nome = normalizarTexto(regiao);

    const padroes = [
      `como esta o desempenho do ${nome}`,
      `como esta o desempenho da regiao ${nome}`,
      `como esta a performance do ${nome}`,
      `quantas renovacoes foram realizadas no ${nome}`,
      `qual e o atingimento de meta do ${nome}`,
      `me mostre os indicadores da regiao ${nome}`,
      `qual e a meta do ${nome}`,
      `qual e a performance do ${nome}`
    ];

    if (padroes.includes(texto)) {
      return `regiao ${regiao}`;
    }
  }

  // Perguntas sobre regiões críticas
  const perguntasCriticas = [
    "quais regioes estao em situacao critica",
    "quais sao as regioes criticas",
    "me mostre as regioes criticas",
    "quais regioes estao criticas"
  ];

  if (perguntasCriticas.includes(texto)) {
    return "criticos";
  }

  // Perguntas sobre performance geral
  const perguntasResumo = [
    "como esta nossa performance geral",
    "como esta a performance geral",
    "qual e a meta total",
    "qual e o atingimento geral",
    "me mostre o resumo geral",
    "quantas renovacoes foram realizadas",
    "qual e o resultado geral"
  ];

  if (perguntasResumo.includes(texto)) {
    return "resumo";
  }

  return null;
}

// ========================================
// EXTRAIR INFORMAÇÕES DO ERRO DA GEMINI
// ========================================

function identificarErroGemini(erro) {

  let detalhes = {};

  try {
    detalhes = JSON.parse(erro.message).error || {};
  } catch {
    // A mensagem pode não estar em formato JSON
  }

  const status = Number(
    detalhes.code ||
    erro.status ||
    erro.code ||
    0
  );

  const mensagem = String(
    detalhes.message || erro.message || ""
  );

  const limiteAtingido =
    status === 429 ||
    /\b429\b|RESOURCE_EXHAUSTED/i.test(mensagem);

  const retryInfo = Array.isArray(detalhes.details)
    ? detalhes.details.find(item =>
        String(item["@type"] || "").includes("RetryInfo")
      )
    : null;

  const segundos = parseFloat(
    retryInfo?.retryDelay || ""
  );

  const esperaMs =
    Number.isFinite(segundos) && segundos > 0
      ? segundos * 1000
      : 60000;

  return {
    limiteAtingido,
    esperaMs,
    status
  };
}

// ========================================
// RESPOSTA DE FALLBACK
// ========================================

function gerarFallback(motivo) {

  return {
    consulta: null,
    origem: "fallback",
    motivo: motivo
  };
}

// ========================================
// INTERPRETADOR INTELIGENTE
// ========================================

async function interpretarPergunta(pergunta) {

  // 1. Verificar cache
  const consultaCache = consultarCache(pergunta);

  if (consultaCache) {

    console.log("[CACHE] Interpretação recuperada.");

    return {
      consulta: consultaCache,
      origem: "cache"
    };
  }

  // 2. Verificar regras locais
  const consultaLocal = interpretarPorRegras(pergunta);

  if (consultaLocal) {

    console.log("[REGRAS] Interpretado sem utilizar IA.");

    salvarCache(pergunta, consultaLocal);

    return {
      consulta: consultaLocal,
      origem: "regras"
    };
  }

  // 3. Verificar circuit breaker
  if (Date.now() < geminiBloqueadaAte) {

    console.log("[FALLBACK] Gemini temporariamente bloqueada.");

    return gerarFallback("limite_api");
  }

  // 4. Consultar inteligência artificial
  try {

    console.log("[GEMINI] Interpretando nova pergunta.");

    const consulta = await interpretarConsulta(pergunta);

    // Validar retorno da IA
    if (consulta === "desconhecido") {
      return {
        consulta: "desconhecido",
        origem: "gemini"
      };
    }

    if (!COMANDOS_VALIDOS.has(consulta)) {
      return gerarFallback("consulta_invalida");
    }

    // Armazenar somente interpretações válidas
    salvarCache(pergunta, consulta);

    return {
      consulta: consulta,
      origem: "gemini"
    };

  } catch (erro) {

    const informacoes = identificarErroGemini(erro);

    // Tratamento específico do erro 429
    if (informacoes.limiteAtingido) {

      geminiBloqueadaAte =
        Date.now() + informacoes.esperaMs;

      console.warn("[FALLBACK] Limite da Gemini atingido.");

      console.warn(
        "Nova tentativa permitida após:",
        new Date(geminiBloqueadaAte).toLocaleString("pt-BR")
      );

      return gerarFallback("limite_api");
    }

    console.warn("[FALLBACK] Gemini indisponível.");

    return gerarFallback("erro_api");
  }
}

// ========================================
// ESTATÍSTICAS DO INTERPRETADOR
// ========================================

function statusInterpretador() {

  const bloqueada = Date.now() < geminiBloqueadaAte;

  return {
    geminiBloqueada: bloqueada,

    novaTentativa: bloqueada
      ? new Date(geminiBloqueadaAte).toISOString()
      : null
  };
}

// ========================================
// EXPORTAR FUNÇÕES
// ========================================

module.exports = {
  interpretarPergunta,
  interpretarPorRegras,
  statusInterpretador
};

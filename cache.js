
 // ========================================
// CONFIGURAÇÃO DO CACHE
// ========================================

const cache = new Map();

const TEMPO_EXPIRACAO = 24 * 60 * 60 * 1000;
const LIMITE_CACHE = 500;

// ========================================
// NORMALIZAR TEXTO
// ========================================

function normalizarTexto(texto) {
  return String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[?!.,;:]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ========================================
// CONSULTAR CACHE
// ========================================

function consultarCache(pergunta) {
  const chave = normalizarTexto(pergunta);

  const registro = cache.get(chave);

  if (!registro) {
    return null;
  }

  // Verificar expiração
  if (Date.now() >= registro.expiracao) {
    cache.delete(chave);
    return null;
  }

  return registro.consulta;
}

// ========================================
// SALVAR INTERPRETAÇÃO NO CACHE
// ========================================

function salvarCache(pergunta, consulta) {
  const chave = normalizarTexto(pergunta);

  // Limitar o tamanho do cache
  if (cache.size >= LIMITE_CACHE) {
    const primeiraChave = cache.keys().next().value;
    cache.delete(primeiraChave);
  }

  cache.set(chave, {
    consulta: consulta,
    expiracao: Date.now() + TEMPO_EXPIRACAO
  });
}

// ========================================
// LIMPAR CACHE
// ========================================

function limparCache() {
  cache.clear();
}

// ========================================
// ESTATÍSTICAS
// ========================================

function estatisticasCache() {
  for (const [chave, registro] of cache) {
    if (Date.now() >= registro.expiracao) {
      cache.delete(chave);
    }
  }

  return {
    registros: cache.size,
    limite: LIMITE_CACHE,
    validadeHoras: 24
  };
}

// ========================================
// EXPORTAR FUNÇÕES
// ========================================

module.exports = {
  normalizarTexto,
  consultarCache,
  salvarCache,
  limparCache,
  estatisticasCache
};

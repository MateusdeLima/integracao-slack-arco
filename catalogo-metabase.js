
const CATALOGO_METABASE = Object.freeze({

  renovacoes_regiao: Object.freeze({

    id: 40,
    bancoId: 2,
    nome: "Metas vs Realizado - Renovações por Região",
    categoria: "performance",
    descricao: "Metas e renovações realizadas por região.",
    tipo: "tabela"

  }),

  contratos_renovados: Object.freeze({

    id: 41,
    bancoId: 2,
    nome: "KPI - Total de Contratos Renovados",
    categoria: "performance",
    descricao: "Volume total de contratos renovados.",
    tipo: "indicador"

  }),

  receita_renovada: Object.freeze({

    id: 42,
    bancoId: 2,
    nome: "KPI - Receita Anual Renovada",
    categoria: "financeiro",
    descricao: "Receita anual associada às renovações.",
    tipo: "indicador"

  }),

  taxa_renovacao: Object.freeze({

    id: 43,
    bancoId: 2,
    nome: "KPI - Taxa de Renovação",
    categoria: "performance",
    descricao: "Taxa de renovação dos contratos.",
    tipo: "indicador"

  }),

  conversao_comercial: Object.freeze({

    id: 44,
    bancoId: 2,
    nome: "KPI - Conversão Comercial",
    categoria: "comercial",
    descricao: "Indicador de conversão comercial.",
    tipo: "indicador"

  }),

  participacao_professores: Object.freeze({

    id: 45,
    bancoId: 2,
    nome: "Participação dos Professores por Região (%)",
    categoria: "educacional",
    descricao: "Participação dos professores por região.",
    tipo: "tabela"

  })

});

// ========================================
// LISTAR CONSULTAS AUTORIZADAS
// ========================================

function listarConsultasAutorizadas() {

  return Object.entries(CATALOGO_METABASE)
    .map(([chave, consulta]) => ({

      chave,
      ...consulta

    }));
}

// ========================================
// OBTER CONSULTA PELA CHAVE
// ========================================

function obterConsultaCatalogo(chave) {

  if (!Object.hasOwn(CATALOGO_METABASE, chave)) {

    throw new Error(
      `Consulta não autorizada: ${chave}`
    );
  }

  return CATALOGO_METABASE[chave];
}

// ========================================
// VALIDAR ID DA PERGUNTA
// ========================================

function consultaAutorizada(id) {

  return Object.values(CATALOGO_METABASE)
    .some(consulta => consulta.id === id);
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {

  CATALOGO_METABASE,
  listarConsultasAutorizadas,
  obterConsultaCatalogo,
  consultaAutorizada

};

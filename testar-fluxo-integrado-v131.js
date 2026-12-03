
// ========================================
// TESTES INTEGRADOS DE SINCRONIZAÇÃO
// CLIENTE V1.3.1
// MOTOR V1.3
// PROTOCOLO ARCO-SYNC-V1.3
// ========================================

const assert = require("node:assert/strict");
const crypto = require("node:crypto");

// ========================================
// CONFIGURAÇÕES FICTÍCIAS
// ========================================

const registrosOriginais = [
  { regiao: "Centro-Oeste", meta: 132, realizado: 10 },
  { regiao: "Nordeste", meta: 138, realizado: 6 },
  { regiao: "Norte", meta: 118, realizado: 7 },
  { regiao: "Sudeste", meta: 110, realizado: 8 },
  { regiao: "Sul", meta: 106, realizado: 9 }
];

const segredoFicticio = "a".repeat(64);

const variaveis = {
  APPS_SCRIPT_URL:
    "https://script.google.com/macros/s/teste-ficticio/exec",

  APPS_SCRIPT_API_KEY:
    "chave-principal-ficticia",

  SINCRONIZACAO_API_KEY:
    "chave-sincronizacao-ficticia",

  SINCRONIZACAO_HMAC_SECRET:
    segredoFicticio
};

const ambienteOriginal = { ...process.env };

for (const [nome, valor] of Object.entries(variaveis)) {
  process.env[nome] = valor;
}

// ========================================
// ESTADO DO SERVIDOR SIMULADO
// ========================================

let estado;

function copiar(valor) {
  return JSON.parse(JSON.stringify(valor));
}

function reiniciarEstado() {
  estado = {
    escritaHabilitada: true,
    versao: "1.3",

    registros: copiar(registrosOriginais),

    seguranca: {
      versaoProtocolo: "ARCO-SYNC-V1.3",
      hmacConfigurado: true,
      aprovacaoObrigatoria: true,
      nonceObrigatorio: true,
      validadeAprovacaoMs: 900000
    },

    aprovacoes: new Map(),
    nonces: new Set(),
    requisicoes: [],

    extracoes: 0,
    simulacoes: 0,
    execucoes: 0,

    historicoRegistrado: true,
    omitirAprovacao: false,
    aprovacaoExpirada: false,
    aprovacaoInvalida: false,

    alterarBase: false,
    falhaComunicacao: false,
    relatorioDivergente: false,
    falhaRollback: false,

    bloqueioEmergencial: true,
    semAlteracoes: false,

    modificarSimulacao: null,
    modificarExecucao: null
  };
}

reiniciarEstado();

// ========================================
// INTERCEPTAR METABASE
// ========================================

const caminhoMetabase = require.resolve("./metabase");

const cacheMetabaseOriginal =
  require.cache[caminhoMetabase];

require.cache[caminhoMetabase] = {
  id: caminhoMetabase,
  filename: caminhoMetabase,
  loaded: true,

  exports: {
    executarConsultaCatalogo: async chave => {
      assert.equal(chave, "renovacoes_regiao");

      estado.extracoes++;

      return {
        sucesso: true,
        perguntaId: 40,
        tempoExecucaoMs: 10,

        colunas: [
          { nome: "regiao", exibicao: "Regiao" },
          { nome: "sum", exibicao: "Soma de Meta" },
          { nome: "sum_2", exibicao: "Soma de Realizado" }
        ],

        registros: estado.registros.map(r => ({
          regiao: r.regiao,
          sum: r.meta,
          sum_2: r.realizado
        }))
      };
    }
  }
};

// ========================================
// VALIDAR HMAC INDEPENDENTEMENTE
// ========================================

function validarAssinaturaMock(payload) {
  const registros = payload.registros
    .map(r => ({
      regiao: r.regiao,
      meta: r.meta,
      realizado: r.realizado
    }))
    .sort((a, b) =>
      a.regiao < b.regiao
        ? -1
        : a.regiao > b.regiao
          ? 1
          : 0
    );

  const mensagem = JSON.stringify({
    protocolo: "ARCO-SYNC-V1.3",
    modo: payload.acao,
    fonte: payload.fonte,
    registros,
    dataExtracao: payload.dataExtracao,
    timestamp: payload.timestamp,
    nonce: payload.nonce,
    idAprovacao: payload.idAprovacao
  });

  const esperada = crypto
    .createHmac("sha256", segredoFicticio)
    .update(mensagem, "utf8")
    .digest("hex");

  assert.equal(payload.assinatura, esperada);

  for (const campo of [
    "segredoHmac",
    "hmacSecret",
    "SINCRONIZACAO_HMAC_SECRET"
  ]) {
    assert.equal(Object.hasOwn(payload, campo), false);
  }

  assert.ok(Number.isSafeInteger(payload.timestamp));

  assert.ok(
    Math.abs(Date.now() - payload.timestamp) < 300000
  );

  assert.match(
    payload.nonce,
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
  );

  assert.equal(
    estado.nonces.has(payload.nonce),
    false
  );

  estado.nonces.add(payload.nonce);
}

// ========================================
// GERAR ALTERAÇÕES SIMULADAS
// ========================================

function gerarAlteracoes(registros) {
  if (estado.semAlteracoes) {
    return [];
  }

  return registros.map(r => {
    const anterior = registrosOriginais.find(
      item => item.regiao === r.regiao
    );

    return {
      regiao: r.regiao,

      metaAnterior: anterior.meta,
      metaNova: r.meta,

      realizadoAnterior: anterior.realizado,
      realizadoNovo: r.realizado,

      diferencaMeta:
        r.meta - anterior.meta,

      diferencaRealizado:
        r.realizado - anterior.realizado,

      percentualAlterado: true,
      alterado: true
    };
  });
}

// ========================================
// RESPOSTAS HTTP SIMULADAS
// ========================================

function responder(dados) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(dados)
  };
}

function rejeitar(codigoErro, mensagem) {
  return responder({
    sucesso: false,
    versao: "1.3",
    status: "REJEITADO",
    codigoErro,
    mensagem
  });
}

// ========================================
// INTERCEPTAR FETCH ANTES DO CLIENTE
// ========================================

const fetchOriginal = global.fetch;

global.fetch = async (url, opcoes) => {
  assert.equal(url, variaveis.APPS_SCRIPT_URL);
  assert.equal(opcoes.method, "POST");

  const payload = JSON.parse(opcoes.body);

  assert.equal(
    payload.apiKey,
    variaveis.APPS_SCRIPT_API_KEY
  );

  assert.equal(
    payload.sincronizacaoApiKey,
    variaveis.SINCRONIZACAO_API_KEY
  );

  assert.equal(
    payload.comando,
    "/sincronizacao"
  );

  estado.requisicoes.push(copiar(payload));

  // ======================================
  // STATUS
  // ======================================

  if (payload.acao === "status") {
    return responder({
      sucesso: true,
      versao: estado.versao,
      escritaHabilitada: estado.escritaHabilitada,
      seguranca: copiar(estado.seguranca)
    });
  }

  // ======================================
  // HISTÓRICO
  // ======================================

  if (payload.acao === "historico") {
    return responder({
      sucesso: true,
      versao: "1.3",
      historico: []
    });
  }

  assert.ok(
    ["simular", "executar"].includes(payload.acao)
  );

  assert.ok(
    ["Metabase", "Simulacao"].includes(payload.fonte)
  );

  const autenticada = payload.fonte === "Metabase";

  if (autenticada) {
    validarAssinaturaMock(payload);
  } else {
    assert.equal(payload.acao, "simular");

    for (const campo of [
      "assinatura",
      "nonce",
      "timestamp",
      "idAprovacao"
    ]) {
      assert.equal(
        Object.hasOwn(payload, campo),
        false
      );
    }
  }

  const idSincronizacao = crypto.randomUUID();

  const relatorio = {
    sucesso: true,
    versao: "1.3",
    idSincronizacao,

    modo: payload.acao,
    fonte: payload.fonte,

    registrosExtraidos: 5,
    registrosAtualizados: 0,

    metaTotal: payload.registros.reduce(
      (total, r) => total + r.meta,
      0
    ),

    realizadoTotal: payload.registros.reduce(
      (total, r) => total + r.realizado,
      0
    ),

    alteracoes: gerarAlteracoes(payload.registros),

    historicoRegistrado:
      estado.historicoRegistrado,

    duracaoMs: 10,

    autenticada,
    nonceConsumido: autenticada,

    aprovacao: null,
    aprovacaoConsumida: false,
    idAprovacaoConsumida: null,

    codigoErro: null,
    bloqueioEmergencial: null,

    mensagem: "Resposta simulada."
  };

  // ======================================
  // SIMULAÇÃO
  // ======================================

  if (payload.acao === "simular") {
    estado.simulacoes++;

    relatorio.status = "SIMULADO";

    if (autenticada) {
      assert.equal(payload.idAprovacao, "");
    }

    if (
      autenticada &&
      estado.historicoRegistrado &&
      !estado.omitirAprovacao
    ) {
      const idAprovacao = crypto.randomUUID();

      const expiraEm = Date.now() + (
        estado.aprovacaoExpirada
          ? -1000
          : 600000
      );

      relatorio.aprovacao = {
        idAprovacao,

        idSincronizacao:
          estado.aprovacaoInvalida
            ? crypto.randomUUID()
            : idSincronizacao,

        expiraEm:
          new Date(expiraEm).toISOString()
      };

      estado.aprovacoes.set(idAprovacao, {
        consumida: false,
        expiraEm,

        registros: JSON.stringify(
          payload.registros
        )
      });
    }

    if (estado.modificarSimulacao) {
      estado.modificarSimulacao(relatorio);
    }

    return responder(relatorio);
  }

  // ======================================
  // EXECUÇÃO
  // ======================================

  estado.execucoes++;

  assert.equal(payload.fonte, "Metabase");

  if (!estado.escritaHabilitada) {
    return rejeitar(
      "ESCRITA_NAO_AUTORIZADA",
      "Escrita bloqueada."
    );
  }

  const aprovacao = estado.aprovacoes.get(
    payload.idAprovacao
  );

  if (!aprovacao || aprovacao.consumida) {
    return rejeitar(
      "APROVACAO_INVALIDA",
      "Aprovação inválida."
    );
  }

  if (Date.now() >= aprovacao.expiraEm) {
    return rejeitar(
      "APROVACAO_EXPIRADA",
      "Aprovação expirada."
    );
  }

  if (estado.alterarBase) {
    return rejeitar(
      "BASE_ALTERADA",
      "A base foi alterada."
    );
  }

  if (
    aprovacao.registros !==
    JSON.stringify(payload.registros)
  ) {
    return rejeitar(
      "DADOS_DIVERGENTES",
      "Dados divergentes."
    );
  }

  aprovacao.consumida = true;

  relatorio.aprovacaoConsumida = true;

  relatorio.idAprovacaoConsumida =
    payload.idAprovacao;

  relatorio.status =
    relatorio.alteracoes.length > 0
      ? "SUCESSO"
      : "SEM_ALTERACOES";

  relatorio.registrosAtualizados =
    relatorio.alteracoes.length;

  // ======================================
  // FALHA DE ROLLBACK
  // ======================================

  if (estado.falhaRollback) {
    estado.escritaHabilitada = false;

    return responder({
      ...relatorio,
      sucesso: false,
      status: "ERRO",
      registrosAtualizados: null,
      codigoErro: "ROLLBACK_NAO_CONFIRMADO",
      bloqueioEmergencial: true,
      mensagem: "Rollback não confirmado."
    });
  }

  // ======================================
  // FALHA DE COMUNICAÇÃO
  // ======================================

  if (estado.falhaComunicacao) {
    throw new Error(
      "Timeout simulado após processamento."
    );
  }

  // ======================================
  // FALHA DE AUDITORIA
  // ======================================

  if (!estado.historicoRegistrado) {
    relatorio.codigoErro = "FALHA_AUDITORIA";

    relatorio.bloqueioEmergencial =
      estado.bloqueioEmergencial;

    if (estado.bloqueioEmergencial) {
      estado.escritaHabilitada = false;
    }
  }

  // ======================================
  // RELATÓRIO DIVERGENTE
  // ======================================

  if (estado.relatorioDivergente) {
    relatorio.alteracoes[0].realizadoAnterior++;

    relatorio.alteracoes[0].diferencaRealizado =
      relatorio.alteracoes[0].realizadoNovo -
      relatorio.alteracoes[0].realizadoAnterior;
  }

  if (estado.modificarExecucao) {
    estado.modificarExecucao(relatorio);
  }

  return responder(relatorio);
};

// ========================================
// CARREGAR CLIENTE REAL
// ========================================

const caminhoSincronizacao =
  require.resolve("./sincronizacao");

const cacheSincronizacaoOriginal =
  require.cache[caminhoSincronizacao];

delete require.cache[caminhoSincronizacao];

const {
  CONFIG_SINCRONIZACAO,
  simularSincronizacao,
  executarSincronizacao,
  requisitarSincronizacao,
  consultarStatusSincronizacao,
  formatarRelatorioSincronizacao
} = require("./sincronizacao");

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function executarAprovada(simulacao) {
  return executarSincronizacao({
    confirmar: true,
    simulacaoAprovada: simulacao
  });
}

function erroSeguranca(erro) {
  return erro.codigoErro ===
    "RESPOSTA_SEGURANCA_INCONSISTENTE";
}

function erroResultadoRemoto(erro) {
  return erro.codigoErro ===
    "RESULTADO_REMOTO_NAO_CONFIRMADO";
}

// ========================================
// REGISTRAR TESTES
// ========================================

const testes = [];

function adicionar(nome, funcao) {
  testes.push({ nome, funcao });
}

// ========================================
// REGRESSÃO DOS 22 CENÁRIOS ANTERIORES
// ========================================

adicionar("Fluxo completo de simulação e execução", async () => {
  const simulacao = await simularSincronizacao();

  assert.equal(simulacao.status, "SIMULADO");
  assert.ok(simulacao.aprovacao);

  assert.equal(
    simulacao.validacaoCliente.classificacao,
    "SIMULACAO_VALIDADA"
  );

  const resultado = await executarAprovada(simulacao);

  assert.equal(resultado.sucesso, true);
  assert.equal(resultado.status, "SUCESSO");
  assert.equal(resultado.registrosAtualizados, 5);
  assert.equal(estado.execucoes, 1);

  assert.equal(
    resultado.validacaoCliente.classificacao,
    "EXECUCAO_VALIDADA"
  );
});

adicionar("Aprovação original encaminhada", async () => {
  const simulacao = await simularSincronizacao();

  await executarAprovada(simulacao);

  const requisicao = estado.requisicoes.find(
    r => r.acao === "executar"
  );

  assert.equal(
    requisicao.idAprovacao,
    simulacao.aprovacao.idAprovacao
  );
});

adicionar("Nova extração antes da execução", async () => {
  const simulacao = await simularSincronizacao();

  await executarAprovada(simulacao);

  assert.equal(estado.extracoes, 2);
  assert.equal(estado.simulacoes, 1);
});

adicionar("Nonces distintos", async () => {
  const simulacao = await simularSincronizacao();

  await executarAprovada(simulacao);

  assert.equal(estado.nonces.size, 2);
});

adicionar("Consumo da aprovação no servidor simulado", async () => {
  const simulacao = await simularSincronizacao();

  await executarAprovada(simulacao);

  const aprovacao = estado.aprovacoes.get(
    simulacao.aprovacao.idAprovacao
  );

  assert.equal(aprovacao.consumida, true);
});

adicionar("Reutilização local bloqueada", async () => {
  const simulacao = await simularSincronizacao();

  await executarAprovada(simulacao);

  await assert.rejects(
    executarAprovada(simulacao),
    /Simulação aprovada/
  );

  assert.equal(estado.execucoes, 1);
});

adicionar("Confirmação explícita obrigatória", async () => {
  const simulacao = await simularSincronizacao();

  await assert.rejects(
    executarSincronizacao({
      confirmar: false,
      simulacaoAprovada: simulacao
    }),
    /Confirmação/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Cópia da aprovação rejeitada", async () => {
  const simulacao = await simularSincronizacao();

  await assert.rejects(
    executarAprovada({ ...simulacao }),
    /Simulação aprovada/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Escrita bloqueada impede execução", async () => {
  const simulacao = await simularSincronizacao();

  estado.escritaHabilitada = false;

  await assert.rejects(
    executarAprovada(simulacao),
    /Escrita desabilitada/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Mudança dos dados do Metabase detectada", async () => {
  const simulacao = await simularSincronizacao();

  estado.registros[0].realizado++;

  await assert.rejects(
    executarAprovada(simulacao),
    /Dados do Metabase mudaram/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Alteração da base rejeitada remotamente", async () => {
  const simulacao = await simularSincronizacao();

  estado.alterarBase = true;

  const resultado = await executarAprovada(simulacao);

  assert.equal(resultado.sucesso, false);
  assert.equal(resultado.codigoErro, "BASE_ALTERADA");
});

adicionar("Aprovação ausente rejeitada", async () => {
  estado.omitirAprovacao = true;

  await assert.rejects(
    simularSincronizacao(),
    /Aprovação do servidor ausente/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Aprovação expirada rejeitada", async () => {
  estado.aprovacaoExpirada = true;

  await assert.rejects(
    simularSincronizacao(),
    /expirada/i
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Aprovação vinculada incorretamente rejeitada", async () => {
  estado.aprovacaoInvalida = true;

  await assert.rejects(
    simularSincronizacao(),
    erroSeguranca
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Simulação sem histórico rejeitada", async () => {
  estado.historicoRegistrado = false;

  await assert.rejects(
    simularSincronizacao(),
    erroSeguranca
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Motor incompatível bloqueia execução", async () => {
  const simulacao = await simularSincronizacao();

  estado.versao = "1.2";

  await assert.rejects(
    executarAprovada(simulacao),
    /Versão.*incompatível/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Execução direta proibida", async () => {
  await assert.rejects(
    requisitarSincronizacao("executar"),
    /Execução direta proibida/
  );

  assert.equal(estado.requisicoes.length, 0);
});

adicionar("Concorrência não reutiliza aprovação", async () => {
  const simulacao = await simularSincronizacao();

  const resultados = await Promise.allSettled([
    executarAprovada(simulacao),
    executarAprovada(simulacao)
  ]);

  assert.equal(
    resultados.filter(
      r => r.status === "fulfilled"
    ).length,
    1
  );

  assert.equal(
    resultados.filter(
      r => r.status === "rejected"
    ).length,
    1
  );

  assert.equal(estado.execucoes, 1);
});

adicionar("Timeout sem repetição automática", async () => {
  const simulacao = await simularSincronizacao();

  estado.falhaComunicacao = true;

  await assert.rejects(
    executarAprovada(simulacao),
    erroResultadoRemoto
  );

  assert.equal(estado.execucoes, 1);

  await assert.rejects(
    executarAprovada(simulacao),
    /Simulação aprovada/
  );

  assert.equal(estado.execucoes, 1);
});

adicionar("Relatório final divergente detectado", async () => {
  const simulacao = await simularSincronizacao();

  estado.relatorioDivergente = true;

  await assert.rejects(
    executarAprovada(simulacao),
    erroResultadoRemoto
  );

  assert.equal(estado.execucoes, 1);
});

adicionar("Status não utiliza aprovação nem assinatura", async () => {
  const status = await consultarStatusSincronizacao();

  assert.equal(status.sucesso, true);

  const payload = estado.requisicoes[0];

  assert.equal(
    Object.hasOwn(payload, "assinatura"),
    false
  );

  assert.equal(
    Object.hasOwn(payload, "idAprovacao"),
    false
  );
});

adicionar("Falha de auditoria gera alerta", async () => {
  const simulacao = await simularSincronizacao();

  estado.historicoRegistrado = false;

  const resultado = await executarAprovada(simulacao);

  const texto = formatarRelatorioSincronizacao(
    resultado
  );

  assert.equal(resultado.sucesso, true);

  assert.equal(
    resultado.validacaoCliente.requerVerificacaoManual,
    true
  );

  assert.match(
    texto,
    /auditoria não foi confirmad[ao]/i
  );

  assert.match(
    texto,
    /CONFERÊNCIA MANUAL NECESSÁRIA/
  );

  assert.equal(estado.escritaHabilitada, false);
});

// ========================================
// NOVOS TESTES DE SEGURANÇA DO STATUS
// ========================================

adicionar("Versões do cliente e protocolo corretas", async () => {
  assert.equal(CONFIG_SINCRONIZACAO.versao, "1.3.1");
  assert.equal(CONFIG_SINCRONIZACAO.versaoMotor, "1.3");

  assert.equal(
    CONFIG_SINCRONIZACAO.protocolo,
    "ARCO-SYNC-V1.3"
  );
});

const camposStatus = [
  ["versaoProtocolo", "ARCO-SYNC-V1.2"],
  ["hmacConfigurado", false],
  ["aprovacaoObrigatoria", false],
  ["nonceObrigatorio", false],
  ["validadeAprovacaoMs", 60000]
];

for (const [campo, valor] of camposStatus) {
  adicionar(`Status incompatível: ${campo}`, async () => {
    const simulacao = await simularSincronizacao();

    estado.seguranca[campo] = valor;

    await assert.rejects(
      executarAprovada(simulacao),
      erroSeguranca
    );

    assert.equal(estado.execucoes, 0);
  });
}

adicionar("Status com escrita bloqueada é válido", async () => {
  estado.escritaHabilitada = false;

  const status = await consultarStatusSincronizacao();

  assert.equal(status.escritaHabilitada, false);

  assert.equal(
    status.validacaoCliente.classificacao,
    "STATUS_VALIDADO"
  );
});

// ========================================
// NOVOS TESTES DE SIMULAÇÃO
// ========================================

const camposSimulacao = [
  ["autenticada", false],
  ["nonceConsumido", false],
  ["aprovacaoConsumida", true],
  ["idAprovacaoConsumida", crypto.randomUUID()],
  ["codigoErro", "ERRO"],
  ["bloqueioEmergencial", true]
];

for (const [campo, valor] of camposSimulacao) {
  adicionar(`Simulação rejeitada: ${campo}`, async () => {
    estado.modificarSimulacao = relatorio => {
      relatorio[campo] = valor;
    };

    await assert.rejects(
      simularSincronizacao(),
      erroSeguranca
    );

    assert.equal(estado.execucoes, 0);
  });
}

adicionar("Campo de autenticação ausente rejeitado", async () => {
  estado.modificarSimulacao = relatorio => {
    delete relatorio.autenticada;
  };

  await assert.rejects(
    simularSincronizacao(),
    erroSeguranca
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Meta total divergente rejeitada", async () => {
  estado.modificarSimulacao = relatorio => {
    relatorio.metaTotal++;
  };

  await assert.rejects(
    simularSincronizacao(),
    /Relatório incompatível/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Realizado total divergente rejeitado", async () => {
  estado.modificarSimulacao = relatorio => {
    relatorio.realizadoTotal++;
  };

  await assert.rejects(
    simularSincronizacao(),
    /Relatório incompatível/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Diferença de meta incorreta rejeitada", async () => {
  estado.modificarSimulacao = relatorio => {
    relatorio.alteracoes[0].diferencaMeta++;
  };

  await assert.rejects(
    simularSincronizacao(),
    /Alteração inválida/
  );
});

adicionar("Diferença de realizado incorreta rejeitada", async () => {
  estado.modificarSimulacao = relatorio => {
    relatorio.alteracoes[0].diferencaRealizado++;
  };

  await assert.rejects(
    simularSincronizacao(),
    /Alteração inválida/
  );
});

adicionar("Alteração regional duplicada rejeitada", async () => {
  estado.modificarSimulacao = relatorio => {
    relatorio.alteracoes.push(
      copiar(relatorio.alteracoes[0])
    );
  };

  await assert.rejects(
    simularSincronizacao(),
    /Alteração inválida/
  );
});

// ========================================
// SIMULAÇÕES FICTÍCIAS
// ========================================

function simularDadosFicticios() {
  return requisitarSincronizacao("simular", {
    fonte: "Simulacao",
    registros: copiar(registrosOriginais),
    dataExtracao: new Date().toISOString()
  });
}

adicionar("Simulação fictícia sem aprovação válida", async () => {
  const resultado = await simularDadosFicticios();

  assert.equal(resultado.sucesso, true);
  assert.equal(resultado.autenticada, false);
  assert.equal(resultado.nonceConsumido, false);
  assert.equal(resultado.aprovacao, null);

  await assert.rejects(
    executarAprovada(resultado),
    /Simulação aprovada/
  );

  assert.equal(estado.execucoes, 0);
});

adicionar("Aprovação indevida em simulação fictícia", async () => {
  estado.modificarSimulacao = relatorio => {
    relatorio.aprovacao = {
      idAprovacao: crypto.randomUUID(),
      idSincronizacao: relatorio.idSincronizacao,

      expiraEm: new Date(
        Date.now() + 600000
      ).toISOString()
    };
  };

  await assert.rejects(
    simularDadosFicticios(),
    erroSeguranca
  );

  assert.equal(estado.execucoes, 0);
});

// ========================================
// NOVOS TESTES DE EXECUÇÃO
// ========================================

const camposExecucao = [
  ["autenticada", false],
  ["nonceConsumido", false],
  ["aprovacaoConsumida", false],
  ["idAprovacaoConsumida", crypto.randomUUID()],
  ["aprovacao", {}],
  ["codigoErro", "ERRO"],
  ["bloqueioEmergencial", true]
];

for (const [campo, valor] of camposExecucao) {
  adicionar(`Execução inconsistente: ${campo}`, async () => {
    const simulacao = await simularSincronizacao();

    estado.modificarExecucao = relatorio => {
      relatorio[campo] = valor;
    };

    await assert.rejects(
      executarAprovada(simulacao),
      erroResultadoRemoto
    );

    assert.equal(estado.execucoes, 1);

    await assert.rejects(
      executarAprovada(simulacao),
      /Simulação aprovada/
    );

    assert.equal(estado.execucoes, 1);
  });
}

adicionar("Execução sem alterações validada", async () => {
  estado.semAlteracoes = true;

  const simulacao = await simularSincronizacao();

  const resultado = await executarAprovada(simulacao);

  assert.equal(resultado.sucesso, true);
  assert.equal(resultado.status, "SEM_ALTERACOES");
  assert.equal(resultado.registrosAtualizados, 0);
  assert.equal(resultado.aprovacaoConsumida, true);

  assert.equal(
    resultado.validacaoCliente.classificacao,
    "EXECUCAO_VALIDADA"
  );
});

adicionar("Contagem de atualizações divergente", async () => {
  const simulacao = await simularSincronizacao();

  estado.modificarExecucao = relatorio => {
    relatorio.registrosAtualizados = 3;
  };

  await assert.rejects(
    executarAprovada(simulacao),
    erroResultadoRemoto
  );

  assert.equal(estado.execucoes, 1);
});

// ========================================
// FALHAS DE AUDITORIA E ROLLBACK
// ========================================

adicionar("Falha de auditoria sem bloqueio confirmado", async () => {
  const simulacao = await simularSincronizacao();

  estado.historicoRegistrado = false;
  estado.bloqueioEmergencial = false;

  const resultado = await executarAprovada(simulacao);

  assert.equal(resultado.sucesso, true);

  assert.equal(
    resultado.validacaoCliente.classificacao,
    "EXECUCAO_COM_FALHA_AUDITORIA"
  );

  assert.equal(
    resultado.validacaoCliente.requerVerificacaoManual,
    true
  );

  assert.match(
    formatarRelatorioSincronizacao(resultado),
    /BLOQUEIO EMERGENCIAL NÃO CONFIRMADO/
  );

  assert.equal(estado.execucoes, 1);
});

adicionar("Falha de auditoria sem código rejeitada", async () => {
  const simulacao = await simularSincronizacao();

  estado.historicoRegistrado = false;

  estado.modificarExecucao = relatorio => {
    relatorio.codigoErro = null;
  };

  await assert.rejects(
    executarAprovada(simulacao),
    erroResultadoRemoto
  );

  assert.equal(estado.execucoes, 1);
});

adicionar("Rollback não confirmado exige conferência", async () => {
  const simulacao = await simularSincronizacao();

  estado.falhaRollback = true;

  const resultado = await executarAprovada(simulacao);

  assert.equal(resultado.sucesso, false);

  assert.equal(
    resultado.codigoErro,
    "ROLLBACK_NAO_CONFIRMADO"
  );

  assert.equal(
    resultado.validacaoCliente.requerVerificacaoManual,
    true
  );

  const texto = formatarRelatorioSincronizacao(
    resultado
  );

  assert.match(
    texto,
    /CONFERÊNCIA MANUAL NECESSÁRIA/
  );

  assert.match(
    texto,
    /restauração da base não foi confirmada/
  );

  assert.equal(estado.escritaHabilitada, false);

  await assert.rejects(
    executarAprovada(simulacao),
    /Simulação aprovada/
  );

  assert.equal(estado.execucoes, 1);
});

// ========================================
// HISTÓRICO E FORMATAÇÃO
// ========================================

adicionar("Histórico validado pelo cliente", async () => {
  const resultado = await requisitarSincronizacao(
    "historico",
    { limite: 5 }
  );

  assert.equal(resultado.sucesso, true);
  assert.ok(Array.isArray(resultado.historico));

  assert.equal(
    resultado.validacaoCliente.classificacao,
    "HISTORICO_VALIDADO"
  );
});

adicionar("Relatório não exibe token de aprovação", async () => {
  const simulacao = await simularSincronizacao();

  const texto = formatarRelatorioSincronizacao(
    simulacao
  );

  assert.ok(
    !texto.includes(simulacao.aprovacao.idAprovacao)
  );

  assert.ok(!texto.includes(segredoFicticio));

  assert.ok(
    !texto.includes(variaveis.APPS_SCRIPT_API_KEY)
  );

  assert.ok(
    !texto.includes(variaveis.SINCRONIZACAO_API_KEY)
  );

  assert.match(
    texto,
    /Aprovação do servidor: EMITIDA/
  );
});

// ========================================
// EXECUTAR BATERIA
// ========================================

async function executarTestes() {
  console.log(
    "\n===== FLUXO INTEGRADO SIMULADO V1.3.1 =====\n"
  );

  const inicio = Date.now();

  let aprovados = 0;
  let reprovados = 0;
  let totalRequisicoesMock = 0;

  for (const teste of testes) {
    reiniciarEstado();

    try {
      await teste.funcao();

      aprovados++;

      console.log("APROVADO: " + teste.nome);

    } catch (erro) {
      reprovados++;

      console.error("REPROVADO: " + teste.nome);
      console.error(erro.message);

    } finally {
      totalRequisicoesMock +=
        estado.requisicoes.length;
    }
  }

  console.log("\n==============================");

  console.log(
    `RESULTADO: ${aprovados}/${testes.length}`
  );

  console.log(`REPROVADOS: ${reprovados}`);

  console.log(
    `REQUISIÇÕES SIMULADAS: ${totalRequisicoesMock}`
  );

  console.log(
    `DURAÇÃO: ${Date.now() - inicio} ms`
  );

  if (
    reprovados === 0 &&
    aprovados === testes.length
  ) {
    console.log("FLUXO INTEGRADO V1.3.1 VALIDADO!");
    console.log("METABASE E APPS SCRIPT SIMULADOS!");
    console.log("NENHUMA SINCRONIZAÇÃO REAL EXECUTADA!");
    console.log("NENHUMA PLANILHA REAL ALTERADA!");
    console.log("NENHUMA CREDENCIAL REAL EXIBIDA!");

  } else {
    console.error("BATERIA NÃO APROVADA!");

    process.exitCode = 1;
  }
}

// ========================================
// RESTAURAR AMBIENTE
// ========================================

function restaurarAmbiente() {
  global.fetch = fetchOriginal;

  if (cacheMetabaseOriginal) {
    require.cache[caminhoMetabase] =
      cacheMetabaseOriginal;
  } else {
    delete require.cache[caminhoMetabase];
  }

  if (cacheSincronizacaoOriginal) {
    require.cache[caminhoSincronizacao] =
      cacheSincronizacaoOriginal;
  } else {
    delete require.cache[caminhoSincronizacao];
  }

  for (const nome of Object.keys(process.env)) {
    if (!Object.hasOwn(ambienteOriginal, nome)) {
      delete process.env[nome];
    }
  }

  for (
    const [nome, valor]
    of Object.entries(ambienteOriginal)
  ) {
    process.env[nome] = valor;
  }
}

// ========================================
// INICIAR TESTES
// ========================================

executarTestes()
  .catch(erro => {
    console.error(
      "FALHA NA BATERIA DE TESTES:",
      erro.message
    );

    process.exitCode = 1;
  })
  .finally(restaurarAmbiente);

const assert = require("node:assert/strict");
const crypto = require("node:crypto");

// ========================================
// DADOS E CONFIGURAÇÕES FICTÍCIAS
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

const ambienteOriginal = {};

for (const [nome, valor] of Object.entries(variaveis)) {
  ambienteOriginal[nome] = process.env[nome];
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
    relatorioDivergente: false
  };
}

reiniciarEstado();

// ========================================
// SUBSTITUIR METABASE POR MOCK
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
// CARREGAR CLIENTE REAL
// ========================================

const caminhoSincronizacao =
  require.resolve("./sincronizacao");

const cacheSincronizacaoOriginal =
  require.cache[caminhoSincronizacao];

delete require.cache[caminhoSincronizacao];

const {
  simularSincronizacao,
  executarSincronizacao,
  requisitarSincronizacao,
  consultarStatusSincronizacao,
  formatarRelatorioSincronizacao
} = require("./sincronizacao");

// ========================================
// VALIDAR ASSINATURA NO SERVIDOR SIMULADO
// ========================================

function validarAssinaturaMock(payload) {
  const mensagem = JSON.stringify({
    protocolo: "ARCO-SYNC-V1.3",
    modo: payload.acao,
    fonte: payload.fonte,

    registros: [...payload.registros].sort(
      (a, b) =>
        a.regiao < b.regiao
          ? -1
          : a.regiao > b.regiao
            ? 1
            : 0
    ),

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

  assert.equal(
    Object.hasOwn(payload, "segredoHmac"),
    false
  );

  assert.equal(
    Object.hasOwn(
      payload,
      "SINCRONIZACAO_HMAC_SECRET"
    ),
    false
  );

  assert.ok(
    Number.isSafeInteger(payload.timestamp)
  );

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
// GERAR RESPOSTA HTTP SIMULADA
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
// INTERCEPTAR TODAS AS REQUISIÇÕES FETCH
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

  // STATUS

  if (payload.acao === "status") {
    return responder({
      sucesso: true,
      versao: estado.versao,

      escritaHabilitada:
        estado.escritaHabilitada
    });
  }

  // HISTÓRICO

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

  assert.equal(payload.fonte, "Metabase");

  validarAssinaturaMock(payload);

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

    alteracoes: gerarAlteracoes(
      payload.registros
    ),

    historicoRegistrado:
      estado.historicoRegistrado,

    duracaoMs: 10,

    autenticada: true,
    nonceConsumido: true,

    aprovacao: null,
    aprovacaoConsumida: false,

    mensagem: "Resposta simulada."
  };

  // SIMULAÇÃO

  if (payload.acao === "simular") {
    estado.simulacoes++;

    assert.equal(payload.idAprovacao, "");

    relatorio.status = "SIMULADO";

    if (
      estado.historicoRegistrado &&
      !estado.omitirAprovacao
    ) {
      const idAprovacao = crypto.randomUUID();

      const expiraEm = Date.now() + (
        estado.aprovacaoExpirada
          ? -1000
          : 10 * 60 * 1000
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

    return responder(relatorio);
  }

  // EXECUÇÃO

  estado.execucoes++;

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

  relatorio.status = "SUCESSO";

  relatorio.registrosAtualizados =
    relatorio.alteracoes.length;

  // Simular falha após consumo da aprovação.

  if (estado.falhaComunicacao) {
    throw new Error(
      "Timeout simulado após processamento."
    );
  }

  if (estado.relatorioDivergente) {
    relatorio.alteracoes[0].realizadoAnterior++;
  }

  return responder(relatorio);
};

// ========================================
// FUNÇÃO AUXILIAR DE EXECUÇÃO
// ========================================

function executarAprovada(simulacao) {
  return executarSincronizacao({
    confirmar: true,
    simulacaoAprovada: simulacao
  });
}

// ========================================
// BATERIA DE TESTES
// ========================================

async function executarTestes() {
  console.log(
    "\n===== FLUXO INTEGRADO SIMULADO V1.3 =====\n"
  );

  let aprovados = 0;
  let reprovados = 0;
  let totalRequisicoesMock = 0;

  const inicio = Date.now();

  async function testar(nome, funcao) {
    reiniciarEstado();

    try {
      await funcao();

      aprovados++;

      console.log("APROVADO: " + nome);

    } catch (erro) {
      reprovados++;

      console.error("REPROVADO: " + nome);
      console.error(erro.message);

    } finally {
      totalRequisicoesMock +=
        estado.requisicoes.length;
    }
  }

  // 1. Fluxo completo.

  await testar(
    "Fluxo completo de simulação e execução.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      assert.equal(simulacao.status, "SIMULADO");
      assert.ok(simulacao.aprovacao);

      const resultado =
        await executarAprovada(simulacao);

      assert.equal(resultado.sucesso, true);
      assert.equal(resultado.status, "SUCESSO");
      assert.equal(resultado.registrosAtualizados, 5);
      assert.equal(estado.execucoes, 1);
    }
  );

  // 2. Aprovação original.

  await testar(
    "Aprovação original encaminhada ao servidor.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await executarAprovada(simulacao);

      const requisicao =
        estado.requisicoes.find(
          r => r.acao === "executar"
        );

      assert.equal(
        requisicao.idAprovacao,
        simulacao.aprovacao.idAprovacao
      );
    }
  );

  // 3. Nova extração.

  await testar(
    "Nova extração realizada antes da execução.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await executarAprovada(simulacao);

      assert.equal(estado.extracoes, 2);
      assert.equal(estado.simulacoes, 1);
    }
  );

  // 4. Nonces distintos.

  await testar(
    "Simulação e execução utilizam nonces distintos.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await executarAprovada(simulacao);

      assert.equal(estado.nonces.size, 2);
    }
  );

  // 5. Consumo da aprovação.

  await testar(
    "Aprovação consumida pelo servidor simulado.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await executarAprovada(simulacao);

      const aprovacao = estado.aprovacoes.get(
        simulacao.aprovacao.idAprovacao
      );

      assert.equal(aprovacao.consumida, true);
    }
  );

  // 6. Reutilização.

  await testar(
    "Reutilização da aprovação local bloqueada.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await executarAprovada(simulacao);

      await assert.rejects(
        executarAprovada(simulacao),
        /Simulação aprovada/
      );

      assert.equal(estado.execucoes, 1);
    }
  );

  // 7. Confirmação explícita.

  await testar(
    "Execução sem confirmação rejeitada.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await assert.rejects(
        executarSincronizacao({
          confirmar: false,
          simulacaoAprovada: simulacao
        }),
        /Confirmação/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 8. Aprovação copiada.

  await testar(
    "Cópia da simulação não autoriza execução.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      await assert.rejects(
        executarAprovada({ ...simulacao }),
        /Simulação aprovada/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 9. Escrita bloqueada.

  await testar(
    "Escrita desabilitada impede execução.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.escritaHabilitada = false;

      await assert.rejects(
        executarAprovada(simulacao),
        /Escrita desabilitada/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 10. Dados modificados.

  await testar(
    "Alteração dos dados do Metabase detectada.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.registros[0].realizado++;

      await assert.rejects(
        executarAprovada(simulacao),
        /Dados do Metabase mudaram/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 11. Base modificada.

  await testar(
    "Rejeição remota por alteração da base.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.alterarBase = true;

      const resultado =
        await executarAprovada(simulacao);

      assert.equal(resultado.sucesso, false);

      assert.equal(
        resultado.codigoErro,
        "BASE_ALTERADA"
      );
    }
  );

  // 12. Aprovação ausente.

  await testar(
    "Resposta sem aprovação rejeitada.",
    async () => {
      estado.omitirAprovacao = true;

      await assert.rejects(
        simularSincronizacao(),
        /Aprovação do servidor ausente/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 13. Aprovação expirada.

  await testar(
    "Aprovação remota expirada rejeitada.",
    async () => {
      estado.aprovacaoExpirada = true;

      await assert.rejects(
        simularSincronizacao(),
        /expirada/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 14. Aprovação vinculada incorretamente.

  await testar(
    "Aprovação de outra sincronização rejeitada.",
    async () => {
      estado.aprovacaoInvalida = true;

      await assert.rejects(
        simularSincronizacao(),
        /outra sincronização/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 15. Auditoria ausente.

  await testar(
    "Simulação sem histórico não autoriza execução.",
    async () => {
      estado.historicoRegistrado = false;

      const simulacao =
        await simularSincronizacao();

      await assert.rejects(
        executarAprovada(simulacao),
        /Simulação aprovada/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 16. Motor incompatível.

  await testar(
    "Motor remoto incompatível bloqueia execução.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.versao = "1.2";

      await assert.rejects(
        executarAprovada(simulacao),
        /Versão remota incompatível/
      );

      assert.equal(estado.execucoes, 0);
    }
  );

  // 17. Execução direta.

  await testar(
    "Execução direta continua proibida.",
    async () => {
      await assert.rejects(
        requisitarSincronizacao("executar"),
        /Execução direta proibida/
      );

      assert.equal(estado.requisicoes.length, 0);
    }
  );

  // 18. Concorrência local.

  await testar(
    "Duas execuções concorrentes não reutilizam aprovação.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      const resultados =
        await Promise.allSettled([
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
    }
  );

  // 19. Falha de comunicação.

  await testar(
    "Timeout não provoca repetição automática.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.falhaComunicacao = true;

      await assert.rejects(
        executarAprovada(simulacao),
        erro =>
          erro.codigoErro ===
          "RESULTADO_REMOTO_NAO_CONFIRMADO"
      );

      assert.equal(estado.execucoes, 1);

      await assert.rejects(
        executarAprovada(simulacao),
        /Simulação aprovada/
      );

      assert.equal(estado.execucoes, 1);
    }
  );

  // 20. Relatório divergente.

  await testar(
    "Relatório final divergente detectado.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.relatorioDivergente = true;

      await assert.rejects(
        executarAprovada(simulacao),
        erro =>
          erro.codigoErro ===
          "RESULTADO_REMOTO_NAO_CONFIRMADO"
      );

      assert.equal(estado.execucoes, 1);
    }
  );

  // 21. Consulta de status.

  await testar(
    "Consulta de status não utiliza aprovação.",
    async () => {
      const status =
        await consultarStatusSincronizacao();

      assert.equal(status.sucesso, true);

      const payload =
        estado.requisicoes[0];

      assert.equal(
        Object.hasOwn(payload, "assinatura"),
        false
      );

      assert.equal(
        Object.hasOwn(payload, "idAprovacao"),
        false
      );
    }
  );

  // 22. Falha de auditoria após execução.

  await testar(
    "Falha de auditoria gera alerta no relatório.",
    async () => {
      const simulacao =
        await simularSincronizacao();

      estado.historicoRegistrado = false;

      const resultado =
        await executarAprovada(simulacao);

      const texto =
        formatarRelatorioSincronizacao(
          resultado
        );

      assert.equal(resultado.sucesso, true);

      assert.match(
        texto,
        /auditoria não confirmada/
      );
    }
  );

  // ======================================
  // RESULTADO FINAL
  // ======================================

  console.log(
    "\n=============================="
  );

  console.log(
    "RESULTADO: " +
    aprovados + "/" +
    (aprovados + reprovados)
  );

  console.log(
    "REPROVADOS: " + reprovados
  );

  console.log(
    "REQUISIÇÕES SIMULADAS: " +
    totalRequisicoesMock
  );

  console.log(
    "DURAÇÃO: " +
    (Date.now() - inicio) + " ms"
  );

  if (reprovados === 0 && aprovados === 22) {
    console.log(
      "FLUXO INTEGRADO V1.3 VALIDADO!"
    );

    console.log(
      "METABASE E APPS SCRIPT SIMULADOS!"
    );

    console.log(
      "NENHUMA SINCRONIZAÇÃO REAL EXECUTADA!"
    );

    console.log(
      "NENHUMA PLANILHA REAL ALTERADA!"
    );

    console.log(
      "NENHUMA CREDENCIAL REAL EXIBIDA!"
    );

  } else {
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

  for (
    const [nome, valor]
    of Object.entries(ambienteOriginal)
  ) {
    if (valor === undefined) {
      delete process.env[nome];

    } else {
      process.env[nome] = valor;
    }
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
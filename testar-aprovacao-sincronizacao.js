const assert = require("node:assert/strict");

// ========================================
// TESTES ISOLADOS DE APROVAÇÃO
// SINCRONIZAÇÃO V1.2
// ========================================

// Preservar funções originais.

const fetchOriginal = global.fetch;

const dateNowOriginal = Date.now;

// ========================================
// CONFIGURAÇÃO FICTÍCIA
// ========================================

const ambienteOriginal = {};

const ambienteTeste = {

  APPS_SCRIPT_URL:
    "https://script.google.com/macros/s/teste/exec",

  APPS_SCRIPT_API_KEY:
    "chave-ficticia-local",

  SINCRONIZACAO_API_KEY:
    "sincronizacao-ficticia-local"
};

for (
  const [chave, valor]
  of Object.entries(ambienteTeste)
) {

  ambienteOriginal[chave] =
    process.env[chave];

  process.env[chave] = valor;
}

// ========================================
// DADOS DE REFERÊNCIA
// ========================================

const REGISTROS = [

  {
    regiao: "Centro-Oeste",
    meta: 132,
    realizado: 10
  },

  {
    regiao: "Nordeste",
    meta: 138,
    realizado: 6
  },

  {
    regiao: "Norte",
    meta: 118,
    realizado: 7
  },

  {
    regiao: "Sudeste",
    meta: 110,
    realizado: 8
  },

  {
    regiao: "Sul",
    meta: 106,
    realizado: 9
  }
];

// ========================================
// ESTADO DO AMBIENTE SIMULADO
// ========================================

let estado;

let aprovados = 0;

let reprovados = 0;

function reiniciarEstado() {

  estado = {

    versao: "1.2",

    escritaHabilitada: true,

    historicoRegistrado: true,

    rejeitarSimulacao: false,

    alterarDados: false,

    alterarComparacao: false,

    falharExecucao: false,

    consultasMetabase: 0,

    consultasStatus: 0,

    simulacoes: 0,

    execucoes: 0,

    chamadas: []
  };

  Date.now = dateNowOriginal;
}

// ========================================
// MOCK DO METABASE
// ========================================

const caminhoMetabase =
  require.resolve("./metabase");

const cacheMetabaseOriginal =
  require.cache[caminhoMetabase];

require.cache[caminhoMetabase] = {

  id: caminhoMetabase,

  filename: caminhoMetabase,

  loaded: true,

  exports: {

    async executarConsultaCatalogo(chave) {

      assert.equal(
        chave,
        "renovacoes_regiao"
      );

      estado.consultasMetabase++;

      const registros = REGISTROS.map(
        r => ({ ...r })
      );

      if (estado.alterarDados) {

        registros[0].realizado++;
      }

      return {

        sucesso: true,

        perguntaId: 40,

        tempoExecucaoMs: 10,

        colunas: [

          {
            nome: "regiao",
            exibicao: "Regiao"
          },

          {
            nome: "sum",
            exibicao: "Soma de Meta"
          },

          {
            nome: "sum_2",
            exibicao: "Soma de Realizado"
          }
        ],

        registros: registros.map(r => ({

          regiao: r.regiao,

          sum: r.meta,

          sum_2: r.realizado
        }))
      };
    }
  }
};

// ========================================
// GERAR RESPOSTA HTTP FICTÍCIA
// ========================================

function respostaJSON(dados) {

  return {

    ok: true,

    status: 200,

    async text() {

      return JSON.stringify(dados);
    },

    async json() {

      return dados;
    }
  };
}

// ========================================
// GERAR RELATÓRIO SIMULADO
// ========================================

function gerarRelatorio(payload) {

  const executar =
    payload.acao === "executar";

  const alteracoes = payload.registros.map(
    r => ({

      regiao: r.regiao,

      metaAnterior: r.meta,

      metaNova: r.meta,

      realizadoAnterior: r.realizado,

      realizadoNovo: r.realizado,

      diferencaMeta: 0,

      diferencaRealizado: 0,

      percentualAlterado: true,

      alterado: true
    })
  );

  if (estado.alterarComparacao) {

    alteracoes[0].realizadoAnterior =
      alteracoes[0].realizadoNovo - 1;

    alteracoes[0].diferencaRealizado = 1;
  }

  return {

    sucesso: true,

    versao: estado.versao,

    idSincronizacao:
      "mock-" + estado.chamadas.length,

    modo: payload.acao,

    fonte: payload.fonte,

    status:
      executar ? "SUCESSO" : "SIMULADO",

    registrosExtraidos:
      payload.registros.length,

    registrosAtualizados:
      executar ? alteracoes.length : 0,

    metaTotal: payload.registros.reduce(
      (total, r) => total + r.meta,
      0
    ),

    realizadoTotal: payload.registros.reduce(
      (total, r) => total + r.realizado,
      0
    ),

    historicoRegistrado:
      estado.historicoRegistrado,

    duracaoMs: 10,

    alteracoes,

    mensagem:
      "Resposta fictícia de teste."
  };
}

// ========================================
// MOCK DO GOOGLE APPS SCRIPT
// ========================================

global.fetch = async function (
  url,
  opcoes
) {

  // Impedir qualquer destino real.

  assert.equal(
    url,
    ambienteTeste.APPS_SCRIPT_URL
  );

  assert.equal(
    opcoes.method,
    "POST"
  );

  const payload =
    JSON.parse(opcoes.body);

  assert.equal(
    payload.apiKey,
    ambienteTeste.APPS_SCRIPT_API_KEY
  );

  assert.equal(
    payload.sincronizacaoApiKey,
    ambienteTeste.SINCRONIZACAO_API_KEY
  );

  estado.chamadas.push(
    payload.acao
  );

  switch (payload.acao) {

    case "status":

      estado.consultasStatus++;

      return respostaJSON({

        sucesso: true,

        versao: estado.versao,

        escritaHabilitada:
          estado.escritaHabilitada
      });

    case "historico":

      return respostaJSON({

        sucesso: true,

        versao: estado.versao,

        historico: []
      });

    case "simular":

      estado.simulacoes++;

      if (estado.rejeitarSimulacao) {

        return respostaJSON({

          sucesso: false,

          erro:
            "Simulação rejeitada no mock."
        });
      }

      return respostaJSON(
        gerarRelatorio(payload)
      );

    case "executar":

      estado.execucoes++;

      if (!estado.escritaHabilitada) {

        return respostaJSON({

          sucesso: false,

          codigoErro:
            "ESCRITA_NAO_AUTORIZADA",

          erro:
            "Escrita bloqueada."
        });
      }

      if (estado.falharExecucao) {

        throw new Error(
          "Timeout simulado na execução."
        );
      }

      return respostaJSON(
        gerarRelatorio(payload)
      );

    default:

      throw new Error(
        "Ação inesperada no mock."
      );
  }
};

// ========================================
// CARREGAR MÓDULO REAL
// ========================================

const s = require("./sincronizacao");

// ========================================
// EXECUTOR DE TESTES
// ========================================

async function testar(nome, funcao) {

  reiniciarEstado();

  try {

    await funcao();

    aprovados++;

    console.log(
      "APROVADO: " + nome
    );

  } catch (erro) {

    reprovados++;

    console.error(
      "REPROVADO: " + nome
    );

    console.error(
      erro.message
    );
  }
}

// ========================================
// SIMULAÇÃO VÁLIDA
// ========================================

async function obterSimulacao() {

  const simulacao =
    await s.simularSincronizacao();

  assert.equal(
    simulacao.sucesso,
    true
  );

  assert.equal(
    simulacao.status,
    "SIMULADO"
  );

  assert.equal(
    simulacao.historicoRegistrado,
    true
  );

  return simulacao;
}

// ========================================
// EXECUTAR COM APROVAÇÃO
// ========================================

function executarAprovada(simulacao) {

  return s.executarSincronizacao({

    confirmar: true,

    simulacaoAprovada: simulacao
  });
}

// ========================================
// TESTES PRINCIPAIS
// ========================================

async function executarTestes() {

  console.log(
    "===== TESTES AVANÇADOS DE APROVAÇÃO ====="
  );

  console.log(
    "AMBIENTE: MOCK LOCAL"
  );

  console.log(
    "REQUISIÇÕES EXTERNAS: BLOQUEADAS"
  );

  // ======================================
  // 1. APROVAÇÃO VÁLIDA
  // ======================================

  await testar(
    "Aprovação válida permite execução simulada",
    async () => {

      const simulacao =
        await obterSimulacao();

      const resultado =
        await executarAprovada(simulacao);

      assert.equal(
        resultado.sucesso,
        true
      );

      assert.equal(
        resultado.status,
        "SUCESSO"
      );

      assert.equal(
        estado.consultasMetabase,
        2
      );

      assert.equal(
        estado.simulacoes,
        2
      );

      assert.equal(
        estado.execucoes,
        1
      );
    }
  );

  // ======================================
  // 2. APROVAÇÃO EXPIRADA
  // ======================================

  await testar(
    "Aprovação expirada bloqueada",
    async () => {

      const simulacao =
        await obterSimulacao();

      const agora =
        dateNowOriginal();

      Date.now = () =>

        agora +
        s.CONFIG_SINCRONIZACAO
          .validadeAprovacaoMs +
        1000;

      await assert.rejects(

        executarAprovada(simulacao),

        /Aprovação expirada/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 3. REUTILIZAÇÃO
  // ======================================

  await testar(
    "Reutilização de aprovação bloqueada",
    async () => {

      const simulacao =
        await obterSimulacao();

      await executarAprovada(
        simulacao
      );

      await assert.rejects(

        executarAprovada(simulacao),

        /Simulação aprovada/
      );

      assert.equal(
        estado.execucoes,
        1
      );
    }
  );

  // ======================================
  // 4. DADOS ALTERADOS
  // ======================================

  await testar(
    "Alteração dos dados do Metabase bloqueada",
    async () => {

      const simulacao =
        await obterSimulacao();

      estado.alterarDados = true;

      await assert.rejects(

        executarAprovada(simulacao),

        /Dados do Metabase mudaram/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 5. COMPARAÇÃO ALTERADA
  // ======================================

  await testar(
    "Divergência nas alterações bloqueada",
    async () => {

      const simulacao =
        await obterSimulacao();

      estado.alterarComparacao = true;

      await assert.rejects(

        executarAprovada(simulacao),

        /Alterações divergentes/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 6. ESCRITA BLOQUEADA
  // ======================================

  await testar(
    "Escrita desabilitada impede execução",
    async () => {

      const simulacao =
        await obterSimulacao();

      estado.escritaHabilitada = false;

      await assert.rejects(

        executarAprovada(simulacao),

        /Escrita desabilitada/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 7. VERSÃO REMOTA INCOMPATÍVEL
  // ======================================

  await testar(
    "Versão remota incompatível bloqueada",
    async () => {

      const simulacao =
        await obterSimulacao();

      estado.versao = "1.1";

      await assert.rejects(

        executarAprovada(simulacao),

        /Versão remota incompatível/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 8. HISTÓRICO NÃO REGISTRADO
  // ======================================

  await testar(
    "Simulação sem histórico não gera aprovação",
    async () => {

      estado.historicoRegistrado = false;

      const simulacao =
        await s.simularSincronizacao();

      assert.equal(
        simulacao.sucesso,
        true
      );

      await assert.rejects(

        executarAprovada(simulacao),

        /Simulação aprovada/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 9. SIMULAÇÃO REJEITADA
  // ======================================

  await testar(
    "Simulação rejeitada não gera aprovação",
    async () => {

      estado.rejeitarSimulacao = true;

      const simulacao =
        await s.simularSincronizacao();

      assert.equal(
        simulacao.sucesso,
        false
      );

      await assert.rejects(

        executarAprovada(simulacao),

        /Simulação aprovada/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 10. APROVAÇÃO COPIADA
  // ======================================

  await testar(
    "Cópia de aprovação não autoriza execução",
    async () => {

      const simulacao =
        await obterSimulacao();

      const copia = {
        ...simulacao
      };

      await assert.rejects(

        executarAprovada(copia),

        /Simulação aprovada/
      );

      assert.equal(
        estado.execucoes,
        0
      );
    }
  );

  // ======================================
  // 11. EXECUÇÕES SIMULTÂNEAS
  // ======================================

  await testar(
    "Aprovação permite apenas uma execução simultânea",
    async () => {

      const simulacao =
        await obterSimulacao();

      const resultados =
        await Promise.allSettled([

          executarAprovada(simulacao),

          executarAprovada(simulacao)
        ]);

      const concluidas =
        resultados.filter(
          r => r.status === "fulfilled"
        );

      const rejeitadas =
        resultados.filter(
          r => r.status === "rejected"
        );

      assert.equal(
        concluidas.length,
        1
      );

      assert.equal(
        concluidas[0].value.sucesso,
        true
      );

      assert.equal(
        rejeitadas.length,
        1
      );

      assert.match(
        rejeitadas[0].reason.message,
        /Simulação aprovada/
      );

      assert.equal(
        estado.execucoes,
        1
      );
    }
  );

  // ======================================
  // 12. TIMEOUT NA EXECUÇÃO
  // ======================================

  await testar(
    "Timeout não provoca execução automática adicional",
    async () => {

      const simulacao =
        await obterSimulacao();

      estado.falharExecucao = true;

      await assert.rejects(

        executarAprovada(simulacao),

        /Timeout simulado/
      );

      assert.equal(
        estado.execucoes,
        1
      );

      await assert.rejects(

        executarAprovada(simulacao),

        /Simulação aprovada/
      );

      assert.equal(
        estado.execucoes,
        1
      );
    }
  );

  // ======================================
  // RESULTADO FINAL
  // ======================================

  console.log(
    "\n===== RESULTADO FINAL ====="
  );

  console.log(
    "APROVADOS: " + aprovados
  );

  console.log(
    "REPROVADOS: " + reprovados
  );

  console.log(
    `RESULTADO: ${aprovados}/12`
  );

  if (reprovados === 0) {

    console.log(
      "SEGURANÇA DA APROVAÇÃO VALIDADA!"
    );

    console.log(
      "NENHUMA REQUISIÇÃO EXTERNA REALIZADA!"
    );

    console.log(
      "AMBIENTE DE PRODUÇÃO PRESERVADO!"
    );

  } else {

    console.error(
      "EXISTEM PENDÊNCIAS DE SEGURANÇA."
    );

    process.exitCode = 1;
  }
}

// ========================================
// RESTAURAR AMBIENTE ORIGINAL
// ========================================

function restaurarAmbiente() {

  global.fetch = fetchOriginal;

  Date.now = dateNowOriginal;

  if (cacheMetabaseOriginal) {

    require.cache[caminhoMetabase] =
      cacheMetabaseOriginal;

  } else {

    delete require.cache[caminhoMetabase];
  }

  delete require.cache[
    require.resolve("./sincronizacao")
  ];

  for (
    const [chave, valor]
    of Object.entries(ambienteOriginal)
  ) {

    if (valor === undefined) {

      delete process.env[chave];

    } else {

      process.env[chave] = valor;
    }
  }
}

// ========================================
// INICIAR TESTES
// ========================================

executarTestes()

  .catch(erro => {

    console.error(
      "ERRO INESPERADO:",
      erro.message
    );

    process.exitCode = 1;
  })

  .finally(() => {

    restaurarAmbiente();
  });
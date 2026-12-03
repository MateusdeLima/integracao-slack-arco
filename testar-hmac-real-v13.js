
require("dotenv").config();

const assert = require("node:assert/strict");

const {
  CONFIG_SINCRONIZACAO,
  validarConfiguracao,
  consultarStatusSincronizacao,
  consultarHistoricoSincronizacao,
  simularSincronizacao,
  formatarRelatorioSincronizacao
} = require("./sincronizacao");

// ========================================
// CONFIGURAÇÃO
// ========================================

const CONFIG_TESTES = Object.freeze({
  totalTestes: 25,
  versaoCliente: "1.3.1",
  versaoMotor: "1.3",
  protocolo: "ARCO-SYNC-V1.3",
  metaEsperada: 604,
  realizadoEsperado: 40,
  atingimentoEsperado: 6.62,
  gapEsperado: 564,
  regioesEsperadas: 5,
  alteracoesEsperadas: 5,
  validadeAprovacaoMs: 15 * 60 * 1000,
  toleranciaMs: 30 * 1000,
  timeoutMs: 60000
});

let aprovados = 0;
let reprovados = 0;

const inicio = Date.now();

// ========================================
// EXECUTAR VERIFICAÇÃO
// ========================================

async function testar(nome, funcao) {
  try {
    await funcao();

    aprovados++;

    console.log("APROVADO: " + nome);

  } catch {
    reprovados++;

    console.log("REPROVADO: " + nome);
  }
}

// ========================================
// INTERROMPER POR SEGURANÇA
// ========================================

function exigirEtapaAprovada() {
  if (reprovados > 0) {
    throw new Error(
      "Etapa anterior não aprovada."
    );
  }
}

// ========================================
// CONSULTAR PERFORMANCE
// ========================================

async function consultarResumo() {
  const resposta = await fetch(
    process.env.APPS_SCRIPT_URL,
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        apiKey: process.env.APPS_SCRIPT_API_KEY,
        comando: "/performance",
        consulta: "resumo"
      }),

      redirect: "follow",

      signal: AbortSignal.timeout(
        CONFIG_TESTES.timeoutMs
      )
    }
  );

  assert.equal(resposta.status, 200);

  const dados = await resposta.json();

  assert.equal(dados.sucesso, true);
  assert.ok(dados.dados);

  return dados.dados;
}

// ========================================
// VALIDAR UUID
// ========================================

function uuidValido(valor) {
  return (
    typeof valor === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
      .test(valor)
  );
}

// ========================================
// PROTEGER CREDENCIAIS
// ========================================

function semCredenciais(valor) {
  const texto =
    typeof valor === "string"
      ? valor
      : JSON.stringify(valor);

  const credenciais = [
    process.env.APPS_SCRIPT_API_KEY,
    process.env.SINCRONIZACAO_API_KEY,
    process.env.SINCRONIZACAO_HMAC_SECRET
  ];

  return credenciais.every(
    segredo =>
      typeof segredo === "string" &&
      segredo.length > 0 &&
      !texto.includes(segredo)
  );
}

// ========================================
// EXECUTAR BATERIA
// ========================================

async function executarTestes() {
  console.log(
    "\n===== AUTENTICAÇÃO HMAC REAL V1.3 =====\n"
  );

  let statusAntes;
  let resumoAntes;
  let resumoDepois;
  let historicoAntes;
  let historicoDepois;
  let statusDepois;
  let simulacao;
  let relatorio;

  // ======================================
  // 1 A 6 — PRÉ-CONDIÇÕES
  // ======================================

  await testar(
    "Configuração local válida",
    () => {
      assert.equal(
        validarConfiguracao(),
        true
      );
    }
  );

  await testar(
    "Versões e protocolo locais compatíveis",
    () => {
      assert.equal(
        CONFIG_SINCRONIZACAO.versao,
        CONFIG_TESTES.versaoCliente
      );

      assert.equal(
        CONFIG_SINCRONIZACAO.versaoMotor,
        CONFIG_TESTES.versaoMotor
      );

      assert.equal(
        CONFIG_SINCRONIZACAO.protocolo,
        CONFIG_TESTES.protocolo
      );
    }
  );

  exigirEtapaAprovada();

  await testar(
    "Servidor remoto compatível",
    async () => {
      statusAntes =
        await consultarStatusSincronizacao();

      assert.equal(statusAntes.sucesso, true);

      assert.equal(
        statusAntes.validacaoCliente.classificacao,
        "STATUS_VALIDADO"
      );
    }
  );

  await testar(
    "Escrita bloqueada antes da simulação",
    () => {
      assert.equal(
        statusAntes.escritaHabilitada,
        false
      );
    }
  );

  await testar(
    "Indicadores iniciais confirmados",
    async () => {
      resumoAntes = await consultarResumo();

      assert.equal(
        resumoAntes.metaTotal,
        CONFIG_TESTES.metaEsperada
      );

      assert.equal(
        resumoAntes.realizadoTotal,
        CONFIG_TESTES.realizadoEsperado
      );

      assert.equal(
        resumoAntes.atingimento,
        CONFIG_TESTES.atingimentoEsperado
      );

      assert.equal(
        resumoAntes.gap,
        CONFIG_TESTES.gapEsperado
      );

      assert.equal(
        resumoAntes.totalRegioes,
        CONFIG_TESTES.regioesEsperadas
      );
    }
  );

  await testar(
    "Histórico inicial consultado",
    async () => {
      historicoAntes =
        await consultarHistoricoSincronizacao(10);

      assert.equal(
        historicoAntes.sucesso,
        true
      );

      assert.ok(
        Array.isArray(historicoAntes.historico)
      );
    }
  );

  exigirEtapaAprovada();

  // ======================================
  // 7 A 12 — SIMULAÇÃO AUTENTICADA
  // ======================================

  await testar(
    "Simulação real aceita pelo servidor",
    async () => {
      simulacao =
        await simularSincronizacao();

      assert.equal(simulacao.sucesso, true);
      assert.equal(simulacao.status, "SIMULADO");
      assert.equal(simulacao.modo, "simular");
    }
  );

  await testar(
    "Fonte autorizada Metabase ID 40",
    () => {
      assert.equal(
        simulacao.fonte,
        "Metabase"
      );

      assert.equal(
        simulacao.perguntaId,
        40
      );
    }
  );

  await testar(
    "Autenticação HMAC real confirmada",
    () => {
      assert.equal(
        simulacao.autenticada,
        true
      );
    }
  );

  await testar(
    "Nonce consumido pelo servidor",
    () => {
      assert.equal(
        simulacao.nonceConsumido,
        true
      );
    }
  );

  await testar(
    "Simulação validada pelo cliente",
    () => {
      assert.equal(
        simulacao.validacaoCliente.valida,
        true
      );

      assert.equal(
        simulacao.validacaoCliente.classificacao,
        "SIMULACAO_VALIDADA"
      );

      assert.equal(
        simulacao.validacaoCliente
          .requerVerificacaoManual,
        false
      );
    }
  );

  await testar(
    "Histórico da simulação confirmado",
    () => {
      assert.equal(
        simulacao.historicoRegistrado,
        true
      );
    }
  );

  // ======================================
  // 13 A 17 — APROVAÇÃO DO SERVIDOR
  // ======================================

  await testar(
    "Aprovação emitida pelo servidor",
    () => {
      assert.ok(simulacao.aprovacao);

      assert.ok(
        uuidValido(
          simulacao.aprovacao.idAprovacao
        )
      );
    }
  );

  await testar(
    "Aprovação vinculada à simulação correta",
    () => {
      assert.ok(
        uuidValido(simulacao.idSincronizacao)
      );

      assert.equal(
        simulacao.aprovacao.idSincronizacao,
        simulacao.idSincronizacao
      );
    }
  );

  await testar(
    "Validade da aprovação compatível",
    () => {
      const restante =
        Date.parse(simulacao.aprovacao.expiraEm) -
        Date.now();

      assert.ok(Number.isFinite(restante));
      assert.ok(restante > 0);

      assert.ok(
        restante <=
          CONFIG_TESTES.validadeAprovacaoMs +
          CONFIG_TESTES.toleranciaMs
      );
    }
  );

  await testar(
    "Aprovação permanece não consumida",
    () => {
      assert.equal(
        simulacao.aprovacaoConsumida,
        false
      );

      assert.equal(
        simulacao.idAprovacaoConsumida,
        null
      );
    }
  );

  await testar(
    "Nenhum erro ou bloqueio emergencial",
    () => {
      assert.equal(
        simulacao.codigoErro,
        null
      );

      assert.equal(
        simulacao.bloqueioEmergencial,
        null
      );
    }
  );

  // ======================================
  // 18 A 21 — INTEGRIDADE DOS DADOS
  // ======================================

  await testar(
    "Cinco registros extraídos",
    () => {
      assert.equal(
        simulacao.registrosExtraidos,
        CONFIG_TESTES.regioesEsperadas
      );
    }
  );

  await testar(
    "Nenhum registro principal atualizado",
    () => {
      assert.equal(
        simulacao.registrosAtualizados,
        0
      );
    }
  );

  await testar(
    "Totais extraídos preservados",
    () => {
      assert.equal(
        simulacao.metaTotal,
        CONFIG_TESTES.metaEsperada
      );

      assert.equal(
        simulacao.realizadoTotal,
        CONFIG_TESTES.realizadoEsperado
      );
    }
  );

  await testar(
    "Cinco correções exclusivamente de percentual",
    () => {
      assert.equal(
        simulacao.alteracoes.length,
        CONFIG_TESTES.alteracoesEsperadas
      );

      for (const alteracao of simulacao.alteracoes) {
        assert.equal(
          alteracao.percentualAlterado,
          true
        );

        assert.equal(
          alteracao.metaAnterior,
          alteracao.metaNova
        );

        assert.equal(
          alteracao.realizadoAnterior,
          alteracao.realizadoNovo
        );

        assert.equal(
          alteracao.diferencaMeta,
          0
        );

        assert.equal(
          alteracao.diferencaRealizado,
          0
        );
      }
    }
  );

  // ======================================
  // 22 A 25 — CONFERÊNCIA FINAL
  // ======================================

  await testar(
    "Resumo final idêntico ao inicial",
    async () => {
      resumoDepois = await consultarResumo();

      assert.deepEqual(
        resumoDepois,
        resumoAntes
      );
    }
  );

  await testar(
    "Nova simulação localizada no histórico",
    async () => {
      historicoDepois =
        await consultarHistoricoSincronizacao(10);

      assert.equal(
        historicoDepois.sucesso,
        true
      );

      const id = simulacao.idSincronizacao;

      assert.ok(uuidValido(id));

      const encontrado =
        historicoDepois.historico.find(
          registro =>
            JSON.stringify(registro).includes(id)
        );

      assert.ok(encontrado);

      assert.ok(
        !historicoAntes.historico.some(
          registro =>
            JSON.stringify(registro).includes(id)
        )
      );
    }
  );

  await testar(
    "Escrita permanece bloqueada",
    async () => {
      statusDepois =
        await consultarStatusSincronizacao();

      assert.equal(
        statusDepois.sucesso,
        true
      );

      assert.equal(
        statusDepois.escritaHabilitada,
        false
      );

      assert.equal(
        statusDepois.validacaoCliente.classificacao,
        "STATUS_VALIDADO"
      );
    }
  );

  await testar(
    "Relatório seguro sem credenciais ou token",
    () => {
      relatorio =
        formatarRelatorioSincronizacao(simulacao);

      assert.ok(semCredenciais(relatorio));

      assert.ok(
        !relatorio.includes(
          simulacao.aprovacao.idAprovacao
        )
      );

      assert.ok(
        relatorio.includes(
          "Aprovação do servidor: EMITIDA"
        )
      );

      for (const dados of [
        statusAntes,
        resumoAntes,
        historicoAntes,
        simulacao,
        resumoDepois,
        historicoDepois,
        statusDepois
      ]) {
        assert.ok(dados);
        assert.ok(semCredenciais(dados));
      }
    }
  );

  // ======================================
  // RESULTADO FINAL
  // ======================================

  if (
    aprovados === CONFIG_TESTES.totalTestes &&
    reprovados === 0
  ) {
    console.log("\n" + relatorio);
  }

  console.log("\n==============================");

  console.log(
    "RESULTADO: " +
    aprovados +
    "/" +
    CONFIG_TESTES.totalTestes
  );

  console.log("REPROVADOS: " + reprovados);

  console.log(
    "DURAÇÃO: " +
    (Date.now() - inicio) +
    " ms"
  );

  if (
    aprovados === CONFIG_TESTES.totalTestes &&
    reprovados === 0
  ) {
    console.log("AUTENTICAÇÃO HMAC REAL VALIDADA!");
    console.log("SIMULAÇÃO AUTENTICADA APROVADA!");
    console.log("NONCE CONSUMIDO PELO SERVIDOR!");
    console.log("APROVAÇÃO DO SERVIDOR EMITIDA!");
    console.log("INDICADORES PRESERVADOS!");
    console.log("ESCRITA DE PRODUÇÃO BLOQUEADA!");
    console.log("NENHUMA EXECUÇÃO SOLICITADA!");
    console.log("NENHUMA CREDENCIAL EXIBIDA!");
    console.log("TESTE DE REPLAY REAL AINDA PENDENTE!");

  } else {
    console.log("BATERIA NÃO APROVADA!");
    console.log("CONFIRA O HISTÓRICO ANTES DE REPETIR!");

    process.exitCode = 1;
  }
}

// ========================================
// INICIAR
// ========================================

executarTestes().catch(() => {
  console.error(
    "\nBATERIA INTERROMPIDA POR SEGURANÇA."
  );

  console.log(
    "RESULTADO PARCIAL: " +
    aprovados +
    "/" +
    CONFIG_TESTES.totalTestes
  );

  console.log("REPROVADOS: " + reprovados);

  process.exitCode = 1;
});

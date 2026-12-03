
require("dotenv").config();

const assert = require("node:assert/strict");

const {
  CONFIG_SINCRONIZACAO,
  validarConfiguracao,
  consultarStatusSincronizacao,
  consultarHistoricoSincronizacao
} = require("./sincronizacao");

// ========================================
// CONFIGURAÇÃO DOS TESTES
// ========================================

const CONFIG_TESTES = Object.freeze({
  versaoCliente: "1.3.1",
  versaoMotor: "1.3",
  versaoAPI: "2.0",
  protocolo: "ARCO-SYNC-V1.3",
  validadeAprovacaoMs: 15 * 60 * 1000,
  timeoutMs: 60000,
  metaEsperada: 604,
  realizadoEsperado: 40,
  atingimentoEsperado: 6.62,
  gapEsperado: 564,
  regioesEsperadas: 5
});

let aprovados = 0;
let reprovados = 0;
let requisicoes = 0;

const inicio = Date.now();

// ========================================
// EXECUTAR TESTE
// ========================================

async function testar(nome, funcao) {
  try {
    await funcao();

    aprovados++;

    console.log("APROVADO: " + nome);
  } catch {
    reprovados++;

    // Não exibir mensagens que possam
    // conter URLs ou credenciais.

    console.log("REPROVADO: " + nome);
  }
}

// ========================================
// REQUISIÇÃO HTTP
// ========================================

async function requisitarAPI(payload) {
  requisicoes++;

  const resposta = await fetch(
    process.env.APPS_SCRIPT_URL,
    {
      method: payload === undefined
        ? "GET"
        : "POST",

      ...(payload !== undefined
        ? {
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify(payload)
          }
        : {}),

      redirect: "follow",

      signal: AbortSignal.timeout(
        CONFIG_TESTES.timeoutMs
      )
    }
  );

  assert.equal(
    resposta.status,
    200
  );

  const dados = await resposta.json();

  assert.ok(
    dados &&
    typeof dados === "object" &&
    !Array.isArray(dados)
  );

  return dados;
}

// ========================================
// CONSULTAR RESUMO DE PERFORMANCE
// ========================================

async function consultarResumo() {
  return requisitarAPI({
    apiKey: process.env.APPS_SCRIPT_API_KEY,
    comando: "/performance",
    consulta: "resumo"
  });
}

// ========================================
// PAYLOAD DE STATUS
// ========================================

function payloadStatus() {
  return {
    apiKey: process.env.APPS_SCRIPT_API_KEY,

    sincronizacaoApiKey:
      process.env.SINCRONIZACAO_API_KEY,

    comando: "/sincronizacao",
    acao: "status"
  };
}

// ========================================
// VERIFICAR EXPOSIÇÃO DE CREDENCIAIS
// ========================================

function semCredenciais(dados) {
  const conteudo = JSON.stringify(dados);

  const credenciais = [
    process.env.APPS_SCRIPT_API_KEY,
    process.env.SINCRONIZACAO_API_KEY,
    process.env.SINCRONIZACAO_HMAC_SECRET
  ];

  return credenciais.every(
    valor =>
      typeof valor === "string" &&
      valor.length > 0 &&
      !conteudo.includes(valor)
  );
}

// ========================================
// EXECUTAR BATERIA
// ========================================

async function executarTestes() {
  console.log(
    "\n===== VALIDAÇÃO HTTP DA IMPLANTAÇÃO V1.3 =====\n"
  );

  let health;
  let status;
  let resumoAntes;
  let resumoDepois;
  let historicoAntes;
  let historicoDepois;
  let statusFinal;

  // ======================================
  // 1 A 4 — CONFIGURAÇÃO E DISPONIBILIDADE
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
    "Cliente Node.js V1.3.1 confirmado",
    () => {
      assert.equal(
        CONFIG_SINCRONIZACAO.versao,
        CONFIG_TESTES.versaoCliente
      );
    }
  );

  await testar(
    "Motor e protocolo locais compatíveis",
    () => {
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

  if (reprovados > 0) {
    throw new Error(
      "Configuração local não aprovada."
    );
  }

  await testar(
    "Web App disponível via HTTP",
    async () => {
      health = await requisitarAPI();

      assert.equal(
        health.sucesso,
        true
      );
    }
  );

  // ======================================
  // 5 A 12 — STATUS REMOTO
  // ======================================

  await testar(
    "Status remoto recebido e validado",
    async () => {
      requisicoes++;

      status =
        await consultarStatusSincronizacao();

      assert.equal(status.sucesso, true);

      assert.equal(
        status.validacaoCliente.classificacao,
        "STATUS_VALIDADO"
      );
    }
  );

  await testar(
    "Motor remoto V1.3 confirmado",
    () => {
      assert.equal(
        status.versao,
        CONFIG_TESTES.versaoMotor
      );
    }
  );

  await testar(
    "Protocolo remoto compatível",
    () => {
      assert.equal(
        status.seguranca.versaoProtocolo,
        CONFIG_TESTES.protocolo
      );
    }
  );

  await testar(
    "Configuração HMAC presente",
    () => {
      assert.equal(
        status.seguranca.hmacConfigurado,
        true
      );
    }
  );

  await testar(
    "Aprovação do servidor obrigatória",
    () => {
      assert.equal(
        status.seguranca.aprovacaoObrigatoria,
        true
      );
    }
  );

  await testar(
    "Controle de nonce obrigatório",
    () => {
      assert.equal(
        status.seguranca.nonceObrigatorio,
        true
      );
    }
  );

  await testar(
    "Validade da aprovação de 15 minutos",
    () => {
      assert.equal(
        status.seguranca.validadeAprovacaoMs,
        CONFIG_TESTES.validadeAprovacaoMs
      );
    }
  );

  await testar(
    "Escrita de produção bloqueada",
    () => {
      assert.equal(
        status.escritaHabilitada,
        false
      );
    }
  );

  // Interromper a bateria caso o ambiente
  // remoto não esteja nas condições esperadas.

  if (reprovados > 0) {
    throw new Error(
      "Segurança remota não confirmada."
    );
  }

  // ======================================
  // 13 A 19 — BASE DE REFERÊNCIA
  // ======================================

  await testar(
    "Resumo de performance disponível",
    async () => {
      resumoAntes = await consultarResumo();

      assert.equal(
        resumoAntes.sucesso,
        true
      );

      assert.equal(
        resumoAntes.versao,
        CONFIG_TESTES.versaoAPI
      );

      assert.ok(resumoAntes.dados);
    }
  );

  await testar(
    "Meta total preservada: 604",
    () => {
      assert.equal(
        resumoAntes.dados.metaTotal,
        CONFIG_TESTES.metaEsperada
      );
    }
  );

  await testar(
    "Realizado total preservado: 40",
    () => {
      assert.equal(
        resumoAntes.dados.realizadoTotal,
        CONFIG_TESTES.realizadoEsperado
      );
    }
  );

  await testar(
    "Atingimento preservado: 6,62%",
    () => {
      assert.equal(
        resumoAntes.dados.atingimento,
        CONFIG_TESTES.atingimentoEsperado
      );
    }
  );

  await testar(
    "Gap preservado: 564",
    () => {
      assert.equal(
        resumoAntes.dados.gap,
        CONFIG_TESTES.gapEsperado
      );
    }
  );

  await testar(
    "Cinco regiões preservadas",
    () => {
      assert.equal(
        resumoAntes.dados.totalRegioes,
        CONFIG_TESTES.regioesEsperadas
      );
    }
  );

  await testar(
    "Histórico inicial disponível",
    async () => {
      requisicoes++;

      historicoAntes =
        await consultarHistoricoSincronizacao(10);

      assert.equal(
        historicoAntes.sucesso,
        true
      );

      assert.ok(
        Array.isArray(historicoAntes.historico)
      );

      assert.equal(
        historicoAntes.validacaoCliente.classificacao,
        "HISTORICO_VALIDADO"
      );
    }
  );

  // ======================================
  // 20 A 24 — AUTENTICAÇÃO HTTP
  // ======================================

  await testar(
    "Chave principal ausente rejeitada",
    async () => {
      const payload = payloadStatus();

      delete payload.apiKey;

      const dados =
        await requisitarAPI(payload);

      assert.equal(dados.sucesso, false);
      assert.ok(semCredenciais(dados));
    }
  );

  await testar(
    "Chave principal inválida rejeitada",
    async () => {
      const dados = await requisitarAPI({
        ...payloadStatus(),
        apiKey: "CHAVE_FICTICIA_INVALIDA"
      });

      assert.equal(dados.sucesso, false);
      assert.ok(semCredenciais(dados));
    }
  );

  await testar(
    "Chave de sincronização ausente rejeitada",
    async () => {
      const payload = payloadStatus();

      delete payload.sincronizacaoApiKey;

      const dados =
        await requisitarAPI(payload);

      assert.equal(dados.sucesso, false);
      assert.ok(semCredenciais(dados));
    }
  );

  await testar(
    "Chave de sincronização inválida rejeitada",
    async () => {
      const dados = await requisitarAPI({
        ...payloadStatus(),

        sincronizacaoApiKey:
          "SINCRONIZACAO_FICTICIA_INVALIDA"
      });

      assert.equal(dados.sucesso, false);
      assert.ok(semCredenciais(dados));
    }
  );

  await testar(
    "Duas chaves válidas aceitas",
    async () => {
      const dados =
        await requisitarAPI(payloadStatus());

      assert.equal(dados.sucesso, true);

      assert.equal(
        dados.escritaHabilitada,
        false
      );

      assert.ok(semCredenciais(dados));
    }
  );

  // ======================================
  // 25 A 29 — PRESERVAÇÃO DO AMBIENTE
  // ======================================

  await testar(
    "Respostas iniciais não expõem credenciais",
    () => {
      for (const dados of [
        health,
        status,
        resumoAntes,
        historicoAntes
      ]) {
        assert.ok(dados);
        assert.ok(semCredenciais(dados));
      }
    }
  );

  await testar(
    "Resumo final idêntico ao inicial",
    async () => {
      resumoDepois = await consultarResumo();

      assert.equal(
        resumoDepois.sucesso,
        true
      );

      assert.deepEqual(
        resumoDepois.dados,
        resumoAntes.dados
      );
    }
  );

  await testar(
    "Histórico final idêntico ao inicial",
    async () => {
      requisicoes++;

      historicoDepois =
        await consultarHistoricoSincronizacao(10);

      assert.equal(
        historicoDepois.sucesso,
        true
      );

      assert.deepEqual(
        historicoDepois.historico,
        historicoAntes.historico
      );
    }
  );

  await testar(
    "Bloqueio de escrita preservado",
    async () => {
      requisicoes++;

      statusFinal =
        await consultarStatusSincronizacao();

      assert.equal(
        statusFinal.sucesso,
        true
      );

      assert.equal(
        statusFinal.escritaHabilitada,
        false
      );

      assert.equal(
        statusFinal.validacaoCliente.classificacao,
        "STATUS_VALIDADO"
      );
    }
  );

  await testar(
    "Respostas finais não expõem credenciais",
    () => {
      for (const dados of [
        resumoDepois,
        historicoDepois,
        statusFinal
      ]) {
        assert.ok(dados);
        assert.ok(semCredenciais(dados));
      }
    }
  );

  // ======================================
  // RELATÓRIO FINAL
  // ======================================

  console.log(
    "\n===== INDICADORES DE PRODUÇÃO ====="
  );

  if (resumoDepois?.sucesso === true) {
    const dados = resumoDepois.dados;

    console.log("META: " + dados.metaTotal);
    console.log("REALIZADO: " + dados.realizadoTotal);
    console.log("ATINGIMENTO: " + dados.atingimento + "%");
    console.log("GAP: " + dados.gap);
    console.log("REGIÕES: " + dados.totalRegioes);
  }

  console.log("\n==============================");

  console.log("RESULTADO: " + aprovados + "/29");
  console.log("REPROVADOS: " + reprovados);
  console.log("REQUISIÇÕES HTTP: " + requisicoes);

  console.log(
    "DURAÇÃO: " + (Date.now() - inicio) + " ms"
  );

  if (aprovados === 29 && reprovados === 0) {
    console.log("IMPLANTAÇÃO V1.3 VALIDADA VIA HTTP!");
    console.log("CLIENTE NODE.JS V1.3.1 COMPATÍVEL!");
    console.log("INDICADORES PRESERVADOS!");
    console.log("HISTÓRICO CONSULTADO PRESERVADO!");
    console.log("ESCRITA DE PRODUÇÃO BLOQUEADA!");
    console.log("NENHUMA SIMULAÇÃO SOLICITADA!");
    console.log("NENHUMA EXECUÇÃO SOLICITADA!");
    console.log("NENHUMA CREDENCIAL EXIBIDA!");
    console.log("AUTENTICAÇÃO HMAC REAL AINDA PENDENTE!");
  } else {
    console.log("BATERIA NÃO APROVADA!");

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

  console.log("RESULTADO PARCIAL: " + aprovados + "/29");
  console.log("REPROVADOS: " + reprovados);
  console.log("REQUISIÇÕES HTTP: " + requisicoes);

  process.exitCode = 1;
});

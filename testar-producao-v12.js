
require("dotenv").config();

const assert = require("node:assert/strict");

// ========================================
// TESTES EXTERNOS DE PRODUÇÃO
// API V2.0 / MOTOR V1.2
// SOMENTE LEITURA E REQUISIÇÕES BLOQUEADAS
// ========================================

const CONFIG = {
  url: process.env.APPS_SCRIPT_URL,
  apiKey: process.env.APPS_SCRIPT_API_KEY,
  sincronizacaoApiKey:
    process.env.SINCRONIZACAO_API_KEY,
  timeout: 30000
};

let aprovados = 0;
let reprovados = 0;

const inicio = Date.now();

// ========================================
// VALIDAR CONFIGURAÇÕES
// ========================================

function validarConfiguracoes() {

  if (
    !CONFIG.url ||
    !CONFIG.apiKey ||
    !CONFIG.sincronizacaoApiKey
  ) {
    throw new Error(
      "Variáveis obrigatórias ausentes no .env."
    );
  }

  const url = new URL(CONFIG.url);

  if (
    url.protocol !== "https:" ||
    url.hostname !== "script.google.com" ||
    !url.pathname.endsWith("/exec")
  ) {
    throw new Error(
      "URL de implantação inválida."
    );
  }
}

// ========================================
// REQUISIÇÕES HTTP
// ========================================

async function requisitar(metodo, dados) {

  const opcoes = {
    method: metodo,
    redirect: "follow",
    signal: AbortSignal.timeout(
      CONFIG.timeout
    )
  };

  if (metodo === "POST") {

    opcoes.headers = {
      "Content-Type": "application/json"
    };

    opcoes.body = JSON.stringify(dados);
  }

  const resposta = await fetch(
    CONFIG.url,
    opcoes
  );

  assert.equal(
    resposta.status,
    200,
    "Status HTTP diferente de 200."
  );

  const conteudo = await resposta.text();

  try {

    return JSON.parse(conteudo);

  } catch {

    throw new Error(
      "A API não retornou um JSON válido."
    );
  }
}

async function consultar(consulta) {

  return requisitar("POST", {
    apiKey: CONFIG.apiKey,
    comando: "/performance",
    consulta
  });
}

async function sincronizacao(acao, extras = {}) {

  return requisitar("POST", {
    apiKey: CONFIG.apiKey,
    sincronizacaoApiKey:
      CONFIG.sincronizacaoApiKey,
    comando: "/sincronizacao",
    acao,
    ...extras
  });
}

// ========================================
// EXECUTOR DE TESTES
// ========================================

async function testar(nome, funcao) {

  const inicioTeste = Date.now();

  try {

    await funcao();

    aprovados++;

    console.log(
      `APROVADO: ${nome} ` +
      `(${Date.now() - inicioTeste} ms)`
    );

  } catch {

    reprovados++;

    console.error(
      `REPROVADO: ${nome}`
    );
  }
}

// ========================================
// EXECUÇÃO PRINCIPAL
// ========================================

async function executarTestes() {

  console.log(
    "===== TESTES EXTERNOS DE PRODUÇÃO ====="
  );

  console.log("API ESPERADA: 2.0");
  console.log("MOTOR ESPERADO: 1.2");

  validarConfiguracoes();

  let resumoAntes;
  let historicoAntes;

  // ======================================
  // 1. HEALTH CHECK
  // ======================================

  await testar("Health Check externo", async () => {

    const resposta = await requisitar("GET");

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.status, "operacional");
    assert.equal(resposta.versao, "2.0");
    assert.equal(
      resposta.tipoVerificacao,
      "liveness"
    );
  });

  // ======================================
  // 2. VERSIONAMENTO
  // ======================================

  await testar("Motor V1.2 implantado", async () => {

    const resposta = await requisitar("GET");

    assert.equal(
      resposta.recursos.versaoSincronizacao,
      "1.2"
    );
  });

  // ======================================
  // 3. AUTENTICAÇÃO PRINCIPAL
  // ======================================

  await testar("Requisição sem chave rejeitada", async () => {

    const resposta = await requisitar("POST", {
      comando: "/performance",
      consulta: "resumo"
    });

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "ACESSO_NAO_AUTORIZADO"
    );
  });

  // ======================================
  // 4. CHAVE INVÁLIDA
  // ======================================

  await testar("Chave principal inválida rejeitada", async () => {

    const resposta = await requisitar("POST", {
      apiKey: CONFIG.apiKey + "-invalida",
      comando: "/performance",
      consulta: "resumo"
    });

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "ACESSO_NAO_AUTORIZADO"
    );
  });

  // ======================================
  // 5. RESUMO
  // ======================================

  await testar("Consulta autenticada de resumo", async () => {

    const resposta = await consultar("resumo");

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.versao, "2.0");
    assert.equal(resposta.tipo, "resumo");

    resumoAntes = resposta.dados;
  });

  // ======================================
  // 6. INDICADORES
  // ======================================

  await testar("Indicadores originais preservados", async () => {

    assert.ok(resumoAntes);

    assert.equal(resumoAntes.metaTotal, 604);
    assert.equal(resumoAntes.realizadoTotal, 40);
    assert.equal(resumoAntes.atingimento, 6.62);
    assert.equal(resumoAntes.gap, 564);
    assert.equal(resumoAntes.totalRegioes, 5);
    assert.equal(
      resumoAntes.totalRegioesCriticas,
      5
    );
  });

  // ======================================
  // 7. REGIÃO SUL
  // ======================================

  await testar("Consulta regional Sul", async () => {

    const resposta = await consultar("regiao Sul");

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.tipo, "regiao");
    assert.equal(resposta.dados.meta, 106);
    assert.equal(resposta.dados.realizado, 9);
    assert.equal(resposta.dados.atingimento, 8.49);
  });

  // ======================================
  // 8. REGIÃO NORDESTE
  // ======================================

  await testar("Consulta regional Nordeste", async () => {

    const resposta = await consultar(
      "regiao Nordeste"
    );

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.dados.meta, 138);
    assert.equal(resposta.dados.realizado, 6);
    assert.equal(resposta.dados.gap, 132);
  });

  // ======================================
  // 9. REGIÕES CRÍTICAS
  // ======================================

  await testar("Consulta de regiões críticas", async () => {

    const resposta = await consultar("criticos");

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.tipo, "criticos");

    assert.equal(
      resposta.dados.totalRegioesCriticas,
      5
    );
  });

  // ======================================
  // 10. REGIÃO INVÁLIDA
  // ======================================

  await testar("Região inexistente rejeitada", async () => {

    const resposta = await consultar(
      "regiao Inexistente"
    );

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "CONSULTA_INVALIDA"
    );
  });

  // ======================================
  // 11. SEGUNDA CHAVE AUSENTE
  // ======================================

  await testar("Sincronização sem segunda chave rejeitada", async () => {

    const resposta = await requisitar("POST", {
      apiKey: CONFIG.apiKey,
      comando: "/sincronizacao",
      acao: "status"
    });

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "SINCRONIZACAO_NAO_AUTORIZADA"
    );
  });

  // ======================================
  // 12. SEGUNDA CHAVE INVÁLIDA
  // ======================================

  await testar("Chave de sincronização inválida rejeitada", async () => {

    const resposta = await sincronizacao("status", {
      sincronizacaoApiKey:
        CONFIG.sincronizacaoApiKey + "-invalida"
    });

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "SINCRONIZACAO_NAO_AUTORIZADA"
    );
  });

  // ======================================
  // 13. STATUS AUTENTICADO
  // ======================================

  await testar("Status autenticado V1.2", async () => {

    const resposta = await sincronizacao("status");

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.versao, "1.2");
    assert.equal(resposta.escritaHabilitada, false);
  });

  // ======================================
  // 14. HISTÓRICO
  // ======================================

  await testar("Histórico autenticado", async () => {

    const resposta = await sincronizacao(
      "historico",
      { limite: 10 }
    );

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.versao, "1.2");

    assert.ok(
      Array.isArray(resposta.historico)
    );

    historicoAntes = resposta.historico;
  });

  // ======================================
  // 15. FONTE SIMULADA
  // ======================================

  await testar("Execução de dados simulados bloqueada", async () => {

    const resposta = await sincronizacao(
      "executar",
      { fonte: "Simulacao" }
    );

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "FONTE_NAO_AUTORIZADA"
    );
  });

  // ======================================
  // 16. ESCRITA BLOQUEADA
  // ======================================

  await testar("Execução sem autorização bloqueada", async () => {

    const resposta = await sincronizacao(
      "executar",
      { fonte: "Metabase" }
    );

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "ESCRITA_NAO_AUTORIZADA"
    );
  });

  // ======================================
  // 17. PARÂMETRO DE FALHA TEST
  // ======================================

  await testar("Parâmetro falhaTeste rejeitado", async () => {

    const resposta = await sincronizacao(
      "status",
      { falhaTeste: true }
    );

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "PARAMETRO_PROIBIDO"
    );
  });

  // ======================================
  // 18. PARÂMETRO TESTE CONTROLADO
  // ======================================

  await testar("Parâmetro testeControlado rejeitado", async () => {

    const resposta = await sincronizacao(
      "status",
      { testeControlado: true }
    );

    assert.equal(resposta.sucesso, false);

    assert.equal(
      resposta.codigoErro,
      "PARAMETRO_PROIBIDO"
    );
  });

  // ======================================
  // 19. INTEGRIDADE DOS INDICADORES
  // ======================================

  await testar("Indicadores preservados após os testes", async () => {

    const resposta = await consultar("resumo");

    assert.equal(resposta.sucesso, true);
    assert.ok(resumoAntes);

    assert.deepEqual(
      resposta.dados,
      resumoAntes
    );
  });

  // ======================================
  // 20. INTEGRIDADE DO HISTÓRICO
  // ======================================

  await testar("Histórico recente preservado", async () => {

    const resposta = await sincronizacao(
      "historico",
      { limite: 10 }
    );

    assert.equal(resposta.sucesso, true);
    assert.ok(Array.isArray(historicoAntes));

    assert.deepEqual(
      resposta.historico,
      historicoAntes
    );
  });

  // ======================================
  // 21. BLOQUEIO FINAL
  // ======================================

  await testar("Escrita permanece bloqueada", async () => {

    const resposta = await sincronizacao("status");

    assert.equal(resposta.sucesso, true);
    assert.equal(resposta.escritaHabilitada, false);
  });

  // ======================================
  // RESULTADO FINAL
  // ======================================

  console.log("\n===== INDICADORES =====");

  if (resumoAntes) {

    console.log(JSON.stringify({
      meta: resumoAntes.metaTotal,
      realizado: resumoAntes.realizadoTotal,
      atingimento: resumoAntes.atingimento,
      gap: resumoAntes.gap,
      regioes: resumoAntes.totalRegioes,
      criticas: resumoAntes.totalRegioesCriticas
    }, null, 2));
  }

  console.log("\n===== RESULTADO FINAL =====");

  console.log(
    `APROVADOS: ${aprovados}`
  );

  console.log(
    `REPROVADOS: ${reprovados}`
  );

  console.log(
    `RESULTADO: ${aprovados}/${aprovados + reprovados}`
  );

  console.log(
    `DURAÇÃO TOTAL: ${Date.now() - inicio} ms`
  );

  if (reprovados === 0) {

    console.log(
      "INTEGRAÇÃO EXTERNA VALIDADA COM SUCESSO!"
    );

  } else {

    console.error(
      "EXISTEM PENDÊNCIAS NA INTEGRAÇÃO."
    );

    process.exitCode = 1;
  }
}

executarTestes().catch(() => {

  console.error(
    "Falha ao iniciar os testes. Verifique as configurações e a versão do Node.js."
  );

  process.exitCode = 1;
});

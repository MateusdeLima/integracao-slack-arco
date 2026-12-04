// ========================================
// SEGURANÇA DO AMBIENTE DE PRODUÇÃO
// VERSÃO 1.1
// COMPATÍVEL COM MOTOR V1.3
// ========================================

const CONFIG_AMBIENTE_PRODUCAO = Object.freeze({

  versao: "1.1",

  ambiente: "PRODUCAO",

  versaoMotor: "1.3",

  protocoloSincronizacao: "ARCO-SYNC-V1.3",

  propriedadeAmbiente: "AMBIENTE",

  propriedadePlanilha: "PLANILHA_PRODUCAO_ID",

  propriedadeEscrita:
    "SINCRONIZACAO_ESCRITA_HABILITADA",

  propriedadeHmac:
    "SINCRONIZACAO_HMAC_SECRET",

  abasObrigatorias: Object.freeze([

    "Dados_Renovacoes",

    "Staging_Metabase",

    "Historico_Sincronizacao",

    "Backup_Renovacoes"
  ])
});


// ========================================
// OBTER PLANILHA AUTORIZADA
// ========================================

function obterPlanilhaProducaoSegura() {

  const config = CONFIG_AMBIENTE_PRODUCAO;

  const propriedades =
    PropertiesService.getScriptProperties();

  const ambiente = propriedades.getProperty(
    config.propriedadeAmbiente
  );

  if (ambiente !== config.ambiente) {

    throw new Error(
      "Ambiente de produção não autorizado."
    );
  }

  const idPlanilha = propriedades.getProperty(
    config.propriedadePlanilha
  );

  if (

    typeof idPlanilha !== "string" ||

    !idPlanilha.trim()
  ) {

    throw new Error(
      "Identificador da planilha de produção não configurado."
    );
  }

  if (
    propriedades.getProperty("PLANILHA_TESTE_ID")
  ) {

    throw new Error(
      "Configuração incompatível com produção."
    );
  }

  const planilhaAtiva =
    SpreadsheetApp.getActiveSpreadsheet();

  if (

    planilhaAtiva &&

    planilhaAtiva.getId() !== idPlanilha
  ) {

    throw new Error(
      "Planilha ativa diferente da planilha autorizada."
    );
  }

  const planilha =
    SpreadsheetApp.openById(idPlanilha);

  if (

    !planilha ||

    planilha.getId() !== idPlanilha
  ) {

    throw new Error(
      "Planilha de produção não autorizada."
    );
  }

  if (

    planilha.getName() ===

    "Arco Educação - Ambiente de Testes de Sincronização"
  ) {

    throw new Error(
      "Planilha TEST não permitida em produção."
    );
  }

  return planilha;
}


// ========================================
// VALIDAR COMPATIBILIDADE DE SEGURANÇA
// ========================================

function validarCompatibilidadeSegurancaProducao() {

  const config =
    CONFIG_AMBIENTE_PRODUCAO;

  if (

    typeof CONFIG_SINCRONIZACAO ===
      "undefined" ||

    CONFIG_SINCRONIZACAO.versao !==
      config.versaoMotor
  ) {

    throw new Error(
      "Versão do motor de sincronização incompatível."
    );
  }

  if (

    typeof CONFIG_APROVACAO_SINCRONIZACAO ===
      "undefined" ||

    CONFIG_APROVACAO_SINCRONIZACAO.protocolo !==
      config.protocoloSincronizacao
  ) {

    throw new Error(
      "Protocolo de aprovação incompatível."
    );
  }

  if (

    typeof CONFIG_API_PERFORMANCE ===
      "undefined" ||

    CONFIG_API_PERFORMANCE.versaoMotor !==
      config.versaoMotor ||

    CONFIG_API_PERFORMANCE.protocoloSincronizacao !==
      config.protocoloSincronizacao
  ) {

    throw new Error(
      "API incompatível com o protocolo de segurança."
    );
  }

  return true;
}


// ========================================
// VALIDAR CREDENCIAIS
// FUNÇÃO PURA: NÃO ALTERA PROPRIEDADES
// ========================================

function validarCredenciaisSegurancaProducao(
  credenciais
) {

  if (

    !credenciais ||

    typeof credenciais !== "object" ||

    Array.isArray(credenciais)
  ) {

    throw new Error(
      "Configuração de credenciais inválida."
    );
  }

  const chavePrincipal =
    credenciais.APPS_SCRIPT_API_KEY;

  const chaveSincronizacao =
    credenciais.SINCRONIZACAO_API_KEY;

  const segredoHmac =
    credenciais.SINCRONIZACAO_HMAC_SECRET;

  if (

    typeof chavePrincipal !== "string" ||

    !chavePrincipal.trim()
  ) {

    throw new Error(
      "Chave principal não configurada."
    );
  }

  if (

    typeof chaveSincronizacao !== "string" ||

    !chaveSincronizacao.trim()
  ) {

    throw new Error(
      "Chave de sincronização não configurada."
    );
  }

  if (

    typeof segredoHmac !== "string" ||

    !/^[a-f0-9]{64}$/.test(segredoHmac)
  ) {

    throw new Error(
      "Segredo HMAC ausente ou inválido."
    );
  }

  const chaves = [

    chavePrincipal,

    chaveSincronizacao,

    segredoHmac
  ];

  if (
    new Set(chaves).size !== chaves.length
  ) {

    throw new Error(
      "As credenciais de segurança devem ser independentes."
    );
  }

  return true;
}


// ========================================
// VALIDAR CONFIGURAÇÃO COMPLETA
// ========================================

function validarConfiguracaoSegurancaProducao() {

  const config =
    CONFIG_AMBIENTE_PRODUCAO;

  const planilha =
    obterPlanilhaProducaoSegura();

  validarCompatibilidadeSegurancaProducao();

  const propriedades =
    PropertiesService.getScriptProperties();

  validarCredenciaisSegurancaProducao({

    APPS_SCRIPT_API_KEY:

      propriedades.getProperty(
        "APPS_SCRIPT_API_KEY"
      ),

    SINCRONIZACAO_API_KEY:

      propriedades.getProperty(
        "SINCRONIZACAO_API_KEY"
      ),

    SINCRONIZACAO_HMAC_SECRET:

      propriedades.getProperty(
        config.propriedadeHmac
      )
  });

  config.abasObrigatorias.forEach(nome => {

    if (!planilha.getSheetByName(nome)) {

      throw new Error(
        "Aba obrigatória não encontrada: " + nome
      );
    }
  });

  const estadoEscrita =
    propriedades.getProperty(
      config.propriedadeEscrita
    );

  if (

    estadoEscrita !== "true" &&

    estadoEscrita !== "false"
  ) {

    throw new Error(
      "Estado de autorização de escrita inválido."
    );
  }

  return true;
}


// ========================================
// VALIDAR AUTORIZAÇÃO DE ESCRITA
// FAIL-CLOSED
// ========================================

function validarEscritaAmbienteProducao() {

  const config =
    CONFIG_AMBIENTE_PRODUCAO;

  obterPlanilhaProducaoSegura();

  const propriedades =
    PropertiesService.getScriptProperties();

  const escritaHabilitada =
    propriedades.getProperty(
      config.propriedadeEscrita
    );

  if (escritaHabilitada !== "true") {

    throw new Error(
      "Escrita bloqueada no ambiente PRODUCAO."
    );
  }

  // Mesmo que a escrita esteja habilitada,
  // todos os requisitos devem ser válidos.

  validarConfiguracaoSegurancaProducao();

  // Confirmar novamente a autorização.

  if (

    propriedades.getProperty(
      config.propriedadeEscrita
    ) !== "true"
  ) {

    throw new Error(
      "Autorização de escrita revogada."
    );
  }

  return true;
}


// ========================================
// BLOQUEAR ESCRITA EM EMERGÊNCIA
// ========================================

function bloquearEscritaProducao() {

  const propriedades =
    PropertiesService.getScriptProperties();

  const chave =
    CONFIG_AMBIENTE_PRODUCAO.propriedadeEscrita;

  propriedades.setProperty(
    chave,
    "false"
  );

  if (

    propriedades.getProperty(chave) !== "false"
  ) {

    throw new Error(
      "Não foi possível confirmar o bloqueio de escrita."
    );
  }

  Logger.log(
    "PROTEÇÃO: Escrita de produção bloqueada."
  );

  return true;
}


// ========================================
// CONSULTAR STATUS DE SEGURANÇA
// SEM EXPOR CREDENCIAIS
// ========================================

function consultarStatusSegurancaProducao() {

  const config =
    CONFIG_AMBIENTE_PRODUCAO;

  const propriedades =
    PropertiesService.getScriptProperties();

  let configuracaoValida = false;

  try {

    configuracaoValida =
      validarConfiguracaoSegurancaProducao();

  } catch (erro) {

    configuracaoValida = false;
  }

  const escritaHabilitada =

    propriedades.getProperty(
      config.propriedadeEscrita
    ) === "true";

  return {

    sucesso: true,

    versao: config.versao,

    ambiente: config.ambiente,

    configuracaoValida: configuracaoValida,

    versaoMotorEsperada:
      config.versaoMotor,

    protocoloEsperado:
      config.protocoloSincronizacao,

    escritaHabilitada: escritaHabilitada,

    escritaAutorizada:

      escritaHabilitada &&
      configuracaoValida
  };
}


// ========================================
// TESTES DE SEGURANÇA DE PRODUÇÃO V1.1
// SOMENTE LEITURA
// ========================================

function testarSegurancaProducao() {

  Logger.log(
    "===== SEGURANÇA DE PRODUÇÃO V1.1 ====="
  );

  const config =
    CONFIG_AMBIENTE_PRODUCAO;

  const propriedades =
    PropertiesService.getScriptProperties();

  let aprovados = 0;

  function afirmar(condicao, mensagem) {

    if (!condicao) {

      throw new Error(
        "REPROVADO: " + mensagem
      );
    }

    aprovados++;

    Logger.log(
      "APROVADO: " + mensagem
    );
  }

  function deveRejeitar(funcao, mensagemEsperada) {

    try {

      funcao();

      return false;

    } catch (erro) {

      return erro.message === mensagemEsperada;
    }
  }

  function capturarPropriedades() {

    return Object.entries(

      propriedades.getProperties()

    ).sort((a, b) =>

      a[0].localeCompare(b[0])
    );
  }

  const hashPropriedadesAntes =
    gerarHashSincronizacao(
      capturarPropriedades()
    );

  // 1. Versão.

  afirmar(

    config.versao === "1.1",

    "Versão da segurança confirmada."
  );

  // 2. Ambiente.

  afirmar(

    propriedades.getProperty("AMBIENTE") ===
      "PRODUCAO",

    "Ambiente PRODUCAO configurado."
  );

  // 3. Escrita bloqueada.

  afirmar(

    propriedades.getProperty(
      config.propriedadeEscrita
    ) === "false",

    "Escrita inicialmente bloqueada."
  );

  // 4. Ausência de ambiente TEST.

  afirmar(

    !propriedades.getProperty(
      "PLANILHA_TESTE_ID"
    ),

    "Nenhum identificador TEST configurado."
  );

  const idEsperado =
    propriedades.getProperty(
      config.propriedadePlanilha
    );

  // 5. Identificador configurado.

  afirmar(

    typeof idEsperado === "string" &&

    idEsperado.trim().length > 0,

    "Identificador de produção configurado."
  );

  const planilha =
    obterPlanilhaProducaoSegura();

  // 6. Planilha autorizada.

  afirmar(

    planilha.getId() === idEsperado,

    "Planilha de produção autorizada."
  );

  // 7. Planilha TEST descartada.

  afirmar(

    planilha.getName() !==

      "Arco Educação - Ambiente de Testes de Sincronização",

    "Planilha TEST descartada."
  );

  Logger.log(
    "PLANILHA: " + planilha.getName()
  );

  // 8 a 11. Abas obrigatórias.

  config.abasObrigatorias.forEach(nome => {

    afirmar(

      planilha.getSheetByName(nome) !== null,

      "Aba encontrada: " + nome
    );
  });

  function capturarAbas() {

    return config.abasObrigatorias.map(nome => {

      const aba =
        planilha.getSheetByName(nome);

      const intervalo =
        aba.getDataRange();

      return {

        nome: nome,

        valores: intervalo.getValues(),

        formulas: intervalo.getFormulas()
      };
    });
  }

  const hashAbasAntes =
    gerarHashSincronizacao(
      capturarAbas()
    );

  // 12. Motor V1.3.

  afirmar(

    CONFIG_SINCRONIZACAO.versao === "1.3",

    "Motor de produção V1.3 identificado."
  );

  // 13. Protocolo.

  afirmar(

    CONFIG_APROVACAO_SINCRONIZACAO.protocolo ===

      "ARCO-SYNC-V1.3",

    "Protocolo de aprovação compatível."
  );

  // 14. Compatibilidade da API.

  afirmar(

    validarCompatibilidadeSegurancaProducao(),

    "API, motor e protocolo compatíveis."
  );

  // 15. Configuração completa.

  afirmar(

    validarConfiguracaoSegurancaProducao(),

    "Configuração completa de segurança validada."
  );

  // ======================================
  // TESTAR CREDENCIAIS FICTÍCIAS
  // NÃO ALTERA CREDENCIAIS REAIS
  // ======================================

  const credenciaisValidas = {

    APPS_SCRIPT_API_KEY:
      "chave-principal-ficticia",

    SINCRONIZACAO_API_KEY:
      "chave-sincronizacao-ficticia",

    SINCRONIZACAO_HMAC_SECRET:
      "a".repeat(64)
  };

  // 16. Credenciais válidas.

  afirmar(

    validarCredenciaisSegurancaProducao(
      credenciaisValidas
    ),

    "Credenciais fictícias válidas aceitas."
  );

  // 17. Configuração ausente.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao(null),

      "Configuração de credenciais inválida."
    ),

    "Configuração ausente rejeitada."
  );

  // 18. Chave principal ausente.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          APPS_SCRIPT_API_KEY: ""
        }),

      "Chave principal não configurada."
    ),

    "Chave principal ausente rejeitada."
  );

  // 19. Chave de sincronização ausente.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          SINCRONIZACAO_API_KEY: ""
        }),

      "Chave de sincronização não configurada."
    ),

    "Chave de sincronização ausente rejeitada."
  );

  // 20. HMAC ausente.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          SINCRONIZACAO_HMAC_SECRET: ""
        }),

      "Segredo HMAC ausente ou inválido."
    ),

    "Segredo HMAC ausente rejeitado."
  );

  // 21. HMAC com tamanho inválido.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          SINCRONIZACAO_HMAC_SECRET:
            "a".repeat(63)
        }),

      "Segredo HMAC ausente ou inválido."
    ),

    "Tamanho HMAC inválido rejeitado."
  );

  // 22. HMAC com formato inválido.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          SINCRONIZACAO_HMAC_SECRET:
            "z".repeat(64)
        }),

      "Segredo HMAC ausente ou inválido."
    ),

    "Formato HMAC inválido rejeitado."
  );

  // 23. Chaves de acesso iguais.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          SINCRONIZACAO_API_KEY:
            credenciaisValidas.APPS_SCRIPT_API_KEY
        }),

      "As credenciais de segurança devem ser independentes."
    ),

    "Chaves de acesso iguais rejeitadas."
  );

  // 24. HMAC igual à chave principal.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          APPS_SCRIPT_API_KEY:
            credenciaisValidas.SINCRONIZACAO_HMAC_SECRET
        }),

      "As credenciais de segurança devem ser independentes."
    ),

    "HMAC igual à chave principal rejeitado."
  );

  // 25. HMAC igual à chave de sincronização.

  afirmar(

    deveRejeitar(

      () =>
        validarCredenciaisSegurancaProducao({

          ...credenciaisValidas,

          SINCRONIZACAO_API_KEY:
            credenciaisValidas.SINCRONIZACAO_HMAC_SECRET
        }),

      "As credenciais de segurança devem ser independentes."
    ),

    "HMAC igual à chave de sincronização rejeitado."
  );

  // ======================================
  // VALIDAR BLOQUEIO REAL
  // ======================================

  // 26. Tentativa de autorização.

  afirmar(

    deveRejeitar(

      () =>
        validarEscritaAmbienteProducao(),

      "Escrita bloqueada no ambiente PRODUCAO."
    ),

    "Tentativa de autorização de escrita rejeitada."
  );

  const status =
    consultarStatusSegurancaProducao();

  // 27. Status da configuração.

  afirmar(

    status.sucesso &&

    status.configuracaoValida,

    "Status confirma configuração válida."
  );

  // 28. Status de escrita.

  afirmar(

    !status.escritaHabilitada &&

    !status.escritaAutorizada,

    "Status confirma escrita não autorizada."
  );

  // 29. Status sem credenciais.

  const statusSerializado =
    JSON.stringify(status);

  const nomesCredenciais = [

    "APPS_SCRIPT_API_KEY",

    "SINCRONIZACAO_API_KEY",

    "SINCRONIZACAO_HMAC_SECRET"
  ];

  afirmar(

    nomesCredenciais.every(nome =>

      !statusSerializado.includes(nome) &&

      !statusSerializado.includes(
        propriedades.getProperty(nome)
      )
    ),

    "Status não expõe credenciais."
  );

  // 30. Abas preservadas.

  afirmar(

    hashAbasAntes ===

      gerarHashSincronizacao(
        capturarAbas()
      ),

    "Quatro abas preservadas durante os testes."
  );

  // 31. Propriedades preservadas.

  afirmar(

    hashPropriedadesAntes ===

      gerarHashSincronizacao(
        capturarPropriedades()
      ),

    "Propriedades preservadas durante os testes."
  );

  // 32. Bloqueio final.

  afirmar(

    propriedades.getProperty(
      config.propriedadeEscrita
    ) === "false",

    "Bloqueio de escrita preservado."
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/32"
  );

  Logger.log(
    "SEGURANÇA DE PRODUÇÃO V1.1 VALIDADA!"
  );

  Logger.log(
    "NENHUMA SINCRONIZAÇÃO EXECUTADA!"
  );

  Logger.log(
    "NENHUMA PLANILHA ALTERADA!"
  );

  Logger.log(
    "NENHUMA PROPRIEDADE ALTERADA!"
  );

  Logger.log(
    "NENHUMA CREDENCIAL EXIBIDA!"
  );
}
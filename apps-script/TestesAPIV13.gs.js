// ========================================
// TESTES DA API DE PRODUÇÃO V1.3
// VERSÃO 1.0
// SEM SIMULAÇÃO OU ESCRITA NA PLANILHA
// ========================================

function testarAPIProducaoV13() {

  Logger.log(
    "===== API DE PRODUÇÃO V1.3 ====="
  );

  let aprovados = 0;

  const propriedades =
    PropertiesService.getScriptProperties();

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

  function chamarAPI(dados) {

    return JSON.parse(

      doPost({

        postData: {

          contents: JSON.stringify(dados)
        }

      }).getContent()
    );
  }

  function chamarSincronizacao(dados) {

    return chamarAPI({

      apiKey: chavePrincipal,

      sincronizacaoApiKey:
        chaveSincronizacao,

      comando: "/sincronizacao",

      ...dados
    });
  }

  function rejeitar(dados, codigo, mensagem) {

    const resposta =
      chamarSincronizacao(dados);

    afirmar(

      resposta.sucesso === false &&

      resposta.codigoErro === codigo,

      mensagem
    );
  }

  const chavePrincipal =
    propriedades.getProperty(
      "APPS_SCRIPT_API_KEY"
    );

  const chaveSincronizacao =
    propriedades.getProperty(
      "SINCRONIZACAO_API_KEY"
    );

  // 1. Versão da API.

  afirmar(

    CONFIG_API_PERFORMANCE.versao === "2.0",

    "Versão da API preservada."
  );

  // 2. Compatibilidade.

  afirmar(

    validarCompatibilidadeSincronizacaoAPI(),

    "Motor e protocolo compatíveis."
  );

  // 3. Bloqueio inicial.

  afirmar(

    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",

    "Escrita inicialmente bloqueada."
  );

  // 4. Credenciais configuradas.

  afirmar(

    Boolean(chavePrincipal) &&

    Boolean(chaveSincronizacao),

    "Credenciais de acesso configuradas."
  );

  const abas =
    verificarEstruturaSincronizacao();

  function capturarAbas() {

    return Object.keys(abas).map(chave => ({

      aba: chave,

      valores:
        abas[chave].getDataRange().getValues(),

      formulas:
        abas[chave].getDataRange().getFormulas()
    }));
  }

  function capturarPropriedades() {

    return Object.entries(

      propriedades.getProperties()

    ).sort((a, b) =>
      a[0].localeCompare(b[0])
    );
  }

  const hashAbasAntes =
    gerarHashSincronizacao(
      capturarAbas()
    );

  const hashPropriedadesAntes =
    gerarHashSincronizacao(
      capturarPropriedades()
    );

  const registros = [

    {
      regiao: "Sul",
      meta: 106,
      realizado: 9
    },

    {
      regiao: "Centro-Oeste",
      meta: 132,
      realizado: 10
    },

    {
      regiao: "Sudeste",
      meta: 110,
      realizado: 8
    },

    {
      regiao: "Norte",
      meta: 118,
      realizado: 7
    },

    {
      regiao: "Nordeste",
      meta: 138,
      realizado: 6
    }
  ];

  const base = {

    acao: "simular",

    fonte: "Metabase",

    registros: registros,

    dataExtracao:
      new Date().toISOString()
  };

  // 5. Health Check.

  const health = JSON.parse(
    doGet().getContent()
  );

  afirmar(

    health.sucesso &&

    health.versao === "2.0" &&

    health.recursos.versaoSincronizacao === "1.3",

    "Health Check atualizado."
  );

  // 6. Protocolo.

  afirmar(

    health.recursos.protocoloSincronizacao ===

      "ARCO-SYNC-V1.3",

    "Protocolo informado no Health Check."
  );

  // 7. Recursos de segurança.

  afirmar(

    health.recursos.aprovacaoServidor &&

    health.recursos.assinaturaHmac &&

    health.recursos.controleNonce,

    "Recursos de segurança identificados."
  );

  // 8. Status.

  const status = chamarSincronizacao({

    acao: "status"
  });

  afirmar(

    status.sucesso &&

    status.versao === "1.3" &&

    !status.escritaHabilitada,

    "Status V1.3 consultado corretamente."
  );

  // 9. Histórico.

  const historico = chamarSincronizacao({

    acao: "historico",

    limite: 5
  });

  afirmar(

    historico.sucesso &&

    historico.versao === "1.3" &&

    Array.isArray(historico.historico),

    "Histórico consultado corretamente."
  );

  // 10. Chave principal ausente.

  const semChave = chamarAPI({

    comando: "/sincronizacao",

    acao: "status"
  });

  afirmar(

    !semChave.sucesso &&

    semChave.codigoErro ===
      "ACESSO_NAO_AUTORIZADO",

    "Chave principal ausente rejeitada."
  );

  // 11. Chave de sincronização ausente.

  const semChaveSync = chamarAPI({

    apiKey: chavePrincipal,

    comando: "/sincronizacao",

    acao: "status"
  });

  afirmar(

    !semChaveSync.sucesso &&

    semChaveSync.codigoErro ===
      "SINCRONIZACAO_NAO_AUTORIZADA",

    "Chave de sincronização ausente rejeitada."
  );

  // 12. Ação inválida.

  rejeitar(

    { acao: "invalida" },

    "ACAO_INVALIDA",

    "Ação inválida rejeitada."
  );

  // 13. Fonte inválida.

  rejeitar(

    {

      ...base,

      fonte: "Desconhecida"
    },

    "FONTE_NAO_AUTORIZADA",

    "Fonte desconhecida rejeitada."
  );

  // 14. Parâmetro de falha.

  rejeitar(

    {

      ...base,

      falhaTeste: false
    },

    "PARAMETRO_PROIBIDO",

    "Parâmetro falhaTeste rejeitado."
  );

  // 15. Parâmetro de teste controlado.

  rejeitar(

    {

      ...base,

      testeControlado: false
    },

    "PARAMETRO_PROIBIDO",

    "Parâmetro testeControlado rejeitado."
  );

  // 16. Envio indevido de segredo.

  rejeitar(

    {

      ...base,

      segredoHmac: "valor-ficticio"
    },

    "PARAMETRO_PROIBIDO",

    "Envio de segredo HMAC rejeitado."
  );

  // 17. Assinatura ausente.

  rejeitar(

    base,

    "ASSINATURA_AUSENTE",

    "Simulação sem assinatura rejeitada."
  );

  // 18. Assinatura inválida.

  rejeitar(

    {

      ...base,

      timestamp: Date.now(),

      nonce: Utilities.getUuid(),

      assinatura: "assinatura-invalida"
    },

    "ASSINATURA_INVALIDA",

    "Assinatura inválida rejeitada."
  );

  // 19. Timestamp expirado.

  rejeitar(

    {

      ...base,

      timestamp: Date.now() -

        CONFIG_APROVACAO_SINCRONIZACAO
          .validadeRequisicaoMs - 1000,

      nonce: Utilities.getUuid(),

      assinatura: "0".repeat(64)
    },

    "REQUISICAO_EXPIRADA",

    "Requisição expirada rejeitada."
  );

  // 20. Timestamp futuro.

  rejeitar(

    {

      ...base,

      timestamp: Date.now() +

        CONFIG_APROVACAO_SINCRONIZACAO
          .toleranciaFuturoMs + 1000,

      nonce: Utilities.getUuid(),

      assinatura: "0".repeat(64)
    },

    "TIMESTAMP_FUTURO",

    "Requisição futura rejeitada."
  );

  // 21. Nonce inválido.

  rejeitar(

    {

      ...base,

      timestamp: Date.now(),

      nonce: "nonce-invalido",

      assinatura: "0".repeat(64)
    },

    "NONCE_INVALIDO",

    "Nonce inválido rejeitado."
  );

  // 22. Simulação fictícia com aprovação.

  rejeitar(

    {

      ...base,

      fonte: "Simulacao",

      idAprovacao: Utilities.getUuid()
    },

    "PARAMETRO_PROIBIDO",

    "Simulação fictícia com aprovação rejeitada."
  );

  // 23. Execução fictícia.

  rejeitar(

    {

      ...base,

      acao: "executar",

      fonte: "Simulacao"
    },

    "FONTE_NAO_AUTORIZADA",

    "Execução de dados fictícios rejeitada."
  );

  // 24. Execução bloqueada.

  rejeitar(

    {

      ...base,

      acao: "executar"
    },

    "ESCRITA_NAO_AUTORIZADA",

    "Execução efetiva bloqueada."
  );

  // ======================================
  // VALIDAR ENCAMINHAMENTO DOS CAMPOS
  // ======================================

  const camposFicticios = {

    ...base,

    assinatura: "0".repeat(64),

    timestamp: Date.now(),

    nonce: Utilities.getUuid(),

    idAprovacao: Utilities.getUuid(),

    apiKey: "chave-ficticia",

    sincronizacaoApiKey: "outra-chave-ficticia",

    campoDesconhecido: "ignorar"
  };

  const solicitacao =
    construirSolicitacaoSincronizacaoAPI(
      camposFicticios
    );

  // 25. Assinatura.

  afirmar(

    solicitacao.assinatura ===
      camposFicticios.assinatura,

    "Assinatura encaminhada corretamente."
  );

  // 26. Timestamp.

  afirmar(

    solicitacao.timestamp ===
      camposFicticios.timestamp,

    "Timestamp encaminhado corretamente."
  );

  // 27. Nonce.

  afirmar(

    solicitacao.nonce ===
      camposFicticios.nonce,

    "Nonce encaminhado corretamente."
  );

  // 28. Aprovação.

  afirmar(

    solicitacao.idAprovacao ===
      camposFicticios.idAprovacao,

    "Identificador de aprovação encaminhado."
  );

  // 29. Campos não autorizados.

  afirmar(

    !Object.prototype.hasOwnProperty.call(
      solicitacao,
      "apiKey"
    ) &&

    !Object.prototype.hasOwnProperty.call(
      solicitacao,
      "sincronizacaoApiKey"
    ) &&

    !Object.prototype.hasOwnProperty.call(
      solicitacao,
      "campoDesconhecido"
    ),

    "Campos não autorizados descartados."
  );

  // 30. Campos ausentes permanecem ausentes.

  const ficticia =
    construirSolicitacaoSincronizacaoAPI({

      ...base,

      fonte: "Simulacao"
    });

  afirmar(

    !Object.prototype.hasOwnProperty.call(
      ficticia,
      "assinatura"
    ) &&

    !Object.prototype.hasOwnProperty.call(
      ficticia,
      "idAprovacao"
    ) &&

    !Object.prototype.hasOwnProperty.call(
      ficticia,
      "timestamp"
    ) &&

    !Object.prototype.hasOwnProperty.call(
      ficticia,
      "nonce"
    ),

    "Campos opcionais ausentes preservados."
  );

  // ======================================
  // VALIDAR API ORIGINAL
  // ======================================

  const resumo = chamarAPI({

    apiKey: chavePrincipal,

    comando: "/performance",

    consulta: "resumo"
  });

  // 31. Resumo.

  afirmar(

    resumo.sucesso &&

    resumo.versao === "2.0",

    "Consulta original de performance preservada."
  );

  // 32. Indicadores.

  afirmar(

    resumo.dados.metaTotal === 604 &&

    resumo.dados.realizadoTotal === 40 &&

    resumo.dados.atingimento === 6.62 &&

    resumo.dados.gap === 564,

    "Indicadores originais preservados."
  );

  // 33. Abas preservadas.

  afirmar(

    hashAbasAntes ===

      gerarHashSincronizacao(
        capturarAbas()
      ),

    "Quatro abas preservadas durante os testes."
  );

  // 34. Propriedades preservadas.

  afirmar(

    hashPropriedadesAntes ===

      gerarHashSincronizacao(
        capturarPropriedades()
      ),

    "Propriedades preservadas durante os testes."
  );

  // 35. Bloqueio final.

  afirmar(

    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",

    "Bloqueio de escrita preservado."
  );

  Logger.log("==============================");

  Logger.log(

    "RESULTADO: " + aprovados + "/35"
  );

  Logger.log(
    "API V1.3 VALIDADA!"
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
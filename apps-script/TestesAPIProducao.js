
// ========================================
// TESTES DA API DE PRODUÇÃO
// VERSÃO 1.0
// SEM ESCRITA NAS ABAS
// ========================================

function testarAPIProducaoV12() {

  Logger.log(
    "===== TESTE DA API DE PRODUÇÃO ====="
  );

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

  function enviarBruto(conteudo) {

    return JSON.parse(
      doPost({
        postData: {
          contents: conteudo
        }
      }).getContent()
    );
  }

  function enviar(dados) {

    return enviarBruto(
      JSON.stringify(dados)
    );
  }

  function erroEsperado(resposta, codigo) {

    return (
      resposta.sucesso === false &&
      resposta.codigoErro === codigo
    );
  }

  const propriedades = PropertiesService
    .getScriptProperties();

  const chave =
    propriedades.getProperty(
      "APPS_SCRIPT_API_KEY"
    );

  const chaveSincronizacao =
    propriedades.getProperty(
      "SINCRONIZACAO_API_KEY"
    );

  afirmar(
    Boolean(chave && chaveSincronizacao),
    "Chaves de autenticação configuradas."
  );

  afirmar(
    CONFIG_SINCRONIZACAO.versao === "1.2",
    "Motor V1.2 identificado."
  );

  afirmar(
    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",
    "Escrita inicialmente bloqueada."
  );

  const planilha =
    obterPlanilhaProducaoSegura();

  const abas =
    verificarEstruturaSincronizacao();

  const snapshotAntes = {};

  Object.keys(abas).forEach(nome => {

    snapshotAntes[nome] = JSON.stringify(
      abas[nome].getDataRange().getValues()
    );
  });

  const autenticacao = {
    apiKey: chave,
    sincronizacaoApiKey: chaveSincronizacao,
    comando: "/sincronizacao"
  };

  // ======================================
  // HEALTH CHECK
  // ======================================

  const health = JSON.parse(
    doGet().getContent()
  );

  afirmar(
    health.sucesso === true &&
    health.versao === "2.0",
    "Health check da API V2.0 funcionando."
  );

  afirmar(
    health.recursos.versaoSincronizacao ===
      "1.2",
    "Versionamento dinâmico confirmado."
  );

  // ======================================
  // VALIDAÇÃO DE REQUISIÇÕES
  // ======================================

  afirmar(
    erroEsperado(
      JSON.parse(doPost().getContent()),
      "REQUISICAO_INVALIDA"
    ),
    "Requisição ausente rejeitada."
  );

  afirmar(
    erroEsperado(
      enviarBruto("{json-invalido"),
      "JSON_INVALIDO"
    ),
    "JSON malformado rejeitado."
  );

  afirmar(
    erroEsperado(
      enviar([]),
      "REQUISICAO_INVALIDA"
    ),
    "Array JSON rejeitado."
  );

  afirmar(
    erroEsperado(
      enviar(null),
      "REQUISICAO_INVALIDA"
    ),
    "JSON nulo rejeitado."
  );

  // ======================================
  // AUTENTICAÇÃO
  // ======================================

  afirmar(
    erroEsperado(
      enviar({
        comando: "/performance"
      }),
      "ACESSO_NAO_AUTORIZADO"
    ),
    "Requisição sem chave rejeitada."
  );

  afirmar(
    erroEsperado(
      enviar({
        apiKey: chave + "-invalida",
        comando: "/performance"
      }),
      "ACESSO_NAO_AUTORIZADO"
    ),
    "Chave principal inválida rejeitada."
  );

  afirmar(
    erroEsperado(
      enviar({
        apiKey: chave,
        comando: "/sincronizacao",
        acao: "status"
      }),
      "SINCRONIZACAO_NAO_AUTORIZADA"
    ),
    "Sincronização sem chave adicional rejeitada."
  );

  afirmar(
    erroEsperado(
      enviar({
        ...autenticacao,
        sincronizacaoApiKey:
          chaveSincronizacao + "-invalida",
        acao: "status"
      }),
      "SINCRONIZACAO_NAO_AUTORIZADA"
    ),
    "Chave de sincronização inválida rejeitada."
  );

  // ======================================
  // COMANDOS E AÇÕES
  // ======================================

  afirmar(
    erroEsperado(
      enviar({
        apiKey: chave,
        comando: "/invalido"
      }),
      "COMANDO_INVALIDO"
    ),
    "Comando inválido rejeitado."
  );

  afirmar(
    erroEsperado(
      enviar({
        ...autenticacao,
        acao: "invalida"
      }),
      "ACAO_INVALIDA"
    ),
    "Ação de sincronização inválida rejeitada."
  );

  // ======================================
  // STATUS E HISTÓRICO
  // ======================================

  const status = enviar({
    ...autenticacao,
    acao: "status"
  });

  afirmar(
    status.sucesso === true &&
    status.versao === "1.2" &&
    status.escritaHabilitada === false,
    "Status autenticado V1.2 validado."
  );

  const historico = enviar({
    ...autenticacao,
    acao: "historico",
    limite: 5
  });

  afirmar(
    historico.sucesso === true &&
    historico.versao === "1.2" &&
    Array.isArray(historico.historico),
    "Histórico autenticado V1.2 validado."
  );

  // ======================================
  // PROTEÇÕES DE PRODUÇÃO
  // ======================================

  afirmar(
    erroEsperado(
      enviar({
        ...autenticacao,
        acao: "executar",
        fonte: "Simulacao"
      }),
      "FONTE_NAO_AUTORIZADA"
    ),
    "Execução de dados simulados rejeitada."
  );

  afirmar(
    erroEsperado(
      enviar({
        ...autenticacao,
        acao: "executar",
        fonte: "Metabase"
      }),
      "ESCRITA_NAO_AUTORIZADA"
    ),
    "Execução com escrita bloqueada rejeitada."
  );

  afirmar(
    erroEsperado(
      enviar({
        ...autenticacao,
        acao: "status",
        falhaTeste: true
      }),
      "PARAMETRO_PROIBIDO"
    ),
    "Parâmetro falhaTeste rejeitado."
  );

  afirmar(
    erroEsperado(
      enviar({
        ...autenticacao,
        acao: "status",
        testeControlado: true
      }),
      "PARAMETRO_PROIBIDO"
    ),
    "Parâmetro testeControlado rejeitado."
  );

  // ======================================
  // CONSULTAS DE PERFORMANCE
  // ======================================

  const resumo = enviar({
    apiKey: chave,
    comando: "/performance",
    consulta: "resumo"
  });

  afirmar(
    resumo.sucesso === true &&
    resumo.versao === "2.0" &&
    resumo.tipo === "resumo",
    "Consulta original de resumo preservada."
  );

  afirmar(
    resumo.dados.metaTotal === 604 &&
    resumo.dados.realizadoTotal === 40 &&
    resumo.dados.atingimento === 6.62 &&
    resumo.dados.gap === 564,
    "Indicadores originais preservados."
  );

  afirmar(
    typeof resumo.resultado === "string" &&
    resumo.resultado.length > 0,
    "Resposta formatada para Slack preservada."
  );

  const regional = enviar({
    apiKey: chave,
    comando: "/performance",
    consulta: "regiao Sul"
  });

  afirmar(
    regional.sucesso === true &&
    regional.tipo === "regiao" &&
    regional.dados.meta === 106 &&
    regional.dados.realizado === 9,
    "Consulta regional preservada."
  );

  const criticos = enviar({
    apiKey: chave,
    comando: "/performance",
    consulta: "criticos"
  });

  afirmar(
    criticos.sucesso === true &&
    criticos.dados.totalRegioesCriticas === 5,
    "Consulta de regiões críticas preservada."
  );

  // ======================================
  // INTEGRIDADE DAS ABAS
  // ======================================

  Object.keys(abas).forEach(nome => {

    afirmar(
      JSON.stringify(
        abas[nome].getDataRange().getValues()
      ) === snapshotAntes[nome],
      "Aba integralmente preservada: " +
        abas[nome].getName()
    );
  });

  afirmar(
    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",
    "Escrita permanece bloqueada."
  );

  Logger.log(
    "PLANILHA: " + planilha.getName()
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/31"
  );

  Logger.log(
    "TESTE DA API CONCLUÍDO SEM ESCRITA!"
  );
}

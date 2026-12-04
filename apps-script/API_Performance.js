// ========================================
// API PERFORMANCE ARCO
// VERSÃO DA API: 2.0
// COMPATÍVEL COM MOTOR V1.3
// ========================================

const CONFIG_API_PERFORMANCE = Object.freeze({

  versao: "2.0",

  versaoMotor: "1.3",

  protocoloSincronizacao: "ARCO-SYNC-V1.3"
});


// ========================================
// GERAR RESPOSTA JSON
// ========================================

function gerarRespostaJSONPerformance(resposta) {

  return ContentService
    .createTextOutput(JSON.stringify(resposta))
    .setMimeType(ContentService.MimeType.JSON);
}


// ========================================
// PADRONIZAR RESPOSTAS DE ERRO
// ========================================

function gerarErroAPIPerformance(codigo, mensagem) {

  return gerarRespostaJSONPerformance({

    sucesso: false,

    codigoErro: codigo,

    erro: mensagem
  });
}


// ========================================
// RECEBER REQUISIÇÕES POST
// ========================================

function doPost(e) {

  try {

    if (
      !e ||
      !e.postData ||
      typeof e.postData.contents !== "string" ||
      !e.postData.contents.trim()
    ) {

      return gerarErroAPIPerformance(

        "REQUISICAO_INVALIDA",

        "Requisição inválida."
      );
    }

    // ====================================
    // VALIDAR JSON
    // ====================================

    let dados;

    try {

      dados = JSON.parse(
        e.postData.contents
      );

    } catch (erro) {

      return gerarErroAPIPerformance(

        "JSON_INVALIDO",

        "JSON inválido."
      );
    }

    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {

      return gerarErroAPIPerformance(

        "REQUISICAO_INVALIDA",

        "Requisição inválida."
      );
    }

    // ====================================
    // AUTENTICAÇÃO PRINCIPAL
    // ====================================

    const propriedades =
      PropertiesService.getScriptProperties();

    const chaveEsperada =
      propriedades.getProperty(
        "APPS_SCRIPT_API_KEY"
      );

    if (!chaveEsperada) {

      Logger.log(
        "AUTENTICAÇÃO PRINCIPAL NÃO CONFIGURADA"
      );

      return gerarErroAPIPerformance(

        "ERRO_INTERNO",

        "Erro ao processar a solicitação."
      );
    }

    if (
      typeof dados.apiKey !== "string" ||
      dados.apiKey !== chaveEsperada
    ) {

      Logger.log("ACESSO NÃO AUTORIZADO");

      return gerarErroAPIPerformance(

        "ACESSO_NAO_AUTORIZADO",

        "Acesso não autorizado."
      );
    }

    // ====================================
    // VALIDAR COMANDO
    // ====================================

    if (
      dados.comando !== "/performance" &&
      dados.comando !== "/sincronizacao" &&
      dados.comando !== "/relatorio" &&
      dados.comando !== "/alertas"
    ) {

      return gerarErroAPIPerformance(

        "COMANDO_INVALIDO",

        "Comando inválido."
      );
    }

    // ====================================
    // AUTORIZAÇÃO DE SINCRONIZAÇÃO
    // ====================================

    if (dados.comando === "/sincronizacao") {

      const chaveSincronizacao =
        propriedades.getProperty(
          "SINCRONIZACAO_API_KEY"
        );

      if (
        !chaveSincronizacao ||

        typeof dados.sincronizacaoApiKey !==
          "string" ||

        dados.sincronizacaoApiKey !==
          chaveSincronizacao
      ) {

        Logger.log(
          "SINCRONIZAÇÃO NÃO AUTORIZADA"
        );

        return gerarErroAPIPerformance(

          "SINCRONIZACAO_NAO_AUTORIZADA",

          "Sincronização não autorizada."
        );
      }
    }

    // ====================================
    // VALIDAR AMBIENTE DE PRODUÇÃO
    // ====================================

    try {

      obterPlanilhaProducaoSegura();

    } catch (erro) {

      Logger.log(
        "VALIDAÇÃO DO AMBIENTE REJEITADA"
      );

      return gerarErroAPIPerformance(

        "AMBIENTE_INVALIDO",

        "Ambiente de produção não autorizado."
      );
    }

    // ====================================
    // ROTA DE SINCRONIZAÇÃO
    // ====================================

    if (dados.comando === "/sincronizacao") {

      return gerarRespostaJSONPerformance(

        processarComandoSincronizacao(dados)
      );
    }

    // ====================================
    // ROTA DE RELATÓRIOS
    // ====================================

    if (dados.comando === "/relatorio") {

      return gerarRespostaJSONPerformance(

        processarComandoRelatorio(dados)
      );
    }

    // ====================================
    // ROTA DE ALERTAS PROATIVOS
    // ====================================

    if (dados.comando === "/alertas") {

      return gerarRespostaJSONPerformance(

        processarComandoAlertas(dados)
      );
    }

    // ====================================
    // ROTA ORIGINAL DE PERFORMANCE
    // ====================================

    if (
      dados.consulta !== undefined &&
      typeof dados.consulta !== "string"
    ) {

      return gerarErroAPIPerformance(

        "CONSULTA_INVALIDA",

        "Consulta inválida."
      );
    }

    const consulta = String(

      dados.consulta || "resumo"

    ).trim();

    const dadosConsulta =
      consultarDadosPerformance(consulta);

    if (!dadosConsulta.sucesso) {

      return gerarRespostaJSONPerformance({

        sucesso: false,

        comando: dados.comando,

        consulta: consulta,

        codigoErro: "CONSULTA_INVALIDA",

        erro: dadosConsulta.erro
      });
    }

    const resultado =
      formatarResultadoPerformance(
        dadosConsulta
      );

    const resposta = {

      sucesso: true,

      comando: dados.comando,

      consulta: consulta,

      tipo: dadosConsulta.tipo,

      versao: CONFIG_API_PERFORMANCE.versao,

      dados: dadosConsulta.dados,

      resultado: resultado,

      data: new Date().toISOString()
    };

    Logger.log(
      "CONSULTA REALIZADA: " + consulta
    );

    return gerarRespostaJSONPerformance(
      resposta
    );

  } catch (erro) {

    Logger.log(
      "ERRO INTERNO NA API DE PERFORMANCE"
    );

    return gerarErroAPIPerformance(

      "ERRO_INTERNO",

      "Erro ao processar a solicitação."
    );
  }
}


// ========================================
// GERAR ERRO DE SINCRONIZAÇÃO
// ========================================

function gerarErroSincronizacaoAPI(
  codigo,
  mensagem
) {

  return {

    sucesso: false,

    versao: CONFIG_SINCRONIZACAO.versao,

    codigoErro: codigo,

    erro: mensagem
  };
}


// ========================================
// VERIFICAR COMPATIBILIDADE DO MOTOR
// ========================================

function validarCompatibilidadeSincronizacaoAPI() {

  return (

    CONFIG_SINCRONIZACAO.versao ===

      CONFIG_API_PERFORMANCE.versaoMotor &&

    CONFIG_APROVACAO_SINCRONIZACAO.protocolo ===

      CONFIG_API_PERFORMANCE.protocoloSincronizacao
  );
}


// ========================================
// CONSTRUIR SOLICITAÇÃO AUTORIZADA
// NÃO ENCAMINHA CHAVES DE ACESSO
// ========================================

function construirSolicitacaoSincronizacaoAPI(
  dados
) {

  const solicitacao = {

    modo: dados.acao,

    registros: dados.registros,

    dataExtracao: dados.dataExtracao,

    fonte: dados.fonte
  };

  const camposSeguranca = [

    "assinatura",

    "timestamp",

    "nonce",

    "idAprovacao"
  ];

  camposSeguranca.forEach(campo => {

    if (

      Object.prototype.hasOwnProperty.call(
        dados,
        campo
      )
    ) {

      solicitacao[campo] = dados[campo];
    }
  });

  return solicitacao;
}


// ========================================
// PROCESSAR SINCRONIZAÇÃO V1.3
// ========================================

function processarComandoSincronizacao(dados) {

  if (
    !dados ||
    typeof dados !== "object" ||
    Array.isArray(dados)
  ) {

    return gerarErroSincronizacaoAPI(

      "REQUISICAO_INVALIDA",

      "Solicitação inválida."
    );
  }

  // ======================================
  // REJEITAR PARÂMETROS PROIBIDOS
  // ======================================

  const camposProibidos = [

    "falhaTeste",

    "testeControlado",

    "segredoHmac",

    "hmacSecret",

    "SINCRONIZACAO_HMAC_SECRET"
  ];

  const possuiCampoProibido =
    camposProibidos.some(campo =>

      Object.prototype.hasOwnProperty.call(
        dados,
        campo
      )
    );

  if (possuiCampoProibido) {

    return gerarErroSincronizacaoAPI(

      "PARAMETRO_PROIBIDO",

      "Parâmetros não permitidos."
    );
  }

  // ======================================
  // VALIDAR COMPATIBILIDADE
  // ======================================

  if (
    !validarCompatibilidadeSincronizacaoAPI()
  ) {

    return gerarErroSincronizacaoAPI(

      "VERSAO_INCOMPATIVEL",

      "Motor ou protocolo incompatível."
    );
  }

  switch (dados.acao) {

    case "simular":
    case "executar": {

      // ==================================
      // VALIDAR FONTE
      // ==================================

      if (

        !CONFIG_SINCRONIZACAO.fontes.includes(
          dados.fonte
        )
      ) {

        return gerarErroSincronizacaoAPI(

          "FONTE_NAO_AUTORIZADA",

          "Fonte de dados não autorizada."
        );
      }

      if (
        dados.acao === "executar" &&
        dados.fonte !== "Metabase"
      ) {

        return gerarErroSincronizacaoAPI(

          "FONTE_NAO_AUTORIZADA",

          "Execução de dados simulados proibida."
        );
      }

      // ==================================
      // VALIDAR ESCRITA
      // ==================================

      if (dados.acao === "executar") {

        try {

          validarEscritaAmbienteProducao();

        } catch (erro) {

          return gerarErroSincronizacaoAPI(

            "ESCRITA_NAO_AUTORIZADA",

            "Escrita não autorizada em produção."
          );
        }
      }

      // ==================================
      // CONSTRUIR SOLICITAÇÃO
      // ==================================

      const solicitacao =
        construirSolicitacaoSincronizacaoAPI(
          dados
        );

      // ==================================
      // VALIDAR SIMULAÇÃO FICTÍCIA
      // ==================================

      if (dados.fonte === "Simulacao") {

        const camposSeguranca = [

          "assinatura",

          "timestamp",

          "nonce",

          "idAprovacao"
        ];

        const possuiCredenciais =
          camposSeguranca.some(campo =>

            Object.prototype.hasOwnProperty.call(
              solicitacao,
              campo
            )
          );

        if (possuiCredenciais) {

          return gerarErroSincronizacaoAPI(

            "PARAMETRO_PROIBIDO",

            "Simulação fictícia não aceita aprovação."
          );
        }

      } else {

        // ================================
        // PRÉ-VALIDAR ASSINATURA
        // SEM CONSUMIR NONCE
        // ================================

        try {

          validarAssinaturaSincronizacao(
            solicitacao
          );

        } catch (erro) {

          return gerarErroSincronizacaoAPI(

            erro.codigoErro ||
              "REQUISICAO_ASSINADA_INVALIDA",

            erro.message ||
              "Solicitação assinada inválida."
          );
        }
      }

      // ==================================
      // ENCAMINHAR AO MOTOR
      // ==================================

      // O motor revalida a assinatura,
      // consome o nonce e controla a
      // aprovação dentro do ScriptLock.

      return executarSincronizacaoPerformance(
        solicitacao
      );
    }

    // ====================================
    // CONSULTAR STATUS
    // ====================================

    case "status":

      return consultarStatusSincronizacao();

    // ====================================
    // CONSULTAR HISTÓRICO
    // ====================================

    case "historico":

      return {

        sucesso: true,

        versao: CONFIG_SINCRONIZACAO.versao,

        historico:
          consultarHistoricoSincronizacao(
            dados.limite
          )
      };

    default:

      return gerarErroSincronizacaoAPI(

        "ACAO_INVALIDA",

        "Ação de sincronização inválida."
      );
  }
}


// ========================================
// TESTAR API ORIGINAL
// ========================================

function testarAPI() {

  const chave = PropertiesService

    .getScriptProperties()

    .getProperty("APPS_SCRIPT_API_KEY");

  if (!chave) {

    throw new Error(
      "Chave principal não configurada."
    );
  }

  const testes = [

    {

      nome: "SEM CHAVE",

      dados: {

        comando: "/performance",

        consulta: "resumo"
      },

      esperado: false
    },

    {

      nome: "CHAVE INVÁLIDA",

      dados: {

        apiKey: chave + "-invalida",

        comando: "/performance",

        consulta: "resumo"
      },

      esperado: false
    },

    {

      nome: "RESUMO",

      dados: {

        apiKey: chave,

        comando: "/performance",

        consulta: "resumo"
      },

      esperado: true
    },

    {

      nome: "REGIÃO SUL",

      dados: {

        apiKey: chave,

        comando: "/performance",

        consulta: "regiao Sul"
      },

      esperado: true
    },

    {

      nome: "CRÍTICOS",

      dados: {

        apiKey: chave,

        comando: "/performance",

        consulta: "criticos"
      },

      esperado: true
    },

    {

      nome: "REGIÃO INEXISTENTE",

      dados: {

        apiKey: chave,

        comando: "/performance",

        consulta: "regiao Inexistente"
      },

      esperado: false
    },

    {

      nome: "COMANDO INVÁLIDO",

      dados: {

        apiKey: chave,

        comando: "/invalido",

        consulta: "resumo"
      },

      esperado: false
    }
  ];

  let aprovados = 0;

  testes.forEach(teste => {

    const resposta = JSON.parse(

      doPost({

        postData: {

          contents: JSON.stringify(
            teste.dados
          )
        }

      }).getContent()
    );

    const aprovado =

      resposta.sucesso === teste.esperado &&

      (

        !teste.esperado ||

        resposta.versao ===
          CONFIG_API_PERFORMANCE.versao
      );

    if (aprovado) {

      aprovados++;
    }

    Logger.log(

      (aprovado ? "APROVADO: " : "REPROVADO: ") +

      teste.nome
    );
  });

  Logger.log(

    "RESULTADO API: " +

    aprovados + "/" + testes.length
  );

  if (aprovados !== testes.length) {

    throw new Error(
      "Falha nos testes da API."
    );
  }
}


// ========================================
// HEALTH CHECK
// NÃO REPRESENTA READINESS COMPLETO
// ========================================

function doGet(e) {

  return gerarRespostaJSONPerformance({

    sucesso: true,

    mensagem: "API Performance Arco online!",

    status: "operacional",

    tipoVerificacao: "liveness",

    versao: CONFIG_API_PERFORMANCE.versao,

    recursos: {

      consultas: true,

      sincronizacao: true,

      versaoSincronizacao:
        CONFIG_SINCRONIZACAO.versao,

      protocoloSincronizacao:
        CONFIG_APROVACAO_SINCRONIZACAO.protocolo,

      aprovacaoServidor: true,

      assinaturaHmac: true,

      controleNonce: true
    },

    data: new Date().toISOString()
  });
}
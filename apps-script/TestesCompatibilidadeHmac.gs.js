// ========================================
// COMPATIBILIDADE HMAC ENTRE PLATAFORMAS
// VERSÃO 1.0
// SOMENTE DADOS E CREDENCIAIS FICTÍCIOS
// ========================================

function testarCompatibilidadeHmacAppsScript() {

  Logger.log(
    "===== COMPATIBILIDADE HMAC - APPS SCRIPT ====="
  );

  const segredoFicticio = "a".repeat(64);

  const solicitacao = {

    modo: "simular",

    fonte: "Metabase",

    registros: [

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
    ],

    dataExtracao: "2026-12-02T12:00:00.000Z",

    timestamp: 1796212800000,

    nonce: "11111111-1111-4111-8111-111111111111",

    idAprovacao: ""
  };

  const mensagem =
    construirMensagemSincronizacao(
      solicitacao
    );

  const assinatura =
    gerarHmacSincronizacao(
      mensagem,
      segredoFicticio
    );

  const hashMensagem =
    gerarHashSincronizacao(mensagem);

  const solicitacaoExecucao = {

    ...solicitacao,

    modo: "executar",

    nonce: "22222222-2222-4222-8222-222222222222",

    idAprovacao:
      "33333333-3333-4333-8333-333333333333"
  };

  const mensagemExecucao =
    construirMensagemSincronizacao(
      solicitacaoExecucao
    );

  const assinaturaExecucao =
    gerarHmacSincronizacao(
      mensagemExecucao,
      segredoFicticio
    );

  const resultado = {

    protocolo:
      CONFIG_APROVACAO_SINCRONIZACAO.protocolo,

    mensagemSimulacao: mensagem,

    hashMensagem: hashMensagem,

    assinaturaSimulacao: assinatura,

    mensagemExecucao: mensagemExecucao,

    assinaturaExecucao: assinaturaExecucao
  };

  Logger.log(
    JSON.stringify(resultado, null, 2)
  );

  Logger.log("==============================");

  Logger.log(
    "VETORES DE COMPATIBILIDADE GERADOS!"
  );

  Logger.log(
    "SOMENTE CREDENCIAL FICTÍCIA UTILIZADA!"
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

  return resultado;
}
// ========================================
// VALIDAÇÃO DE SEGURANÇA DAS RESPOSTAS
// VERSÃO 1.0
// COMPATÍVEL COM ARCO-SYNC-V1.3
// ========================================

const CONFIG_VALIDACAO = Object.freeze({
  versao: "1.0",
  versaoMotor: "1.3",
  protocolo: "ARCO-SYNC-V1.3",
  validadeAprovacaoMs: 15 * 60 * 1000
});

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function exigir(condicao, mensagem) {
  if (!condicao) {
    const erro = new Error(mensagem);

    erro.codigoErro =
      "RESPOSTA_SEGURANCA_INCONSISTENTE";

    throw erro;
  }
}

function objetoValido(valor) {
  return (
    valor !== null &&
    typeof valor === "object" &&
    !Array.isArray(valor)
  );
}

function validarUuid(valor) {
  return (
    typeof valor === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
      .test(valor)
  );
}

// ========================================
// VALIDAR STATUS DE SEGURANÇA
// ========================================

function validarStatusSeguranca(dados) {
  exigir(
    objetoValido(dados) &&
    dados.sucesso === true,
    "Resposta de status inválida."
  );

  exigir(
    dados.versao ===
      CONFIG_VALIDACAO.versaoMotor,
    "Versão do motor incompatível."
  );

  exigir(
    typeof dados.escritaHabilitada === "boolean",
    "Estado de escrita inválido."
  );

  exigir(
    objetoValido(dados.seguranca),
    "Informações de segurança ausentes."
  );

  const seguranca = dados.seguranca;

  exigir(
    seguranca.versaoProtocolo ===
      CONFIG_VALIDACAO.protocolo,
    "Protocolo de segurança incompatível."
  );

  exigir(
    seguranca.hmacConfigurado === true,
    "HMAC não configurado no servidor."
  );

  exigir(
    seguranca.aprovacaoObrigatoria === true,
    "Servidor não exige aprovação."
  );

  exigir(
    seguranca.nonceObrigatorio === true,
    "Servidor não exige nonce."
  );

  exigir(
    seguranca.validadeAprovacaoMs ===
      CONFIG_VALIDACAO.validadeAprovacaoMs,
    "Validade da aprovação incompatível."
  );

  return true;
}

// ========================================
// VALIDAR AUTENTICAÇÃO DA RESPOSTA
// ========================================

function validarAutenticacaoResposta(
  dados,
  fonte
) {
  exigir(
    ["Metabase", "Simulacao"].includes(fonte),
    "Fonte de segurança inválida."
  );

  const autenticacaoEsperada =
    fonte === "Metabase";

  exigir(
    dados.autenticada === autenticacaoEsperada,
    "Confirmação de autenticação incompatível."
  );

  exigir(
    dados.nonceConsumido === autenticacaoEsperada,
    "Confirmação de consumo do nonce incompatível."
  );

  return true;
}

// ========================================
// VALIDAR AUSÊNCIA DE FALHAS
// ========================================

function validarConclusaoNormal(dados) {
  exigir(
    dados.historicoRegistrado === true,
    "Auditoria não confirmada."
  );

  exigir(
    dados.codigoErro === null,
    "Conclusão normal contém código de erro."
  );

  exigir(
    dados.bloqueioEmergencial === null,
    "Bloqueio emergencial inesperado."
  );

  return true;
}

// ========================================
// VALIDAR SEGURANÇA DA SIMULAÇÃO
// ========================================

function validarSegurancaSimulacao(
  dados,
  payload
) {
  exigir(
    dados.sucesso === true &&
    dados.modo === "simular" &&
    dados.status === "SIMULADO" &&
    dados.fonte === payload.fonte,
    "Resposta de simulação incompatível."
  );

  validarAutenticacaoResposta(
    dados,
    payload.fonte
  );

  validarConclusaoNormal(dados);

  exigir(
    dados.aprovacaoConsumida === false,
    "Simulação não pode consumir aprovação."
  );

  exigir(
    dados.idAprovacaoConsumida === null,
    "Simulação contém aprovação consumida."
  );

  exigir(
    dados.registrosAtualizados === 0,
    "Simulação informou atualização efetiva."
  );

  if (payload.fonte === "Metabase") {
    exigir(
      objetoValido(dados.aprovacao),
      "Aprovação do servidor ausente."
    );

    exigir(
      validarUuid(dados.aprovacao.idAprovacao),
      "Identificador de aprovação inválido."
    );

    exigir(
      validarUuid(dados.idSincronizacao) &&
      dados.aprovacao.idSincronizacao ===
        dados.idSincronizacao,
      "Vínculo da aprovação incompatível."
    );

  } else {
    exigir(
      dados.aprovacao === null,
      "Simulação fictícia não pode gerar aprovação."
    );
  }

  return {
    valida: true,
    classificacao: "SIMULACAO_VALIDADA",
    requerVerificacaoManual: false
  };
}

// ========================================
// VALIDAR SEGURANÇA DA EXECUÇÃO
// ========================================

function validarSegurancaExecucao(
  dados,
  payload
) {
  exigir(
    dados.sucesso === true &&
    dados.modo === "executar" &&
    dados.fonte === "Metabase" &&
    payload.fonte === "Metabase",
    "Resposta de execução incompatível."
  );

  exigir(
    ["SUCESSO", "SEM_ALTERACOES"].includes(
      dados.status
    ),
    "Status de execução incompatível."
  );

  validarAutenticacaoResposta(
    dados,
    "Metabase"
  );

  exigir(
    dados.aprovacao === null,
    "Execução não pode emitir nova aprovação."
  );

  exigir(
    dados.aprovacaoConsumida === true,
    "Consumo da aprovação não confirmado."
  );

  exigir(
    validarUuid(payload.idAprovacao),
    "Aprovação enviada inválida."
  );

  exigir(
    dados.idAprovacaoConsumida ===
      payload.idAprovacao,
    "Aprovação consumida diverge da enviada."
  );

  // ======================================
  // CENÁRIO 1: CONCLUSÃO NORMAL
  // ======================================

  if (dados.historicoRegistrado === true) {
    validarConclusaoNormal(dados);

    return {
      valida: true,
      classificacao: "EXECUCAO_VALIDADA",
      requerVerificacaoManual: false
    };
  }

  // ======================================
  // CENÁRIO 2: FALHA DE AUDITORIA
  // ======================================

  exigir(
    dados.historicoRegistrado === false,
    "Estado de auditoria inválido."
  );

  exigir(
    dados.codigoErro === "FALHA_AUDITORIA",
    "Falha de auditoria incompatível."
  );

  exigir(
    typeof dados.bloqueioEmergencial === "boolean",
    "Estado do bloqueio emergencial inválido."
  );

  return {
    valida: true,

    classificacao:
      "EXECUCAO_COM_FALHA_AUDITORIA",

    requerVerificacaoManual: true,

    bloqueioEmergencial:
      dados.bloqueioEmergencial
  };
}

// ========================================
// VALIDADOR PRINCIPAL
// ========================================

function validarSegurancaResposta(
  acao,
  dados,
  payload = {}
) {
  exigir(
    ["status", "historico", "simular", "executar"]
      .includes(acao),
    "Ação de validação inválida."
  );

  exigir(
    objetoValido(dados) &&
    typeof dados.sucesso === "boolean",
    "Resposta de segurança inválida."
  );

  // Respostas de falha não representam
  // autorizações nem conclusões válidas.

  if (dados.sucesso === false) {
    return {
      valida: false,
      classificacao: "OPERACAO_NAO_CONFIRMADA",

      requerVerificacaoManual:
        acao === "executar"
    };
  }

  exigir(
    dados.versao ===
      CONFIG_VALIDACAO.versaoMotor,
    "Versão remota incompatível."
  );

  switch (acao) {
    case "status":
      validarStatusSeguranca(dados);

      return {
        valida: true,
        classificacao: "STATUS_VALIDADO",
        requerVerificacaoManual: false
      };

    case "historico":
      exigir(
        Array.isArray(dados.historico),
        "Histórico inválido."
      );

      return {
        valida: true,
        classificacao: "HISTORICO_VALIDADO",
        requerVerificacaoManual: false
      };

    case "simular":
      return validarSegurancaSimulacao(
        dados,
        payload
      );

    case "executar":
      return validarSegurancaExecucao(
        dados,
        payload
      );
  }
}

// ========================================
// EXPORTAÇÕES
// ========================================

module.exports = {
  CONFIG_VALIDACAO,
  validarStatusSeguranca,
  validarAutenticacaoResposta,
  validarConclusaoNormal,
  validarSegurancaSimulacao,
  validarSegurancaExecucao,
  validarSegurancaResposta
};
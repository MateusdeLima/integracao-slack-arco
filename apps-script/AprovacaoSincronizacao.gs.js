// ========================================
// APROVAÇÃO SEGURA DE SINCRONIZAÇÃO
// VERSÃO 1.0
// MOTOR PREVISTO: V1.3
// ========================================

const CONFIG_APROVACAO_SINCRONIZACAO =
  Object.freeze({

    versao: "1.0",

    protocolo: "ARCO-SYNC-V1.3",

    propriedadeSegredo:
      "SINCRONIZACAO_HMAC_SECRET",

    prefixoAprovacao:
      "SYNC_APROVACAO_",

    prefixoNonce:
      "SYNC_NONCE_",

    validadeAprovacaoMs:
      15 * 60 * 1000,

    validadeRequisicaoMs:
      5 * 60 * 1000,

    validadeExtracaoMs:
      15 * 60 * 1000,

    toleranciaFuturoMs:
      30 * 1000,

    maximoRegistrosSeguranca: 200
  });


// ========================================
// GERAR ERRO PADRONIZADO
// ========================================

function erroAprovacaoSincronizacao(
  codigo,
  mensagem
) {

  const erro = new Error(mensagem);

  erro.codigoErro = codigo;

  return erro;
}


// ========================================
// CONVERTER BYTES PARA HEXADECIMAL
// ========================================

function bytesParaHexSincronizacao(bytes) {

  return bytes.map(byte => {

    return (
      "0" + (byte & 255).toString(16)
    ).slice(-2);

  }).join("");
}


// ========================================
// GERAR HASH SHA-256
// ========================================

function gerarHashSincronizacao(valor) {

  const texto = JSON.stringify(valor);

  if (typeof texto !== "string") {

    throw new Error(
      "Valor inválido para geração de hash."
    );
  }

  const bytes = Utilities.computeDigest(

    Utilities.DigestAlgorithm.SHA_256,

    texto,

    Utilities.Charset.UTF_8
  );

  return bytesParaHexSincronizacao(bytes);
}


// ========================================
// GERAR HMAC-SHA256
// ========================================

function gerarHmacSincronizacao(
  mensagem,
  segredo
) {

  if (
    typeof mensagem !== "string" ||
    typeof segredo !== "string" ||
    !segredo
  ) {

    throw new Error(
      "Parâmetros de assinatura inválidos."
    );
  }

  const bytes =
    Utilities.computeHmacSha256Signature(

      mensagem,

      segredo,

      Utilities.Charset.UTF_8
    );

  return bytesParaHexSincronizacao(bytes);
}


// ========================================
// COMPARAR ASSINATURAS
// ========================================

function compararAssinaturasSincronizacao(
  assinaturaA,
  assinaturaB
) {

  const formato = /^[a-f0-9]{64}$/;

  if (
    typeof assinaturaA !== "string" ||
    typeof assinaturaB !== "string" ||
    !formato.test(assinaturaA) ||
    !formato.test(assinaturaB)
  ) {

    return false;
  }

  let diferenca = 0;

  for (let i = 0; i < 64; i++) {

    diferenca |=

      assinaturaA.charCodeAt(i) ^

      assinaturaB.charCodeAt(i);
  }

  return diferenca === 0;
}


// ========================================
// OBTER SEGREDO CONFIGURADO
// ========================================

function obterSegredoHmacSincronizacao() {

  const propriedades =
    PropertiesService.getScriptProperties();

  const segredo = propriedades.getProperty(

    CONFIG_APROVACAO_SINCRONIZACAO
      .propriedadeSegredo
  );

  if (
    typeof segredo !== "string" ||
    !/^[a-f0-9]{64}$/.test(segredo)
  ) {

    throw erroAprovacaoSincronizacao(

      "SEGURANCA_NAO_CONFIGURADA",

      "Configuração de assinatura inválida."
    );
  }

  return segredo;
}


// ========================================
// NORMALIZAR REGISTROS PARA ASSINATURA
// ========================================

function normalizarRegistrosAprovacao(
  registros
) {

  const validados =
    validarRegistrosSincronizacao(registros);

  return validados.map(r => ({

    regiao: r.regiao,

    meta: r.meta,

    realizado: r.realizado

  })).sort((a, b) => {

    if (a.regiao < b.regiao) return -1;

    if (a.regiao > b.regiao) return 1;

    return 0;
  });
}


// ========================================
// VALIDAR IDENTIFICADOR UUID
// ========================================

function validarUuidSincronizacao(valor) {

  return (

    typeof valor === "string" &&

    /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/
      .test(valor)
  );
}


// ========================================
// VALIDAR TIMESTAMP
// ========================================

function validarTimestampSincronizacao(
  timestamp,
  agora
) {

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  if (
    !Number.isSafeInteger(timestamp) ||
    timestamp <= 0
  ) {

    throw erroAprovacaoSincronizacao(

      "TIMESTAMP_INVALIDO",

      "Timestamp inválido."
    );
  }

  if (
    timestamp >
    agora + config.toleranciaFuturoMs
  ) {

    throw erroAprovacaoSincronizacao(

      "TIMESTAMP_FUTURO",

      "Timestamp acima da tolerância."
    );
  }

  if (
    agora - timestamp >
    config.validadeRequisicaoMs
  ) {

    throw erroAprovacaoSincronizacao(

      "REQUISICAO_EXPIRADA",

      "Requisição fora da validade."
    );
  }

  return true;
}


// ========================================
// VALIDAR DATA DE EXTRAÇÃO
// ========================================

function validarDataExtracaoAprovacao(
  dataExtracao,
  agora
) {

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  if (
    typeof dataExtracao !== "string" ||
    !Number.isFinite(Date.parse(dataExtracao))
  ) {

    throw erroAprovacaoSincronizacao(

      "DATA_EXTRACAO_INVALIDA",

      "Data de extração inválida."
    );
  }

  const data = Date.parse(dataExtracao);

  if (
    data > agora + config.toleranciaFuturoMs ||
    agora - data > config.validadeExtracaoMs
  ) {

    throw erroAprovacaoSincronizacao(

      "EXTRACAO_FORA_DA_VALIDADE",

      "Extração fora da validade."
    );
  }

  return new Date(data).toISOString();
}


// ========================================
// CONSTRUIR MENSAGEM CANÔNICA
// ========================================

function construirMensagemSincronizacao(
  solicitacao
) {

  if (
    !solicitacao ||
    typeof solicitacao !== "object"
  ) {

    throw new Error(
      "Solicitação inválida."
    );
  }

  const modo = solicitacao.modo;

  if (
    modo !== "simular" &&
    modo !== "executar"
  ) {

    throw new Error(
      "Modo de assinatura inválido."
    );
  }

  if (solicitacao.fonte !== "Metabase") {

    throw new Error(
      "Fonte não autorizada para assinatura."
    );
  }

  if (
    !validarUuidSincronizacao(
      solicitacao.nonce
    )
  ) {

    throw erroAprovacaoSincronizacao(

      "NONCE_INVALIDO",

      "Identificador da requisição inválido."
    );
  }

  const idAprovacao =
    solicitacao.idAprovacao === undefined
      ? ""
      : solicitacao.idAprovacao;

  if (
    modo === "simular" &&
    idAprovacao !== ""
  ) {

    throw new Error(
      "Simulação não deve consumir aprovação."
    );
  }

  if (
    modo === "executar" &&
    !validarUuidSincronizacao(idAprovacao)
  ) {

    throw erroAprovacaoSincronizacao(

      "APROVACAO_AUSENTE",

      "Aprovação válida obrigatória."
    );
  }

  const registros =
    normalizarRegistrosAprovacao(
      solicitacao.registros
    );

  return JSON.stringify({

    protocolo:
      CONFIG_APROVACAO_SINCRONIZACAO
        .protocolo,

    modo: modo,

    fonte: solicitacao.fonte,

    registros: registros,

    dataExtracao: solicitacao.dataExtracao,

    timestamp: solicitacao.timestamp,

    nonce: solicitacao.nonce,

    idAprovacao: idAprovacao
  });
}


// ========================================
// VALIDAR ASSINATURA DA SOLICITAÇÃO
// NÃO CONSOME NONCE
// ========================================

function validarAssinaturaSincronizacao(
  solicitacao
) {

  const agora = Date.now();

  if (
    !solicitacao ||
    typeof solicitacao.assinatura !== "string" ||
    !solicitacao.assinatura
  ) {

    throw erroAprovacaoSincronizacao(

      "ASSINATURA_AUSENTE",

      "Assinatura obrigatória."
    );
  }

  validarTimestampSincronizacao(

    solicitacao.timestamp,

    agora
  );

  validarDataExtracaoAprovacao(

    solicitacao.dataExtracao,

    agora
  );

  const mensagem =
    construirMensagemSincronizacao(
      solicitacao
    );

  const segredo =
    obterSegredoHmacSincronizacao();

  const esperada =
    gerarHmacSincronizacao(

      mensagem,

      segredo
    );

  if (
    !compararAssinaturasSincronizacao(

      solicitacao.assinatura,

      esperada
    )
  ) {

    throw erroAprovacaoSincronizacao(

      "ASSINATURA_INVALIDA",

      "Assinatura não reconhecida."
    );
  }

  return true;
}


// ========================================
// VALIDAR LOCK DO MOTOR
// ========================================

function exigirLockAprovacao(lock) {

  if (
    !lock ||
    typeof lock.hasLock !== "function" ||
    !lock.hasLock()
  ) {

    throw new Error(
      "Lock obrigatório para operação de segurança."
    );
  }
}


// ========================================
// LIMPAR REGISTROS EXPIRADOS
// EXECUTAR SOMENTE DENTRO DO SCRIPT LOCK
// ========================================

function limparRegistrosAprovacao(lock) {

  exigirLockAprovacao(lock);

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  const propriedades =
    PropertiesService.getScriptProperties();

  const registros =
    propriedades.getProperties();

  const agora = Date.now();

  let ativos = 0;

  Object.keys(registros).forEach(chave => {

    if (
      !chave.startsWith(config.prefixoAprovacao) &&
      !chave.startsWith(config.prefixoNonce)
    ) {

      return;
    }

    let registro;

    try {

      registro = JSON.parse(registros[chave]);

    } catch (erro) {

      throw new Error(
        "Registro de segurança corrompido."
      );
    }

    if (
      !registro ||
      !Number.isSafeInteger(registro.expiraEm)
    ) {

      throw new Error(
        "Validade de segurança inválida."
      );
    }

    if (registro.expiraEm <= agora) {

      propriedades.deleteProperty(chave);

    } else {

      ativos++;
    }
  });

  return ativos;
}


// ========================================
// CONSUMIR NONCE
// EXECUTAR SOMENTE DENTRO DO SCRIPT LOCK
// ========================================

function consumirNonceSincronizacao(
  solicitacao,
  lock
) {

  exigirLockAprovacao(lock);

  // Revalidar assinatura e validade dentro do lock.

  validarAssinaturaSincronizacao(solicitacao);

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  const ativos =
    limparRegistrosAprovacao(lock);

  const propriedades =
    PropertiesService.getScriptProperties();

  const chave =
    config.prefixoNonce + solicitacao.nonce;

  if (propriedades.getProperty(chave)) {

    throw erroAprovacaoSincronizacao(

      "REQUISICAO_REPETIDA",

      "Requisição já utilizada."
    );
  }

  if (
    ativos >= config.maximoRegistrosSeguranca
  ) {

    throw erroAprovacaoSincronizacao(

      "LIMITE_SEGURANCA",

      "Limite de registros de segurança atingido."
    );
  }

  const registro = JSON.stringify({

    expiraEm:

      solicitacao.timestamp +

      config.validadeRequisicaoMs +

      1000
  });

  propriedades.setProperty(chave, registro);

  if (
    propriedades.getProperty(chave) !== registro
  ) {

    throw new Error(
      "Consumo do nonce não confirmado."
    );
  }

  return true;
}


// ========================================
// EMITIR APROVAÇÃO
// SOMENTE APÓS SIMULAÇÃO AUTENTICADA
// E HISTÓRICO CONFIRMADO
// ========================================

function emitirAprovacaoSincronizacao(
  solicitacao,
  valoresOriginais,
  idSincronizacao,
  lock
) {

  exigirLockAprovacao(lock);

  obterPlanilhaProducaoSegura();

  validarAssinaturaSincronizacao(solicitacao);

  if (
    solicitacao.modo !== "simular" ||
    solicitacao.fonte !== "Metabase" ||
    !validarUuidSincronizacao(idSincronizacao)
  ) {

    throw new Error(
      "Simulação inválida para aprovação."
    );
  }

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  const ativos =
    limparRegistrosAprovacao(lock);

  if (
    ativos >= config.maximoRegistrosSeguranca
  ) {

    throw new Error(
      "Limite de aprovações atingido."
    );
  }

  const agora = Date.now();

  const id = Utilities.getUuid();

  const registros =
    normalizarRegistrosAprovacao(
      solicitacao.registros
    );

  const registro = {

    idAprovacao: id,

    idSincronizacao: idSincronizacao,

    fonte: "Metabase",

    hashRegistros:
      gerarHashSincronizacao(registros),

    hashBase:
      gerarHashSincronizacao(valoresOriginais),

    criadaEm: agora,

    expiraEm:
      agora + config.validadeAprovacaoMs,

    consumida: false
  };

  const propriedades =
    PropertiesService.getScriptProperties();

  const chave =
    config.prefixoAprovacao + id;

  const serializado =
    JSON.stringify(registro);

  propriedades.setProperty(

    chave,

    serializado
  );

  if (
    propriedades.getProperty(chave) !== serializado
  ) {

    throw new Error(
      "Persistência da aprovação não confirmada."
    );
  }

  return {

    idAprovacao: id,

    idSincronizacao: idSincronizacao,

    expiraEm:
      new Date(registro.expiraEm).toISOString()
  };
}


// ========================================
// VALIDAR E CONSUMIR APROVAÇÃO
// EXECUTAR ANTES DA ESCRITA
// ========================================

function consumirAprovacaoSincronizacao(
  solicitacao,
  valoresOriginais,
  lock
) {

  exigirLockAprovacao(lock);

  validarEscritaAmbienteProducao();

  validarAssinaturaSincronizacao(solicitacao);

  if (solicitacao.modo !== "executar") {

    throw new Error(
      "Modo inválido para consumo de aprovação."
    );
  }

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  const id = solicitacao.idAprovacao;

  if (!validarUuidSincronizacao(id)) {

    throw erroAprovacaoSincronizacao(

      "APROVACAO_AUSENTE",

      "Identificador de aprovação obrigatório."
    );
  }

  const propriedades =
    PropertiesService.getScriptProperties();

  const chave =
    config.prefixoAprovacao + id;

  const armazenado =
    propriedades.getProperty(chave);

  if (!armazenado) {

    throw erroAprovacaoSincronizacao(

      "APROVACAO_INVALIDA",

      "Aprovação inexistente ou expirada."
    );
  }

  const aprovacao =
    JSON.parse(armazenado);

  if (
    !aprovacao ||
    aprovacao.idAprovacao !== id ||
    aprovacao.fonte !== "Metabase" ||
    !Number.isSafeInteger(aprovacao.expiraEm) ||
    typeof aprovacao.consumida !== "boolean"
  ) {

    throw erroAprovacaoSincronizacao(

      "APROVACAO_INVALIDA",

      "Registro de aprovação inválido."
    );
  }

  if (aprovacao.consumida) {

    throw erroAprovacaoSincronizacao(

      "APROVACAO_CONSUMIDA",

      "Aprovação já utilizada."
    );
  }

  if (Date.now() >= aprovacao.expiraEm) {

    throw erroAprovacaoSincronizacao(

      "APROVACAO_EXPIRADA",

      "Aprovação fora da validade."
    );
  }

  const registros =
    normalizarRegistrosAprovacao(
      solicitacao.registros
    );

  const hashRegistros =
    gerarHashSincronizacao(registros);

  if (
    hashRegistros !== aprovacao.hashRegistros
  ) {

    throw erroAprovacaoSincronizacao(

      "DADOS_DIVERGENTES",

      "Dados diferentes dos aprovados."
    );
  }

  const hashBase =
    gerarHashSincronizacao(valoresOriginais);

  if (hashBase !== aprovacao.hashBase) {

    throw erroAprovacaoSincronizacao(

      "BASE_ALTERADA",

      "Base principal alterada após a simulação."
    );
  }

  // Consumir antes de qualquer escrita.
  // Uma falha posterior exige nova aprovação.

  aprovacao.consumida = true;

  aprovacao.consumidaEm = Date.now();

  const serializado =
    JSON.stringify(aprovacao);

  propriedades.setProperty(

    chave,

    serializado
  );

  if (
    propriedades.getProperty(chave) !== serializado
  ) {

    throw new Error(
      "Consumo da aprovação não confirmado."
    );
  }

  return {

    sucesso: true,

    idAprovacao: id,

    idSincronizacao:
      aprovacao.idSincronizacao
  };
}


// ========================================
// TESTE INICIAL DO MÓDULO
// SOMENTE FUNÇÕES PURAS
// NÃO ALTERA PLANILHAS OU PROPRIEDADES
// ========================================

function testarFundamentosAprovacao() {

  Logger.log(
    "===== FUNDAMENTOS DE APROVAÇÃO ====="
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

  function rejeitar(funcao, codigo, mensagem) {

    let rejeitado = false;

    try {

      funcao();

    } catch (erro) {

      rejeitado = erro.codigoErro === codigo;
    }

    afirmar(rejeitado, mensagem);
  }

  const config =
    CONFIG_APROVACAO_SINCRONIZACAO;

  const agora = Date.now();

  // 1. Versão.

  afirmar(

    config.versao === "1.0",

    "Versão do módulo confirmada."
  );

  // 2. SHA-256.

  const hashA =
    gerarHashSincronizacao([604, 40]);

  afirmar(

    /^[a-f0-9]{64}$/.test(hashA),

    "Hash SHA-256 válido."
  );

  // 3. Determinismo.

  afirmar(

    hashA ===
      gerarHashSincronizacao([604, 40]),

    "Hash determinístico."
  );

  // 4. Alteração de dados.

  afirmar(

    hashA !==
      gerarHashSincronizacao([604, 41]),

    "Alteração de valor identificada."
  );

  // 5. Alteração de tipo.

  afirmar(

    gerarHashSincronizacao(["8.49"]) !==
      gerarHashSincronizacao([8.49]),

    "Alteração de tipo identificada."
  );

  // 6. Ordem dos dados.

  afirmar(

    gerarHashSincronizacao([604, 40]) !==
      gerarHashSincronizacao([40, 604]),

    "Alteração de ordem identificada."
  );

  // 7. HMAC conhecido.

  const mensagem =
    "The quick brown fox jumps over the lazy dog";

  const hmac =
    gerarHmacSincronizacao(mensagem, "key");

  afirmar(

    hmac ===
      "f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8",

    "HMAC-SHA256 validado com vetor conhecido."
  );

  // 8. Assinaturas iguais.

  afirmar(

    compararAssinaturasSincronizacao(
      hmac,
      hmac
    ),

    "Assinaturas iguais reconhecidas."
  );

  // 9. Assinaturas diferentes.

  afirmar(

    !compararAssinaturasSincronizacao(

      hmac,

      gerarHmacSincronizacao(
        mensagem,
        "outra-chave"
      )
    ),

    "Assinaturas diferentes rejeitadas."
  );

  // 10. Formato inválido.

  afirmar(

    !compararAssinaturasSincronizacao(
      hmac,
      "invalida"
    ),

    "Formato de assinatura inválido rejeitado."
  );

  // 11. Timestamp válido.

  afirmar(

    validarTimestampSincronizacao(
      agora,
      agora
    ),

    "Timestamp atual autorizado."
  );

  // 12. Timestamp expirado.

  rejeitar(

    () => validarTimestampSincronizacao(

      agora - config.validadeRequisicaoMs - 1,

      agora
    ),

    "REQUISICAO_EXPIRADA",

    "Timestamp expirado rejeitado."
  );

  // 13. Timestamp futuro.

  rejeitar(

    () => validarTimestampSincronizacao(

      agora + config.toleranciaFuturoMs + 1,

      agora
    ),

    "TIMESTAMP_FUTURO",

    "Timestamp futuro rejeitado."
  );

  // 14. Timestamp com tipo inválido.

  rejeitar(

    () => validarTimestampSincronizacao(

      String(agora),

      agora
    ),

    "TIMESTAMP_INVALIDO",

    "Timestamp textual rejeitado."
  );

  // 15. Extração atual.

  afirmar(

    validarDataExtracaoAprovacao(

      new Date(agora).toISOString(),

      agora

    ) === new Date(agora).toISOString(),

    "Data de extração atual autorizada."
  );

  // 16. Extração expirada.

  rejeitar(

    () => validarDataExtracaoAprovacao(

      new Date(

        agora - config.validadeExtracaoMs - 1

      ).toISOString(),

      agora
    ),

    "EXTRACAO_FORA_DA_VALIDADE",

    "Extração expirada rejeitada."
  );

  // 17. Extração futura.

  rejeitar(

    () => validarDataExtracaoAprovacao(

      new Date(

        agora + config.toleranciaFuturoMs + 1

      ).toISOString(),

      agora
    ),

    "EXTRACAO_FORA_DA_VALIDADE",

    "Extração futura rejeitada."
  );

  // 18. Extração inválida.

  rejeitar(

    () => validarDataExtracaoAprovacao(

      "data-invalida",

      agora
    ),

    "DATA_EXTRACAO_INVALIDA",

    "Data de extração inválida rejeitada."
  );

  // 19. UUID válido.

  afirmar(

    validarUuidSincronizacao(
      Utilities.getUuid()
    ),

    "UUID válido reconhecido."
  );

  // 20. UUID inválido.

  afirmar(

    !validarUuidSincronizacao("invalido"),

    "UUID inválido rejeitado."
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/20"
  );

  Logger.log(
    "FUNDAMENTOS DE APROVAÇÃO VALIDADOS!"
  );

  Logger.log(
    "NENHUMA PLANILHA ALTERADA!"
  );

  Logger.log(
    "NENHUMA PROPRIEDADE ALTERADA!"
  );
}
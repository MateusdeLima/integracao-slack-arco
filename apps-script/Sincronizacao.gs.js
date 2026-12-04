// ========================================
// MOTOR DE SINCRONIZAÇÃO DE PRODUÇÃO
// VERSÃO 1.3
// APROVAÇÃO SEGURA NO SERVIDOR
// ========================================

const CONFIG_SINCRONIZACAO = Object.freeze({

  versao: "1.3",

  fontes: ["Metabase", "Simulacao"],

  abaPrincipal: "Dados_Renovacoes",
  abaStaging: "Staging_Metabase",
  abaHistorico: "Historico_Sincronizacao",
  abaBackup: "Backup_Renovacoes",

  regioes: [
    "Centro-Oeste",
    "Nordeste",
    "Norte",
    "Sudeste",
    "Sul"
  ],

  cabecalhos: {

    principal: [
      "regiao",
      "meta_total",
      "realizado_total",
      "atingimento_pct"
    ],

    staging: [
      "regiao",
      "meta",
      "realizado",
      "atingimento",
      "gap",
      "pendente",
      "excedente",
      "data_extracao",
      "fonte",
      "id_sincronizacao"
    ],

    historico: [
      "id_sincronizacao",
      "data_inicio",
      "data_fim",
      "status",
      "modo",
      "fonte",
      "registros_extraidos",
      "registros_atualizados",
      "meta_total",
      "realizado_total",
      "duracao_ms",
      "mensagem"
    ],

    backup: [
      "id_sincronizacao",
      "data_backup",
      "regiao",
      "meta",
      "realizado",
      "atingimento_pct"
    ]
  }
});


// ========================================
// VALIDAR ESTRUTURA DAS ABAS
// ========================================

function obterAbaSincronizacao(nome, cabecalhos) {

  const planilha =
    obterPlanilhaProducaoSegura();

  const aba = planilha.getSheetByName(nome);

  if (!aba) {
    throw new Error("Aba não encontrada: " + nome);
  }

  if (cabecalhos) {

    const encontrados = aba
      .getRange(1, 1, 1, cabecalhos.length)
      .getValues()[0];

    const validos = cabecalhos.every(
      (campo, indice) =>
        String(encontrados[indice]).trim() === campo
    );

    if (!validos) {
      throw new Error(
        "Cabeçalhos inválidos na aba " + nome
      );
    }
  }

  return aba;
}


function verificarEstruturaSincronizacao() {

  const config = CONFIG_SINCRONIZACAO;

  return {

    principal: obterAbaSincronizacao(
      config.abaPrincipal
    ),

    staging: obterAbaSincronizacao(
      config.abaStaging,
      config.cabecalhos.staging
    ),

    historico: obterAbaSincronizacao(
      config.abaHistorico,
      config.cabecalhos.historico
    ),

    backup: obterAbaSincronizacao(
      config.abaBackup,
      config.cabecalhos.backup
    )
  };
}


// ========================================
// VALIDAR REGISTROS RECEBIDOS
// ========================================

function validarRegistrosSincronizacao(registros) {

  const regioes = CONFIG_SINCRONIZACAO.regioes;

  if (!Array.isArray(registros)) {

    throw new Error(
      "Registros devem ser um array."
    );
  }

  if (registros.length !== regioes.length) {

    throw new Error(
      "Esperados exatamente " +
      regioes.length +
      " registros."
    );
  }

  const encontrados = new Set();

  const resultado = registros.map(registro => {

    if (
      !registro ||
      typeof registro.regiao !== "string"
    ) {

      throw new Error(
        "Registro ou região inválida."
      );
    }

    const chave =
      normalizarRegiaoPerformance(
        registro.regiao
      );

    const regiao = regioes.find(
      nome =>
        normalizarRegiaoPerformance(nome) === chave
    );

    if (!regiao) {

      throw new Error(
        "Região não autorizada."
      );
    }

    if (encontrados.has(chave)) {

      throw new Error(
        "Região duplicada: " + regiao
      );
    }

    encontrados.add(chave);

    const meta = registro.meta;
    const realizado = registro.realizado;

    if (
      !Number.isSafeInteger(meta) ||
      meta <= 0
    ) {

      throw new Error(
        "Meta inválida: " + regiao
      );
    }

    if (
      !Number.isSafeInteger(realizado) ||
      realizado < 0
    ) {

      throw new Error(
        "Realizado inválido: " + regiao
      );
    }

    const gap = meta - realizado;

    return {

      regiao: regiao,

      meta: meta,

      realizado: realizado,

      atingimento: arredondarPerformance(
        (realizado / meta) * 100
      ),

      gap: gap,

      pendente: Math.max(0, gap),

      excedente: Math.max(0, -gap)
    };
  });

  const metaTotal = resultado.reduce(
    (total, r) => total + r.meta,
    0
  );

  const realizadoTotal = resultado.reduce(
    (total, r) => total + r.realizado,
    0
  );

  if (
    !Number.isSafeInteger(metaTotal) ||
    !Number.isSafeInteger(realizadoTotal)
  ) {

    throw new Error(
      "Totais fora do limite numérico."
    );
  }

  return resultado.sort(
    (a, b) => a.regiao.localeCompare(b.regiao)
  );
}


// ========================================
// COMPARAR REGISTROS
// ========================================

function compararRegistrosSincronizacao(
  atuais,
  novos
) {

  const baseAtual =
    validarRegistrosSincronizacao(atuais);

  const baseNova =
    validarRegistrosSincronizacao(novos);

  return baseNova.map(novo => {

    const anterior = baseAtual.find(
      r => r.regiao === novo.regiao
    );

    return {

      regiao: novo.regiao,

      metaAnterior: anterior.meta,

      metaNova: novo.meta,

      realizadoAnterior: anterior.realizado,

      realizadoNovo: novo.realizado,

      diferencaMeta:
        novo.meta - anterior.meta,

      diferencaRealizado:
        novo.realizado - anterior.realizado,

      alterado:
        anterior.meta !== novo.meta ||
        anterior.realizado !== novo.realizado
    };
  });
}


// ========================================
// GRAVAR STAGING
// ========================================

function gravarStagingSincronizacao(
  aba,
  registros,
  id,
  dataExtracao,
  fonte
) {

  const linhas = registros.map(r => [

    r.regiao,
    r.meta,
    r.realizado,
    r.atingimento,
    r.gap,
    r.pendente,
    r.excedente,
    dataExtracao,
    fonte,
    id
  ]);

  const ultimaLinha = aba.getLastRow();

  if (ultimaLinha > 1) {

    aba.getRange(
      2,
      1,
      ultimaLinha - 1,
      10
    ).clearContent();
  }

  aba.getRange(
    2,
    1,
    linhas.length,
    10
  ).setValues(linhas);
}


// ========================================
// GRAVAR BACKUP PERSISTENTE
// ========================================

function gravarBackupSincronizacao(
  aba,
  valoresOriginais,
  id
) {

  if (
    !Array.isArray(valoresOriginais) ||

    valoresOriginais.length !==
      CONFIG_SINCRONIZACAO.regioes.length ||

    valoresOriginais.some(
      linha =>
        !Array.isArray(linha) ||
        linha.length !== 4
    )
  ) {

    throw new Error(
      "Snapshot de backup inválido."
    );
  }

  const data = new Date().toISOString();

  const linhas = valoresOriginais.map(
    linha => [id, data, ...linha]
  );

  const intervalo = aba.getRange(

    aba.getLastRow() + 1,

    1,

    linhas.length,

    6
  );

  aba.getRange(
    intervalo.getRow(),
    2,
    linhas.length,
    1
  ).setNumberFormat("@");

  intervalo.setValues(linhas);

  SpreadsheetApp.flush();

  if (
    JSON.stringify(intervalo.getValues()) !==
    JSON.stringify(linhas)
  ) {

    throw new Error(
      "Falha na verificação do backup persistente."
    );
  }
}


// ========================================
// VALIDAR ÁREA PRINCIPAL
// ========================================

function obterAreaPrincipalSincronizacao(aba) {

  const quantidade =
    CONFIG_SINCRONIZACAO.regioes.length;

  if (aba.getLastRow() !== quantidade + 1) {

    throw new Error(
      "A base principal deve possuir cinco linhas de dados."
    );
  }

  const cabecalhos = aba
    .getRange(1, 1, 1, 4)
    .getValues()[0]
    .map(normalizarRegiaoPerformance);

  const esperados =
    CONFIG_SINCRONIZACAO.cabecalhos.principal;

  const cabecalhosValidos = esperados.every(

    (campo, indice) =>
      cabecalhos[indice] === campo
  );

  if (!cabecalhosValidos) {

    throw new Error(
      "Cabeçalhos inesperados na base principal."
    );
  }

  const intervalo = aba.getRange(
    2,
    1,
    quantidade,
    4
  );

  const possuiFormulas = intervalo
    .getFormulas()
    .some(
      linha =>
        linha.some(formula => formula !== "")
    );

  if (possuiFormulas) {

    throw new Error(
      "A área de escrita contém fórmulas."
    );
  }

  return intervalo;
}


// ========================================
// REGISTRAR HISTÓRICO
// ========================================

function registrarHistoricoSincronizacao(
  aba,
  relatorio
) {

  aba.appendRow([

    relatorio.idSincronizacao,
    relatorio.dataInicio,
    relatorio.dataFim,
    relatorio.status,
    relatorio.modo,
    relatorio.fonte,
    relatorio.registrosExtraidos,
    relatorio.registrosAtualizados,
    relatorio.metaTotal,
    relatorio.realizadoTotal,
    relatorio.duracaoMs,
    relatorio.mensagem
  ]);
}


// ========================================
// CONFIRMAR HISTÓRICO PERSISTENTE
// ========================================

function confirmarHistoricoSincronizacao(
  aba,
  relatorio
) {

  SpreadsheetApp.flush();

  const ultimaLinha = aba.getLastRow();

  if (ultimaLinha < 2) {

    throw new Error(
      "Histórico não encontrado."
    );
  }

  const linha = aba
    .getRange(ultimaLinha, 1, 1, 12)
    .getValues()[0];

  if (
    linha[0] !== relatorio.idSincronizacao ||

    linha[3] !== relatorio.status ||

    linha[4] !== relatorio.modo ||

    linha[5] !== relatorio.fonte ||

    linha[6] !== relatorio.registrosExtraidos ||

    linha[7] !== (
      relatorio.registrosAtualizados === null
        ? ""
        : relatorio.registrosAtualizados
    ) ||

    linha[8] !== relatorio.metaTotal ||

    linha[9] !== relatorio.realizadoTotal
  ) {

    throw new Error(
      "Persistência do histórico não confirmada."
    );
  }

  return true;
}


// ========================================
// BLOQUEIO EMERGENCIAL
// ========================================

function acionarBloqueioSincronizacao(
  relatorio
) {

  try {

    bloquearEscritaProducao();

    relatorio.bloqueioEmergencial = true;

    relatorio.mensagem +=
      " Escrita bloqueada por segurança.";

  } catch (erro) {

    relatorio.bloqueioEmergencial = false;

    relatorio.mensagem +=
      " ATENÇÃO: bloqueio emergencial não confirmado.";

    Logger.log(
      "FALHA NO BLOQUEIO EMERGENCIAL"
    );
  }
}


// ========================================
// VALIDAR SNAPSHOT
// ========================================

function validarSnapshotSincronizacao(
  valores
) {

  if (
    !Array.isArray(valores) ||

    valores.length !==
      CONFIG_SINCRONIZACAO.regioes.length ||

    valores.some(
      linha =>
        !Array.isArray(linha) ||
        linha.length !== 4
    )
  ) {

    throw new Error(
      "Snapshot da base inválido."
    );
  }

  valores.forEach(linha => {

    const percentual = linha[3];

    const numeroValido =
      typeof percentual === "number" &&
      Number.isFinite(percentual);

    const textoValido =
      typeof percentual === "string";

    if (!numeroValido && !textoValido) {

      throw new Error(
        "Tipo inesperado no percentual da base."
      );
    }
  });

  return validarRegistrosSincronizacao(

    valores.map(linha => ({

      regiao: linha[0],

      meta: linha[1],

      realizado: linha[2]
    }))
  );
}


// ========================================
// EXECUTAR SINCRONIZAÇÃO V1.3
// ========================================

function executarSincronizacaoPerformance(
  solicitacao
) {

  const inicio = new Date();

  const id = Utilities.getUuid();

  const relatorio = {

    sucesso: false,

    versao: CONFIG_SINCRONIZACAO.versao,

    idSincronizacao: id,

    dataInicio: inicio.toISOString(),

    dataFim: null,

    status: "REJEITADO",

    modo: "invalido",

    fonte: "Invalida",

    registrosExtraidos: 0,

    registrosAtualizados: 0,

    metaTotal: 0,

    realizadoTotal: 0,

    duracaoMs: 0,

    alteracoes: [],

    mensagem: "",

    codigoErro: null,

    historicoRegistrado: false,

    autenticada: false,

    nonceConsumido: false,

    aprovacao: null,

    aprovacaoConsumida: false,

    idAprovacaoConsumida: null,

    bloqueioEmergencial: null
  };

  const lock = LockService.getScriptLock();

  let abas = null;

  let intervalo = null;

  let valoresOriginais = null;

  let escritaIniciada = false;

  let emitirAprovacao = false;

  let registrarHistorico = false;

  if (!lock.tryLock(10000)) {

    return {

      ...relatorio,

      status: "ERRO",

      codigoErro: "SINCRONIZACAO_OCUPADA",

      mensagem:
        "Outra sincronização está em andamento.",

      dataFim: new Date().toISOString(),

      duracaoMs:
        Date.now() - inicio.getTime()
    };
  }

  try {

    // ====================================
    // 1. VALIDAR SOLICITAÇÃO
    // ====================================

    if (
      !solicitacao ||

      typeof solicitacao !== "object" ||

      Array.isArray(solicitacao)
    ) {

      throw erroAprovacaoSincronizacao(

        "REQUISICAO_INVALIDA",

        "Solicitação inválida."
      );
    }

    if (

      Object.prototype.hasOwnProperty.call(
        solicitacao,
        "falhaTeste"
      ) ||

      Object.prototype.hasOwnProperty.call(
        solicitacao,
        "testeControlado"
      )
    ) {

      throw erroAprovacaoSincronizacao(

        "PARAMETRO_PROIBIDO",

        "Parâmetros de TEST não permitidos."
      );
    }

    const modo = solicitacao.modo;

    const fonte = solicitacao.fonte;

    if (
      modo !== "simular" &&
      modo !== "executar"
    ) {

      throw erroAprovacaoSincronizacao(

        "MODO_INVALIDO",

        "Modo de sincronização inválido."
      );
    }

    relatorio.modo = modo;

    if (
      !CONFIG_SINCRONIZACAO.fontes.includes(fonte)
    ) {

      throw erroAprovacaoSincronizacao(

        "FONTE_NAO_AUTORIZADA",

        "Fonte de dados inválida ou ausente."
      );
    }

    relatorio.fonte = fonte;

    if (
      modo === "executar" &&
      fonte !== "Metabase"
    ) {

      throw erroAprovacaoSincronizacao(

        "FONTE_NAO_AUTORIZADA",

        "Execução de dados simulados proibida."
      );
    }

    // ====================================
    // 2. VALIDAR AMBIENTE
    // ====================================

    obterPlanilhaProducaoSegura();

    // ====================================
    // 3. AUTENTICAR MENSAGEM
    // ====================================

    if (fonte === "Metabase") {

      validarAssinaturaSincronizacao(
        solicitacao
      );

      relatorio.autenticada = true;

      consumirNonceSincronizacao(

        solicitacao,

        lock
      );

      relatorio.nonceConsumido = true;

    } else {

      // Simulações fictícias nunca recebem
      // autorização para escrita efetiva.

      if (

        Object.prototype.hasOwnProperty.call(
          solicitacao,
          "idAprovacao"
        ) ||

        Object.prototype.hasOwnProperty.call(
          solicitacao,
          "assinatura"
        ) ||

        Object.prototype.hasOwnProperty.call(
          solicitacao,
          "nonce"
        ) ||

        Object.prototype.hasOwnProperty.call(
          solicitacao,
          "timestamp"
        )
      ) {

        throw erroAprovacaoSincronizacao(

          "PARAMETRO_PROIBIDO",

          "Simulação fictícia não aceita credenciais de aprovação."
        );
      }
    }

    // ====================================
    // 4. VALIDAR ESTRUTURA
    // ====================================

    abas = verificarEstruturaSincronizacao();

    registrarHistorico = true;

    const novos =
      validarRegistrosSincronizacao(
        solicitacao.registros
      );

    relatorio.registrosExtraidos =
      novos.length;

    relatorio.metaTotal = novos.reduce(
      (total, r) => total + r.meta,
      0
    );

    relatorio.realizadoTotal = novos.reduce(
      (total, r) => total + r.realizado,
      0
    );

    const dataRecebida =
      solicitacao.dataExtracao;

    if (
      typeof dataRecebida !== "string" ||
      !Number.isFinite(Date.parse(dataRecebida))
    ) {

      throw erroAprovacaoSincronizacao(

        "DATA_EXTRACAO_INVALIDA",

        "Data de extração inválida."
      );
    }

    const dataExtracao =
      new Date(dataRecebida).toISOString();

    // ====================================
    // 5. CAPTURAR SNAPSHOT
    // ====================================

    intervalo =
      obterAreaPrincipalSincronizacao(
        abas.principal
      );

    valoresOriginais =
      intervalo.getValues();

    const atuais =
      validarSnapshotSincronizacao(
        valoresOriginais
      );

    // ====================================
    // 6. VALIDAR E CONSUMIR APROVAÇÃO
    // ====================================

    if (modo === "executar") {

      try {

        validarEscritaAmbienteProducao();

      } catch (erro) {

        throw erroAprovacaoSincronizacao(

          "ESCRITA_NAO_AUTORIZADA",

          "Escrita não autorizada em produção."
        );
      }

      const aprovacao =
        consumirAprovacaoSincronizacao(

          solicitacao,

          valoresOriginais,

          lock
        );

      if (!aprovacao.sucesso) {

        throw erroAprovacaoSincronizacao(

          "APROVACAO_INVALIDA",

          "Consumo da aprovação não confirmado."
        );
      }

      relatorio.aprovacaoConsumida = true;

      relatorio.idAprovacaoConsumida =
        aprovacao.idAprovacao;
    }

    // ====================================
    // 7. IDENTIFICAR ALTERAÇÕES
    // ====================================

    const comparacoes =
      compararRegistrosSincronizacao(
        atuais,
        novos
      );

    const alteracoes = comparacoes.map(r => {

      const linha = valoresOriginais.find(
        l =>
          normalizarRegiaoPerformance(l[0]) ===
          normalizarRegiaoPerformance(r.regiao)
      );

      const novo = novos.find(
        n => n.regiao === r.regiao
      );

      const percentualAlterado =
        linha[3] !== novo.atingimento;

      return {

        ...r,

        percentualAlterado,

        alterado:
          r.alterado || percentualAlterado
      };

    }).filter(r => r.alterado);

    relatorio.alteracoes = alteracoes;

    relatorio.status = "ERRO";

    // ====================================
    // 8. GRAVAR STAGING
    // ====================================

    gravarStagingSincronizacao(

      abas.staging,

      novos,

      id,

      dataExtracao,

      fonte
    );

    // ====================================
    // 9. SIMULAÇÃO
    // ====================================

    if (modo === "simular") {

      relatorio.sucesso = true;

      relatorio.status = "SIMULADO";

      relatorio.mensagem =
        alteracoes.length +
        " regiões seriam atualizadas.";

      emitirAprovacao =

        fonte === "Metabase" &&

        relatorio.autenticada &&

        relatorio.nonceConsumido;

    // ====================================
    // 10. DADOS IDÊNTICOS
    // ====================================

    } else if (alteracoes.length === 0) {

      relatorio.sucesso = true;

      relatorio.status = "SEM_ALTERACOES";

      relatorio.mensagem =
        "A base principal já possui os mesmos valores.";

    // ====================================
    // 11. ATUALIZAÇÃO EFETIVA
    // ====================================

    } else {

      validarEscritaAmbienteProducao();

      // Confirmar que a base ainda corresponde
      // ao snapshot aprovado.

      intervalo =
        obterAreaPrincipalSincronizacao(
          abas.principal
        );

      if (

        gerarHashSincronizacao(
          intervalo.getValues()
        ) !==

        gerarHashSincronizacao(
          valoresOriginais
        )
      ) {

        throw erroAprovacaoSincronizacao(

          "BASE_ALTERADA",

          "A base foi alterada antes do backup."
        );
      }

      gravarBackupSincronizacao(

        abas.backup,

        valoresOriginais,

        id
      );

      // Preservar a ordem original.

      const linhas = valoresOriginais.map(
        linha => {

          const chave =
            normalizarRegiaoPerformance(
              linha[0]
            );

          const novo = novos.find(
            r =>
              normalizarRegiaoPerformance(
                r.regiao
              ) === chave
          );

          return [

            linha[0],

            novo.meta,

            novo.realizado,

            novo.atingimento
          ];
        }
      );

      // Última verificação antes da escrita.

      validarEscritaAmbienteProducao();

      validarAssinaturaSincronizacao(
        solicitacao
      );

      intervalo =
        obterAreaPrincipalSincronizacao(
          abas.principal
        );

      if (

        gerarHashSincronizacao(
          intervalo.getValues()
        ) !==

        gerarHashSincronizacao(
          valoresOriginais
        )
      ) {

        throw erroAprovacaoSincronizacao(

          "BASE_ALTERADA",

          "A base foi alterada durante a sincronização."
        );
      }

      escritaIniciada = true;

      intervalo.setValues(linhas);

      SpreadsheetApp.flush();

      // ==================================
      // 12. VALIDAR ESCRITA
      // ==================================

      const valoresAtualizados =
        intervalo.getValues();

      const registrosAtualizados =
        validarSnapshotSincronizacao(
          valoresAtualizados
        );

      const divergencias =
        compararRegistrosSincronizacao(

          registrosAtualizados,

          novos

        ).filter(r => r.alterado);

      if (

        divergencias.length > 0 ||

        gerarHashSincronizacao(
          valoresAtualizados
        ) !==

        gerarHashSincronizacao(linhas)
      ) {

        throw erroAprovacaoSincronizacao(

          "VALIDACAO_POS_ESCRITA",

          "Falha na validação após a atualização."
        );
      }

      relatorio.sucesso = true;

      relatorio.status = "SUCESSO";

      relatorio.registrosAtualizados =
        alteracoes.length;

      relatorio.mensagem =
        "Sincronização concluída e validada.";
    }

  } catch (erro) {

    relatorio.sucesso = false;

    relatorio.codigoErro =
      erro.codigoErro || "ERRO_SINCRONIZACAO";

    relatorio.mensagem =
      erro.message || "Falha na sincronização.";

    emitirAprovacao = false;

    // ====================================
    // 13. ROLLBACK AUTOMÁTICO
    // ====================================

    if (
      escritaIniciada &&
      intervalo &&
      valoresOriginais
    ) {

      try {

        intervalo.setValues(
          valoresOriginais
        );

        SpreadsheetApp.flush();

        const restaurado =

          gerarHashSincronizacao(
            intervalo.getValues()
          ) ===

          gerarHashSincronizacao(
            valoresOriginais
          );

        if (!restaurado) {

          throw new Error(
            "Restauração não confirmada."
          );
        }

        relatorio.status = "ERRO";

        relatorio.registrosAtualizados = 0;

        relatorio.mensagem +=
          " Rollback confirmado.";

      } catch (erroRollback) {

        relatorio.status = "ERRO";

        relatorio.codigoErro =
          "ROLLBACK_NAO_CONFIRMADO";

        relatorio.registrosAtualizados = null;

        relatorio.mensagem +=
          " ATENÇÃO: rollback não confirmado.";

        Logger.log(
          "FALHA NA RESTAURAÇÃO DA BASE"
        );

        acionarBloqueioSincronizacao(
          relatorio
        );
      }
    }

  } finally {

    relatorio.dataFim =
      new Date().toISOString();

    relatorio.duracaoMs =
      Date.now() - inicio.getTime();

    try {

      // ==================================
      // 14. REGISTRAR E CONFIRMAR HISTÓRICO
      // ==================================

      if (
        registrarHistorico &&
        abas &&
        abas.historico
      ) {

        registrarHistoricoSincronizacao(

          abas.historico,

          relatorio
        );

        confirmarHistoricoSincronizacao(

          abas.historico,

          relatorio
        );

        relatorio.historicoRegistrado = true;
      }

    } catch (erroHistorico) {

      relatorio.historicoRegistrado = false;

      emitirAprovacao = false;

      relatorio.mensagem +=
        " Falha ao registrar ou confirmar o histórico.";

      relatorio.codigoErro =
        "FALHA_AUDITORIA";

      Logger.log(
        "FALHA NO HISTÓRICO DE SINCRONIZAÇÃO"
      );

      // Preservar o resultado real da escrita,
      // mas bloquear novas operações efetivas.

      acionarBloqueioSincronizacao(
        relatorio
      );

      if (
        relatorio.status === "SIMULADO"
      ) {

        relatorio.sucesso = false;
      }
    }

    try {

      // ==================================
      // 15. EMITIR APROVAÇÃO NO SERVIDOR
      // ==================================

      if (

        emitirAprovacao &&

        relatorio.sucesso &&

        relatorio.status === "SIMULADO" &&

        relatorio.historicoRegistrado
      ) {

        // Confirmar novamente o snapshot
        // antes de emitir a aprovação.

        intervalo =
          obterAreaPrincipalSincronizacao(
            abas.principal
          );

        if (

          gerarHashSincronizacao(
            intervalo.getValues()
          ) !==

          gerarHashSincronizacao(
            valoresOriginais
          )
        ) {

          throw erroAprovacaoSincronizacao(

            "BASE_ALTERADA",

            "A base foi alterada durante a simulação."
          );
        }

        relatorio.aprovacao =
          emitirAprovacaoSincronizacao(

            solicitacao,

            valoresOriginais,

            id,

            lock
          );
      }

    } catch (erroAprovacao) {

      relatorio.sucesso = false;

      relatorio.aprovacao = null;

      relatorio.codigoErro =
        erroAprovacao.codigoErro ||
        "FALHA_EMISSAO_APROVACAO";

      relatorio.mensagem +=
        " Aprovação não emitida.";

      Logger.log(
        "FALHA NA EMISSÃO DA APROVAÇÃO"
      );

    } finally {

      // ==================================
      // 16. LIBERAR LOCK
      // ==================================

      lock.releaseLock();
    }
  }

  return relatorio;
}


// ========================================
// CONSULTAR HISTÓRICO
// ========================================

function consultarHistoricoSincronizacao(
  limite
) {

  const config = CONFIG_SINCRONIZACAO;

  const aba = obterAbaSincronizacao(

    config.abaHistorico,

    config.cabecalhos.historico
  );

  const quantidade = Math.min(

    50,

    Math.max(

      1,

      Number.isSafeInteger(limite)
        ? limite
        : 10
    )
  );

  const ultimaLinha = aba.getLastRow();

  if (ultimaLinha <= 1) {

    return [];
  }

  const total = Math.min(

    quantidade,

    ultimaLinha - 1
  );

  const linhas = aba.getRange(

    ultimaLinha - total + 1,

    1,

    total,

    config.cabecalhos.historico.length

  ).getValues();

  return linhas.reverse().map(linha => {

    const registro = {};

    config.cabecalhos.historico.forEach(

      (campo, indice) => {

        registro[campo] = linha[indice];
      }
    );

    return registro;
  });
}


// ========================================
// CONSULTAR STATUS
// ========================================

function consultarStatusSincronizacao() {

  const historico =
    consultarHistoricoSincronizacao(1);

  const propriedades =
    PropertiesService.getScriptProperties();

  const segredo =
    propriedades.getProperty(
      "SINCRONIZACAO_HMAC_SECRET"
    );

  return {

    sucesso: true,

    versao: CONFIG_SINCRONIZACAO.versao,

    escritaHabilitada:

      propriedades.getProperty(
        "SINCRONIZACAO_ESCRITA_HABILITADA"
      ) === "true",

    seguranca: {

      versaoProtocolo:
        CONFIG_APROVACAO_SINCRONIZACAO.protocolo,

      hmacConfigurado:

        typeof segredo === "string" &&

        /^[a-f0-9]{64}$/.test(segredo),

      aprovacaoObrigatoria: true,

      nonceObrigatorio: true,

      validadeAprovacaoMs:

        CONFIG_APROVACAO_SINCRONIZACAO
          .validadeAprovacaoMs
    },

    ultimaExecucao:
      historico[0] || null
  };
}


// ========================================
// TESTE INICIAL DO MOTOR V1.3
// SOMENTE LEITURA
// ========================================

function testarMotorProducaoV13() {

  Logger.log(
    "===== MOTOR DE PRODUÇÃO V1.3 ====="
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

  const propriedades =
    PropertiesService.getScriptProperties();

  const propriedadesAntes =
    gerarHashSincronizacao(

      Object.entries(
        propriedades.getProperties()
      ).sort((a, b) =>
        a[0].localeCompare(b[0])
      )
    );

  afirmar(

    CONFIG_SINCRONIZACAO.versao === "1.3",

    "Motor V1.3 identificado."
  );

  afirmar(

    CONFIG_APROVACAO_SINCRONIZACAO.protocolo ===
      "ARCO-SYNC-V1.3",

    "Protocolo de aprovação compatível."
  );

  afirmar(

    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",

    "Escrita inicialmente bloqueada."
  );

  const planilha =
    obterPlanilhaProducaoSegura();

  afirmar(

    planilha.getId() ===

      propriedades.getProperty(
        "PLANILHA_PRODUCAO_ID"
      ),

    "Planilha de produção autorizada."
  );

  const abas =
    verificarEstruturaSincronizacao();

  afirmar(
    Boolean(abas.principal),
    "Estrutura da base principal validada."
  );

  afirmar(
    Boolean(abas.staging),
    "Estrutura do staging validada."
  );

  afirmar(
    Boolean(abas.historico),
    "Estrutura do histórico validada."
  );

  afirmar(
    Boolean(abas.backup),
    "Estrutura do backup validada."
  );

  function capturarAbas() {

    return Object.keys(abas).map(chave => ({

      aba: chave,

      valores:
        abas[chave].getDataRange().getValues(),

      formulas:
        abas[chave].getDataRange().getFormulas()
    }));
  }

  const abasAntes =
    gerarHashSincronizacao(
      capturarAbas()
    );

  const intervalo =
    obterAreaPrincipalSincronizacao(
      abas.principal
    );

  const valores =
    intervalo.getValues();

  const registros =
    validarSnapshotSincronizacao(
      valores
    );

  afirmar(

    registros.length === 5,

    "Snapshot com cinco regiões validado."
  );

  const meta = registros.reduce(
    (total, r) => total + r.meta,
    0
  );

  const realizado = registros.reduce(
    (total, r) => total + r.realizado,
    0
  );

  afirmar(

    meta === 604,

    "Meta total preservada: 604."
  );

  afirmar(

    realizado === 40,

    "Realizado total preservado: 40."
  );

  const hashBase =
    gerarHashSincronizacao(valores);

  afirmar(

    /^[a-f0-9]{64}$/.test(hashBase),

    "Hash do snapshot gerado."
  );

  afirmar(

    hashBase ===
      gerarHashSincronizacao(
        intervalo.getValues()
      ),

    "Hash do snapshot determinístico."
  );

  const copia =
    valores.map(linha => [...linha]);

  copia[0][2] += 1;

  afirmar(

    hashBase !==
      gerarHashSincronizacao(copia),

    "Alteração da base detectada pelo hash."
  );

  const status =
    consultarStatusSincronizacao();

  afirmar(

    status.sucesso &&
    status.versao === "1.3",

    "Status do motor V1.3 validado."
  );

  afirmar(

    status.seguranca.hmacConfigurado,

    "Configuração HMAC reconhecida."
  );

  afirmar(

    status.seguranca.aprovacaoObrigatoria,

    "Aprovação obrigatória informada."
  );

  afirmar(

    status.seguranca.nonceObrigatorio,

    "Nonce obrigatório informado."
  );

  afirmar(

    !status.escritaHabilitada,

    "Status confirma escrita bloqueada."
  );

  afirmar(

    abasAntes ===
      gerarHashSincronizacao(
        capturarAbas()
      ),

    "Quatro abas preservadas durante os testes."
  );

  afirmar(

    propriedadesAntes ===

      gerarHashSincronizacao(

        Object.entries(
          propriedades.getProperties()
        ).sort((a, b) =>
          a[0].localeCompare(b[0])
        )
      ),

    "Propriedades preservadas durante os testes."
  );

  afirmar(

    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",

    "Bloqueio de escrita preservado."
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/22"
  );

  Logger.log(
    "MOTOR V1.3 VALIDADO EM MODO LEITURA!"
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
}
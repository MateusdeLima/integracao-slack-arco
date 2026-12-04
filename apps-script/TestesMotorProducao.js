
// ========================================
// TESTES DO MOTOR DE PRODUÇÃO V1.2
// SOMENTE LEITURA
// ========================================

function testarMotorProducaoV12() {

  Logger.log(
    "===== TESTE DO MOTOR DE PRODUÇÃO ====="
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

  const propriedades = PropertiesService
    .getScriptProperties();

  afirmar(
    CONFIG_SINCRONIZACAO.versao === "1.2",
    "Motor de produção V1.2 identificado."
  );

  afirmar(
    CONFIG_AMBIENTE_PRODUCAO.versao === "1.0",
    "Módulo de segurança V1.0 identificado."
  );

  afirmar(
    propriedades.getProperty("AMBIENTE") ===
      "PRODUCAO",
    "Ambiente PRODUCAO confirmado."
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
    "Identidade da planilha confirmada."
  );

  Logger.log(
    "PLANILHA: " + planilha.getName()
  );

  const abas =
    verificarEstruturaSincronizacao();

  afirmar(
    Object.keys(abas).length === 4,
    "Quatro abas obrigatórias localizadas."
  );

  afirmar(
    Object.values(abas).every(
      aba => aba.getParent().getId() ===
        planilha.getId()
    ),
    "Todas as abas pertencem à produção."
  );

  const intervalo =
    obterAreaPrincipalSincronizacao(
      abas.principal
    );

  afirmar(
    intervalo.getA1Notation() === "A2:D6",
    "Área principal de escrita validada."
  );

  const snapshot =
    intervalo.getValues();

  const backupAntes =
    abas.backup.getLastRow();

  const historicoAntes =
    abas.historico.getLastRow();

  const stagingAntes = JSON.stringify(
    abas.staging.getDataRange().getValues()
  );

  afirmar(
    snapshot.length === 5 &&
    snapshot.every(
      linha => linha.length === 4
    ),
    "Estrutura da base principal validada."
  );

  const registros =
    validarRegistrosSincronizacao(
      snapshot.map(linha => ({
        regiao: linha[0],
        meta: linha[1],
        realizado: linha[2]
      }))
    );

  afirmar(
    registros.length === 5,
    "Cinco regiões válidas identificadas."
  );

  const meta = registros.reduce(
    (total, r) => total + r.meta,
    0
  );

  const realizado = registros.reduce(
    (total, r) => total + r.realizado,
    0
  );

  const atingimento =
    arredondarPerformance(
      (realizado / meta) * 100
    );

  const gap = meta - realizado;

  afirmar(
    meta === 604 && realizado === 40,
    "Indicadores originais preservados."
  );

  afirmar(
    atingimento === 6.62 && gap === 564,
    "Atingimento e gap validados."
  );

  const comparacoes =
    compararRegistrosSincronizacao(
      registros,
      registros
    );

  afirmar(
    comparacoes.every(r => !r.alterado),
    "Comparação de meta e realizado validada."
  );

  const status =
    consultarStatusSincronizacao();

  afirmar(
    status.sucesso === true &&
    status.versao === "1.2",
    "Consulta de status V1.2 funcionando."
  );

  afirmar(
    status.escritaHabilitada === false,
    "Status confirma bloqueio de escrita."
  );

  let bloqueioConfirmado = false;

  try {

    validarEscritaAmbienteProducao();

  } catch (erro) {

    bloqueioConfirmado =
      erro.message ===
      "Escrita bloqueada no ambiente PRODUCAO.";
  }

  afirmar(
    bloqueioConfirmado,
    "Autorização de escrita rejeitada."
  );

  // ======================================
  // DIAGNÓSTICO DOS PERCENTUAIS
  // ======================================

  const diagnosticoPercentuais =
    snapshot.map(linha => {

      const esperado =
        arredondarPerformance(
          (linha[2] / linha[1]) * 100
        );

      return {
        regiao: linha[0],
        valorAtual: linha[3],
        tipoAtual: typeof linha[3],
        valorEsperado: esperado,
        necessitaCorrecao:
          linha[3] !== esperado
      };
    });

  const totalCorrecoes =
    diagnosticoPercentuais.filter(
      r => r.necessitaCorrecao
    ).length;

  Logger.log(
    "===== DIAGNÓSTICO DOS PERCENTUAIS ====="
  );

  Logger.log(
    JSON.stringify(
      diagnosticoPercentuais,
      null,
      2
    )
  );

  Logger.log(
    "PERCENTUAIS QUE NECESSITAM CORREÇÃO: " +
    totalCorrecoes
  );

  afirmar(
    JSON.stringify(intervalo.getValues()) ===
      JSON.stringify(snapshot),
    "Base principal integralmente preservada."
  );

  afirmar(
    abas.backup.getLastRow() === backupAntes,
    "Nenhum backup adicional criado."
  );

  afirmar(
    abas.historico.getLastRow() ===
      historicoAntes,
    "Nenhum histórico adicional criado."
  );

  afirmar(
    JSON.stringify(
      abas.staging.getDataRange().getValues()
    ) === stagingAntes,
    "Staging integralmente preservado."
  );

  afirmar(
    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "false",
    "Escrita permanece bloqueada."
  );

  Logger.log(
    "===== INDICADORES ATUAIS ====="
  );

  Logger.log(
    JSON.stringify({
      meta,
      realizado,
      atingimento,
      gap
    })
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/21"
  );

  Logger.log(
    "TESTE DO MOTOR V1.2 CONCLUÍDO SEM ESCRITA!"
  );
}

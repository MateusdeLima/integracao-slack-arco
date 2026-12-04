
// ========================================
// TESTES DE CONSULTAS DE PRODUÇÃO
// VERSÃO 1.0
// SOMENTE LEITURA
// ========================================

function testarConsultasProducao() {

  Logger.log(
    "===== TESTE DE CONSULTAS DE PRODUÇÃO ====="
  );

  let aprovados = 0;
  let total = 0;

  function afirmar(condicao, mensagem) {

    total++;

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

  function rejeita(linhas) {

    try {
      validarLinhasConsultasPerformance(linhas);
      return false;

    } catch (erro) {
      return true;
    }
  }

  const propriedades = PropertiesService
    .getScriptProperties();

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
    "Planilha autorizada confirmada."
  );

  const abas =
    verificarEstruturaSincronizacao();

  const snapshots = {};

  Object.keys(abas).forEach(nome => {

    snapshots[nome] = JSON.stringify(
      abas[nome].getDataRange().getValues()
    );
  });

  const intervalo =
    obterAreaPrincipalSincronizacao(
      abas.principal
    );

  const linhas = intervalo.getValues();

  const registros =
    carregarRegistrosPerformance();

  afirmar(
    registros.length === 5,
    "Cinco regiões carregadas."
  );

  afirmar(
    registros.every(r =>
      Number.isSafeInteger(r.meta) &&
      Number.isSafeInteger(r.realizado)
    ),
    "Tipos numéricos validados."
  );

  afirmar(
    registros.every(r =>
      r.atingimento ===
        arredondarPerformance(
          (r.realizado / r.meta) * 100
        )
    ),
    "Percentuais recalculados corretamente."
  );

  // ======================================
  // TESTAR DADOS INVÁLIDOS EM MEMÓRIA
  // ======================================

  const cenariosInvalidos = [

    {
      nome: "Meta armazenada como texto",
      alterar: dados => {
        dados[0][1] = String(dados[0][1]);
      }
    },

    {
      nome: "Realizado armazenado como texto",
      alterar: dados => {
        dados[0][2] = String(dados[0][2]);
      }
    },

    {
      nome: "Meta igual a zero",
      alterar: dados => {
        dados[0][1] = 0;
      }
    },

    {
      nome: "Realizado negativo",
      alterar: dados => {
        dados[0][2] = -1;
      }
    },

    {
      nome: "Meta decimal",
      alterar: dados => {
        dados[0][1] = 10.5;
      }
    },

    {
      nome: "Região desconhecida",
      alterar: dados => {
        dados[0][0] = "Inexistente";
      }
    },

    {
      nome: "Região duplicada",
      alterar: dados => {
        dados[0][0] = dados[1][0];
      }
    },

    {
      nome: "Região ausente",
      alterar: dados => {
        dados.pop();
      }
    },

    {
      nome: "Região adicional",
      alterar: dados => {
        dados.push([...dados[0]]);
      }
    },

    {
      nome: "Meta vazia",
      alterar: dados => {
        dados[0][1] = "";
      }
    },

    {
      nome: "Realizado booleano",
      alterar: dados => {
        dados[0][2] = true;
      }
    },

    {
      nome: "Total acima do limite numérico",
      alterar: dados => {
        dados[0][1] = Number.MAX_SAFE_INTEGER;
      }
    }
  ];

  cenariosInvalidos.forEach(cenario => {

    const copia = linhas.map(
      linha => [...linha]
    );

    cenario.alterar(copia);

    afirmar(
      rejeita(copia),
      cenario.nome + " rejeitado."
    );
  });

  // ======================================
  // TESTAR CENÁRIOS VÁLIDOS EM MEMÓRIA
  // ======================================

  const percentuaisTexto = linhas.map(
    linha => [
      linha[0],
      linha[1],
      linha[2],
      String(linha[3])
    ]
  );

  afirmar(
    validarLinhasConsultasPerformance(
      percentuaisTexto
    ).length === 5,
    "Percentuais antigos em texto aceitos."
  );

  const acimaMeta = linhas.map(
    linha => [...linha]
  );

  acimaMeta[0][2] = acimaMeta[0][1] + 10;

  const registrosAcimaMeta =
    validarLinhasConsultasPerformance(
      acimaMeta
    );

  afirmar(
    registrosAcimaMeta[0].excedente === 10 &&
    registrosAcimaMeta[0].pendente === 0 &&
    registrosAcimaMeta[0].critica === false,
    "Realizado acima da meta aceito."
  );

  const limite = linhas.map(
    linha => [...linha]
  );

  limite[0][1] = 100;
  limite[0][2] = 80;

  afirmar(
    validarLinhasConsultasPerformance(
      limite
    )[0].critica === false,
    "Atingimento de 80% não é crítico."
  );

  limite[0][1] = 100000;
  limite[0][2] = 79999;

  const abaixoLimite =
    validarLinhasConsultasPerformance(
      limite
    )[0];

  afirmar(
    abaixoLimite.atingimento === 80 &&
    abaixoLimite.critica === true,
    "Criticidade utiliza valor sem arredondamento."
  );

  // ======================================
  // TESTAR INDICADORES CONSOLIDADOS
  // ======================================

  const resumo =
    consultarDadosPerformance("resumo");

  afirmar(
    resumo.sucesso === true &&
    resumo.tipo === "resumo",
    "Consulta de resumo funcionando."
  );

  const dados = resumo.dados;

  afirmar(
    dados.metaTotal === 604,
    "Meta total preservada."
  );

  afirmar(
    dados.realizadoTotal === 40,
    "Realizado total preservado."
  );

  afirmar(
    dados.atingimento === 6.62,
    "Atingimento geral preservado."
  );

  afirmar(
    dados.gap === 564,
    "Gap total preservado."
  );

  afirmar(
    dados.totalRegioes === 5 &&
    dados.totalRegioesCriticas === 5,
    "Quantidade de regiões preservada."
  );

  afirmar(
    dados.melhorRegiao.regiao === "Sul",
    "Melhor atingimento validado."
  );

  afirmar(
    dados.maiorGap.regiao === "Nordeste",
    "Maior pendência validada."
  );

  afirmar(
    dados.maiorRealizado.regiao ===
      "Centro-Oeste",
    "Maior realizado validado."
  );

  // ======================================
  // TESTAR CONSULTAS REGIONAIS
  // ======================================

  const sul =
    consultarDadosPerformance("regiao Sul");

  afirmar(
    sul.sucesso === true &&
    sul.dados.meta === 106 &&
    sul.dados.realizado === 9 &&
    sul.dados.atingimento === 8.49,
    "Consulta regional Sul validada."
  );

  const nordeste =
    consultarDadosPerformance(
      "regiao Nordeste"
    );

  afirmar(
    nordeste.sucesso === true &&
    nordeste.dados.meta === 138 &&
    nordeste.dados.realizado === 6 &&
    nordeste.dados.gap === 132,
    "Consulta regional Nordeste validada."
  );

  afirmar(
    consultarDadosPerformance(
      "regiao Inexistente"
    ).sucesso === false,
    "Região inexistente rejeitada."
  );

  afirmar(
    consultarDadosPerformance(
      "comando-invalido"
    ).sucesso === false,
    "Consulta inválida rejeitada."
  );

  const criticos =
    consultarDadosPerformance("criticos");

  afirmar(
    criticos.sucesso === true &&
    criticos.dados.totalRegioesCriticas === 5,
    "Consulta de regiões críticas validada."
  );

  // ======================================
  // COMPATIBILIDADE COM SLACK
  // ======================================

  const mensagem =
    consultarIndicadoresPerformance(
      "resumo"
    );

  afirmar(
    typeof mensagem === "string" &&
    mensagem.includes("604") &&
    mensagem.includes("40") &&
    mensagem.includes("6,62%"),
    "Formatação original para Slack preservada."
  );

  // ======================================
  // INTEGRIDADE DAS ABAS
  // ======================================

  Object.keys(abas).forEach(nome => {

    afirmar(
      JSON.stringify(
        abas[nome].getDataRange().getValues()
      ) === snapshots[nome],
      "Aba preservada: " +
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
    "===== INDICADORES CONSOLIDADOS ====="
  );

  Logger.log(
    JSON.stringify({
      meta: dados.metaTotal,
      realizado: dados.realizadoTotal,
      atingimento: dados.atingimento,
      gap: dados.gap,
      regioes: dados.totalRegioes,
      criticas: dados.totalRegioesCriticas
    }, null, 2)
  );

  Logger.log("==============================");

  Logger.log(
    "RESULTADO: " + aprovados + "/" + total
  );

  Logger.log(
    "TESTE DE CONSULTAS CONCLUÍDO SEM ESCRITA!"
  );
}


function testarSincronizacao() {

  const inicio = Date.now();

  let aprovados = 0;
  let reprovados = 0;

  const propriedades =
    PropertiesService.getScriptProperties();

  const chave = propriedades.getProperty(
    "APPS_SCRIPT_API_KEY"
  );

  const chaveSync = propriedades.getProperty(
    "SINCRONIZACAO_API_KEY"
  );

  if (!chave || !chaveSync) {
    throw new Error(
      "Configure as duas chaves antes dos testes."
    );
  }

  if (
    propriedades.getProperty(
      "SINCRONIZACAO_ESCRITA_HABILITADA"
    ) === "true"
  ) {
    throw new Error(
      "Desabilite a escrita antes dos testes."
    );
  }

  // ========================================
  // FUNÇÕES AUXILIARES
  // ========================================

  function afirmar(condicao, mensagem) {

    if (!condicao) {
      throw new Error(mensagem);
    }
  }

  function esperarErro(funcao, mensagemEsperada) {

    let erroEncontrado = null;

    try {
      funcao();

    } catch (erro) {
      erroEncontrado = erro;
    }

    afirmar(
      erroEncontrado !== null,
      "Era esperado um erro de validação."
    );

    afirmar(
      !(erroEncontrado instanceof ReferenceError),
      "Erro de referência: " +
      erroEncontrado.message
    );

    afirmar(
      erroEncontrado.message.includes(
        mensagemEsperada
      ),
      "Erro inesperado: " +
      erroEncontrado.message +
      ". Esperado: " +
      mensagemEsperada
    );
  }

  function executarTeste(nome, funcao) {

    try {

      funcao();
      aprovados++;

      Logger.log("APROVADO: " + nome);

    } catch (erro) {

      reprovados++;

      Logger.log(
        "REPROVADO: " +
        nome +
        " — " +
        erro.message
      );
    }
  }

  function requisitar(acao, registros, extras) {

    const dados = {
      apiKey: chave,
      sincronizacaoApiKey: chaveSync,
      comando: "/sincronizacao",
      acao: acao,
      fonte: "Simulacao",
      registros: registros,
      dataExtracao: new Date().toISOString(),
      ...(extras || {})
    };

    return JSON.parse(
      doPost({
        postData: {
          contents: JSON.stringify(dados)
        }
      }).getContent()
    );
  }

  Logger.log(
    "===== TESTES DE SINCRONIZAÇÃO ====="
  );

  // ========================================
  // TESTE 1 — DEPENDÊNCIAS
  // ========================================

  executarTeste(
    "Funções e dependências disponíveis",
    () => {

      const funcoes = {
        obterAbaSincronizacao:
          typeof obterAbaSincronizacao,

        verificarEstruturaSincronizacao:
          typeof verificarEstruturaSincronizacao,

        validarRegistrosSincronizacao:
          typeof validarRegistrosSincronizacao,

        compararRegistrosSincronizacao:
          typeof compararRegistrosSincronizacao,

        gravarStagingSincronizacao:
          typeof gravarStagingSincronizacao,

        gravarBackupSincronizacao:
          typeof gravarBackupSincronizacao,

        obterAreaPrincipalSincronizacao:
          typeof obterAreaPrincipalSincronizacao,

        registrarHistoricoSincronizacao:
          typeof registrarHistoricoSincronizacao,

        executarSincronizacaoPerformance:
          typeof executarSincronizacaoPerformance,

        consultarStatusSincronizacao:
          typeof consultarStatusSincronizacao,

        consultarHistoricoSincronizacao:
          typeof consultarHistoricoSincronizacao,

        carregarRegistrosPerformance:
          typeof carregarRegistrosPerformance,

        normalizarRegiaoPerformance:
          typeof normalizarRegiaoPerformance,

        arredondarPerformance:
          typeof arredondarPerformance,

        doPost:
          typeof doPost,

        testarAPI:
          typeof testarAPI
      };

      const ausentes = Object.keys(funcoes)
        .filter(
          nome => funcoes[nome] !== "function"
        );

      afirmar(
        ausentes.length === 0,
        "Funções ausentes: " +
        ausentes.join(", ")
      );

      afirmar(
        typeof CONFIG_SINCRONIZACAO !== "undefined",
        "Configuração de sincronização ausente."
      );
    }
  );

  // Interromper se houver dependências ausentes.

  if (reprovados > 0) {
    throw new Error(
      "Dependências ausentes. Confira o Sincronizacao.gs."
    );
  }

  // ========================================
  // PREPARAR DADOS
  // ========================================

  const originais =
    carregarRegistrosPerformance()
      .map(r => ({
        regiao: r.regiao,
        meta: r.meta,
        realizado: r.realizado
      }));

  const snapshot = JSON.stringify(originais);

  // Capturar também a coluna de atingimento, sem depender
  // do carregador de indicadores que lê apenas A:C.
  const areaOriginal = obterAbaSincronizacao("Dados_Renovacoes")
    .getRange("A2:D6");
  const snapshotCompleto = JSON.stringify({
    valores: areaOriginal.getValues(),
    formulas: areaOriginal.getFormulas()
  });

  const simulados = originais.map(r => ({
    ...r,
    realizado: r.realizado + 5
  }));

  function verificarBasePreservada() {

    const atuais =
      carregarRegistrosPerformance()
        .map(r => ({
          regiao: r.regiao,
          meta: r.meta,
          realizado: r.realizado
        }));

    afirmar(
      JSON.stringify(atuais) === snapshot,
      "A base principal foi modificada."
    );

    afirmar(
      JSON.stringify({
        valores: areaOriginal.getValues(),
        formulas: areaOriginal.getFormulas()
      }) === snapshotCompleto,
      "A área A2:D6 da base principal foi modificada."
    );
  }

  // ========================================
  // TESTE 2 — ESTRUTURA
  // ========================================

  executarTeste(
    "Estrutura das quatro abas",
    () => {

      const abas =
        verificarEstruturaSincronizacao();

      afirmar(
        abas.principal &&
        abas.staging &&
        abas.historico &&
        abas.backup,
        "Estrutura incompleta."
      );

      const intervalo =
        obterAreaPrincipalSincronizacao(
          abas.principal
        );

      afirmar(
        intervalo.getA1Notation() === "A2:D6",
        "Área de escrita incorreta."
      );
    }
  );

  // ========================================
  // TESTE 3 — REGISTROS VÁLIDOS
  // ========================================

  executarTeste("Registros válidos", () => {

    const resultado =
      validarRegistrosSincronizacao(originais);

    afirmar(
      resultado.length === 5,
      "Quantidade incorreta."
    );
  });

  // ========================================
  // TESTE 4 — REGIÃO AUSENTE
  // ========================================

  executarTeste("Região ausente", () => {

    esperarErro(
      () => validarRegistrosSincronizacao(
        originais.slice(0, 4)
      ),
      "Esperados exatamente 5 registros."
    );
  });

  // ========================================
  // TESTE 5 — REGIÃO DUPLICADA
  // ========================================

  executarTeste("Região duplicada", () => {

    const dados = originais.map(r => ({
      ...r
    }));

    dados[1].regiao = dados[0].regiao;

    esperarErro(
      () => validarRegistrosSincronizacao(dados),
      "Região duplicada:"
    );
  });

  // ========================================
  // TESTE 6 — REGIÃO DESCONHECIDA
  // ========================================

  executarTeste("Região desconhecida", () => {

    const dados = originais.map(r => ({
      ...r
    }));

    dados[0].regiao = "Inexistente";

    esperarErro(
      () => validarRegistrosSincronizacao(dados),
      "Região não autorizada."
    );
  });

  // ========================================
  // TESTE 7 — META INVÁLIDA
  // ========================================

  executarTeste("Meta inválida", () => {

    const dados = originais.map(r => ({
      ...r
    }));

    dados[0].meta = 0;

    esperarErro(
      () => validarRegistrosSincronizacao(dados),
      "Meta inválida:"
    );
  });

  // ========================================
  // TESTE 8 — REALIZADO NEGATIVO
  // ========================================

  executarTeste("Realizado negativo", () => {

    const dados = originais.map(r => ({
      ...r
    }));

    dados[0].realizado = -1;

    esperarErro(
      () => validarRegistrosSincronizacao(dados),
      "Realizado inválido:"
    );
  });

  // ========================================
  // TESTE 9 — VALOR EM FORMATO TEXTO
  // ========================================

  executarTeste(
    "Valor numérico em formato texto",
    () => {

      const dados = originais.map(r => ({
        ...r
      }));

      dados[0].meta = String(dados[0].meta);

      esperarErro(
        () => validarRegistrosSincronizacao(dados),
        "Meta inválida:"
      );
    }
  );

  // ========================================
  // TESTE 10 — META SUPERADA
  // ========================================

  executarTeste("Meta superada", () => {

    const dados = originais.map(r => ({
      ...r
    }));

    dados[0].meta = 100;
    dados[0].realizado = 120;

    const resultado =
      validarRegistrosSincronizacao(dados);

    const regiao = resultado.find(
      r =>
        normalizarRegiaoPerformance(r.regiao) ===
        normalizarRegiaoPerformance(dados[0].regiao)
    );

    afirmar(
      regiao &&
      regiao.gap === -20 &&
      regiao.pendente === 0 &&
      regiao.excedente === 20 &&
      regiao.atingimento === 120,
      "Indicadores incorretos."
    );
  });

  // ========================================
  // TESTE 11 — IDENTIFICAR ALTERAÇÕES
  // ========================================

  executarTeste(
    "Identificação de cinco alterações",
    () => {

      const resultado =
        compararRegistrosSincronizacao(
          originais,
          simulados
        );

      afirmar(
        resultado.filter(r => r.alterado)
          .length === 5,
        "Alterações não identificadas."
      );

      afirmar(
        resultado.every(
          r => r.diferencaRealizado === 5
        ),
        "Diferenças incorretas."
      );
    }
  );

  // ========================================
  // TESTE 12 — DADOS IDÊNTICOS
  // ========================================

  executarTeste("Dados idênticos", () => {

    const resultado =
      compararRegistrosSincronizacao(
        originais,
        originais
      );

    afirmar(
      resultado.length === 5 &&
      resultado.every(r => !r.alterado),
      "Divergência inesperada."
    );
  });

  // ========================================
  // TESTE 13 — AUTORIZAÇÃO ADICIONAL
  // ========================================

  executarTeste(
    "Sincronização sem autorização",
    () => {

      const resposta = requisitar(
        "simular",
        originais,
        { sincronizacaoApiKey: "" }
      );

      afirmar(
        resposta.sucesso === false &&
        resposta.erro ===
          "Sincronização não autorizada.",
        JSON.stringify(resposta)
      );
    }
  );

  // ========================================
  // TESTE 14 — CHAVE PRINCIPAL
  // ========================================

  executarTeste(
    "Chave principal inválida",
    () => {

      const resposta = requisitar(
        "simular",
        originais,
        { apiKey: "" }
      );

      afirmar(
        resposta.sucesso === false &&
        resposta.erro ===
          "Acesso não autorizado.",
        JSON.stringify(resposta)
      );
    }
  );

  // ========================================
  // TESTE 15 — AÇÃO INVÁLIDA
  // ========================================

  executarTeste("Ação inválida", () => {

    const resposta = requisitar(
      "invalido",
      originais
    );

    afirmar(
      resposta.sucesso === false &&
      resposta.erro ===
        "Ação de sincronização inválida.",
      JSON.stringify(resposta)
    );
  });

  // ========================================
  // TESTE 16 — DRY RUN COM ALTERAÇÕES
  // ========================================

  executarTeste(
    "Dry run com alterações",
    () => {

      const resposta = requisitar(
        "simular",
        simulados
      );

      afirmar(
        resposta.sucesso === true &&
        resposta.status === "SIMULADO" &&
        resposta.fonte === "Simulacao" &&
        resposta.alteracoes.length === 5 &&
        resposta.registrosAtualizados === 0 &&
        resposta.historicoRegistrado === true,
        JSON.stringify(resposta)
      );

      verificarBasePreservada();
    }
  );

  // ========================================
  // TESTE 17 — DRY RUN COM DADOS IDÊNTICOS
  // ========================================

  executarTeste(
    "Dry run com dados idênticos",
    () => {

      const resposta = requisitar(
        "simular",
        originais
      );

      afirmar(
        resposta.sucesso === true &&
        resposta.status === "SIMULADO" &&
        resposta.fonte === "Simulacao" &&
        resposta.alteracoes.length === 0 &&
        resposta.registrosAtualizados === 0 &&
        resposta.historicoRegistrado === true,
        JSON.stringify(resposta)
      );

      verificarBasePreservada();
    }
  );

  // ========================================
  // TESTE 18 — EXECUÇÃO SEM ALTERAÇÕES
  // ========================================

  executarTeste(
    "Execução com dados idênticos",
    () => {

      const resposta = requisitar(
        "executar",
        originais,
        { fonte: "Metabase" }
      );

      afirmar(
        resposta.sucesso === true &&
        resposta.status === "SEM_ALTERACOES" &&
        resposta.registrosAtualizados === 0 &&
        resposta.alteracoes.length === 0 &&
        resposta.historicoRegistrado === true,
        JSON.stringify(resposta)
      );

      verificarBasePreservada();
    }
  );

  // ========================================
  // TESTE 19 — BLOQUEIO DE ESCRITA
  // ========================================

  executarTeste("Bloqueio de escrita", () => {

    const resposta = requisitar(
      "executar",
      simulados,
      { fonte: "Metabase" }
    );

    afirmar(
      resposta.sucesso === false &&
      resposta.status === "REJEITADO" &&
      resposta.mensagem ===
        "Escrita desabilitada durante os testes." &&
      resposta.alteracoes.length === 5 &&
      resposta.registrosAtualizados === 0 &&
      resposta.historicoRegistrado === true,
      JSON.stringify(resposta)
    );

    verificarBasePreservada();
  });

  // ========================================
  // TESTE 20 — CONSULTA DE STATUS
  // ========================================

  executarTeste("Consulta de status", () => {

    const resposta = requisitar("status");

    afirmar(
      resposta.sucesso === true &&
      resposta.escritaHabilitada === false &&
      resposta.ultimaExecucao !== null &&
      resposta.ultimaExecucao.status === "REJEITADO",
      JSON.stringify(resposta)
    );
  });

  // ========================================
  // TESTE 21 — HISTÓRICO
  // ========================================

  executarTeste(
    "Consulta de histórico",
    () => {

      const resposta = requisitar(
        "historico",
        undefined,
        { limite: 3 }
      );

      afirmar(
        resposta.sucesso === true &&
        Array.isArray(resposta.historico) &&
        resposta.historico.length === 3,
        JSON.stringify(resposta)
      );

      const statusEsperados = [
        "REJEITADO",
        "SEM_ALTERACOES",
        "SIMULADO"
      ];

      afirmar(
        resposta.historico.every(
          (registro, indice) =>
            registro.status === statusEsperados[indice]
        ),
        "Histórico não corresponde às últimas execuções."
      );
    }
  );

  // ========================================
  // TESTE 22 — PRESERVAÇÃO DA BASE
  // ========================================

  executarTeste(
    "Preservação da base original",
    () => {

      verificarBasePreservada();
    }
  );

  // ========================================
  // TESTE 23 — REGRESSÃO DA API
  // ========================================

  executarTeste(
    "Regressão da API V2.0",
    () => {

      testarAPI();

      verificarBasePreservada();
    }
  );

  // ========================================
  // RESULTADO FINAL
  // ========================================

  executarTeste("Bloqueio de dados simulados na execução", () => {
    const resposta = requisitar("executar", simulados);
    afirmar(!resposta.sucesso && resposta.status === "REJEITADO" && resposta.mensagem === "Execução de dados simulados proibida.", JSON.stringify(resposta));
    verificarBasePreservada();
  });
  executarTeste("Fonte ausente ou desconhecida", () => {
    for (const fonte of [undefined, "Outra"]) {
      const resposta = requisitar("simular", originais, {fonte});
      afirmar(!resposta.sucesso && resposta.mensagem === "Fonte de dados inválida ou ausente.", JSON.stringify(resposta));
    }
    verificarBasePreservada();
  });
  const total = aprovados + reprovados;

  const taxa = (
    aprovados / total * 100
  ).toFixed(2);

  Logger.log("==============================");
  Logger.log("RESULTADO FINAL");
  Logger.log("Aprovados: " + aprovados);
  Logger.log("Reprovados: " + reprovados);
  Logger.log("Total: " + total);
  Logger.log("Taxa de aprovação: " + taxa + "%");

  Logger.log(
    "Duração: " +
    (Date.now() - inicio) +
    " ms"
  );

  if (reprovados > 0) {
    throw new Error(
      "Existem testes reprovados."
    );
  }
}

const CONFIG_RELATORIOS_AUTOMATIZADOS = Object.freeze({
  abaGerencial: "Relatorio_Gerencial",
  abaExecutiva: "Resumo_Executivo",
  colunasGerencial: 5,
  propriedadeUltimoAgendamento: "RELATORIO_ULTIMO_DIA_AGENDADO",
  fusoHorario: "America/Sao_Paulo",
  handlersAgendamentoExistentes: Object.freeze([
    "executarMonitoramentoDiario",
    "gerarRelatorioGerencial",
    "gerarResumoExecutivo",
    "enviarRelatorioPerformance",
    "enviarAlertasPerformanceSlack"
  ])
});

function exigirRelatorio(condicao, mensagem) {
  if (!condicao) {
    throw new Error(mensagem);
  }
}

function validarTextoRelatorio(valor, nome) {
  exigirRelatorio(
    typeof valor === "string" && valor.trim(),
    nome + " inválido."
  );
}

function validarNumeroRelatorio(valor, nome, minimo) {
  exigirRelatorio(
    typeof valor === "number" &&
    Number.isFinite(valor) &&
    valor >= minimo,
    nome + " inválido."
  );
}

function validarRelatorioAutomatizado(relatorio) {
  exigirRelatorio(
    relatorio &&
    typeof relatorio === "object" &&
    !Array.isArray(relatorio),
    "Dados do relatório ausentes."
  );

  exigirRelatorio(
    typeof relatorio.geradoEm === "string" &&
    Number.isFinite(Date.parse(relatorio.geradoEm)),
    "Data de geração inválida."
  );
  validarTextoRelatorio(relatorio.fonte, "Fonte");
  validarTextoRelatorio(
    relatorio.textoGerencial,
    "Relatório gerencial"
  );
  validarTextoRelatorio(
    relatorio.textoExecutivo,
    "Resumo executivo"
  );

  const dados = relatorio.dadosRegionais;
  exigirRelatorio(
    dados && typeof dados === "object",
    "Indicadores consolidados ausentes."
  );

  for (const [campo, nome, minimo] of [
    ["metaTotal", "Meta total", 1],
    ["realizadoTotal", "Realizado total", 0],
    ["atingimento", "Atingimento", 0],
    ["gap", "Gap", -Number.MAX_SAFE_INTEGER]
  ]) {
    validarNumeroRelatorio(dados[campo], nome, minimo);
  }

  exigirRelatorio(
    Math.abs(dados.gap - (dados.metaTotal - dados.realizadoTotal)) < 0.01,
    "Gap consolidado divergente dos indicadores."
  );
  exigirRelatorio(
    Math.abs(
      dados.atingimento -
      dados.realizadoTotal / dados.metaTotal * 100
    ) < 0.02,
    "Atingimento consolidado divergente dos indicadores."
  );

  exigirRelatorio(
    Array.isArray(relatorio.ranking) &&
    relatorio.ranking.length > 0,
    "Ranking regional ausente."
  );

  const regioes = new Set();
  let metaTotal = 0;
  let realizadoTotal = 0;

  for (const item of relatorio.ranking) {
    exigirRelatorio(
      item && typeof item === "object",
      "Registro regional inválido."
    );
    validarTextoRelatorio(item.regiao, "Região");
    exigirRelatorio(
      !regioes.has(item.regiao),
      "Região duplicada no ranking."
    );
    regioes.add(item.regiao);

    validarNumeroRelatorio(item.meta, "Meta regional", 1);
    validarNumeroRelatorio(
      item.realizado,
      "Realizado regional",
      0
    );
    validarNumeroRelatorio(
      item.atingimento,
      "Atingimento regional",
      0
    );
    exigirRelatorio(
      typeof item.gap === "number" &&
      Number.isFinite(item.gap) &&
      Math.abs(item.gap - (item.meta - item.realizado)) < 0.01 &&
      Math.abs(
        item.atingimento -
        item.realizado / item.meta * 100
      ) < 0.02,
      "Indicadores regionais inconsistentes."
    );
    exigirRelatorio(
      typeof item.critica === "boolean",
      "Classificação regional inválida."
    );

    metaTotal += item.meta;
    realizadoTotal += item.realizado;
  }

  exigirRelatorio(
    Math.abs(metaTotal - dados.metaTotal) < 0.01 &&
    Math.abs(realizadoTotal - dados.realizadoTotal) < 0.01,
    "Totais do ranking não correspondem ao resumo."
  );

  exigirRelatorio(
    Array.isArray(relatorio.regioesCriticas) &&
    relatorio.regioesCriticas.length ===
      relatorio.ranking.filter(item => item.critica).length &&
    relatorio.regioesCriticas.every((item, indice) => {
      const criticas =
        relatorio.ranking.filter(regiao => regiao.critica);

      return (
        regioes.has(item.regiao) &&
        item.critica === true &&
        item.regiao === criticas[indice].regiao
      );
    }),
    "Lista de regiões críticas inválida."
  );

  exigirRelatorio(
    Array.isArray(relatorio.indicadoresMetabase) &&
    relatorio.indicadoresMetabase.length > 0 &&
    relatorio.indicadoresMetabase.every(item =>
      item &&
      typeof item === "object" &&
      typeof item.nome === "string" &&
      item.nome.trim() &&
      typeof item.detalhes === "string" &&
      item.detalhes.trim()
    ),
    "Indicadores do Metabase ausentes ou inválidos."
  );

  exigirRelatorio(
    relatorio.analise &&
    typeof relatorio.analise.classificacao === "string" &&
    relatorio.analise.classificacao.trim() &&
    Array.isArray(relatorio.analise.insights) &&
    relatorio.analise.insights.every(item =>
      typeof item === "string" && item.trim()
    ) &&
    Array.isArray(relatorio.analise.recomendacoes) &&
    relatorio.analise.recomendacoes.every(item =>
      typeof item === "string" && item.trim()
    ),
    "Análise gerencial ausente."
  );

  return true;
}

function formatarPercentualRelatorio(valor) {
  return Number(valor).toFixed(2).replace(".", ",") + "%";
}

function criarLinhasRelatorioGerencial(relatorio) {
  const linhas = [];
  const adicionar = (...valores) => {
    linhas.push([
      ...valores,
      ...Array(
        CONFIG_RELATORIOS_AUTOMATIZADOS.colunasGerencial -
          valores.length
      ).fill("")
    ]);
  };
  const secao = titulo => adicionar(titulo);

  adicionar("RELATÓRIO GERENCIAL DE PERFORMANCE");
  adicionar("Gerado em", relatorio.geradoEm);
  adicionar("Fonte", relatorio.fonte);
  adicionar("");

  secao("RESULTADO CONSOLIDADO");
  adicionar("Indicador", "Valor");
  adicionar("Meta total", relatorio.dadosRegionais.metaTotal);
  adicionar(
    "Realizado total",
    relatorio.dadosRegionais.realizadoTotal
  );
  adicionar(
    "Atingimento",
    formatarPercentualRelatorio(
      relatorio.dadosRegionais.atingimento
    )
  );
  adicionar("Gap", relatorio.dadosRegionais.gap);
  adicionar("Classificação", relatorio.analise.classificacao);
  adicionar("");

  secao("RANKING REGIONAL — ATINGIMENTO");
  adicionar(
    "Região",
    "Meta",
    "Realizado",
    "Atingimento",
    "Gap"
  );
  relatorio.ranking.forEach(item => {
    adicionar(
      item.regiao,
      item.meta,
      item.realizado,
      formatarPercentualRelatorio(item.atingimento),
      item.gap
    );
  });
  adicionar("");

  secao("REGIÕES CRÍTICAS");
  if (relatorio.regioesCriticas.length) {
    adicionar("Região", "Atingimento", "Meta", "Realizado", "Gap");
    relatorio.regioesCriticas.forEach(item => {
      adicionar(
        item.regiao,
        formatarPercentualRelatorio(item.atingimento),
        item.meta,
        item.realizado,
        item.gap
      );
    });
  } else {
    adicionar("Nenhuma região abaixo do limite de criticidade.");
  }
  adicionar("");

  secao("INDICADORES DO METABASE");
  relatorio.indicadoresMetabase.forEach(item => {
    adicionar(item.nome, item.detalhes);
  });
  adicionar("");

  secao("INSIGHTS");
  relatorio.analise.insights.forEach(item => adicionar("• " + item));
  adicionar("");

  secao("RECOMENDAÇÕES");
  relatorio.analise.recomendacoes.forEach(
    (item, indice) => adicionar((indice + 1) + ". " + item)
  );

  return linhas;
}

function validarAbasRelatorio(planilha, linhasGerencial) {
  const gerencial = planilha.getSheetByName(
    CONFIG_RELATORIOS_AUTOMATIZADOS.abaGerencial
  );
  const executivo = planilha.getSheetByName(
    CONFIG_RELATORIOS_AUTOMATIZADOS.abaExecutiva
  );

  exigirRelatorio(
    gerencial && executivo,
    "As abas Relatorio_Gerencial e Resumo_Executivo devem existir."
  );
  exigirRelatorio(
    gerencial.getMaxColumns() >=
      CONFIG_RELATORIOS_AUTOMATIZADOS.colunasGerencial &&
    gerencial.getMaxRows() >= linhasGerencial.length,
    "A estrutura da aba Relatorio_Gerencial não comporta o relatório."
  );
  exigirRelatorio(
    executivo.getMaxColumns() >= 1 &&
    executivo.getMaxRows() >= 1,
    "A estrutura da aba Resumo_Executivo é inválida."
  );

  return { gerencial, executivo };
}

function atualizarAbasRelatorio(relatorio) {
  validarRelatorioAutomatizado(relatorio);

  const linhasGerencial =
    criarLinhasRelatorioGerencial(relatorio);
  const planilha = SpreadsheetApp.getActiveSpreadsheet();

  exigirRelatorio(
    planilha,
    "Planilha ativa não encontrada."
  );

  const abas = validarAbasRelatorio(
    planilha,
    linhasGerencial
  );

  abas.gerencial.clearContents();
  abas.gerencial
    .getRange(
      1,
      1,
      linhasGerencial.length,
      CONFIG_RELATORIOS_AUTOMATIZADOS.colunasGerencial
    )
    .setValues(linhasGerencial);
  abas.gerencial
    .getRange(1, 1, 1, 5)
    .setFontWeight("bold");
  abas.gerencial.setFrozenRows(1);
  abas.gerencial.autoResizeColumns(1, 5);

  abas.executivo.clearContents();
  abas.executivo
    .getRange(1, 1)
    .setValue(relatorio.textoExecutivo)
    .setWrap(true)
    .setVerticalAlignment("top");
  abas.executivo.setColumnWidth(1, 650);
  abas.executivo.setRowHeight(1, 350);

  return {
    gerencial: abas.gerencial.getName(),
    executivo: abas.executivo.getName(),
    linhasGerencial: linhasGerencial.length
  };
}

function consultarGatilhosRelatorioExistentes() {
  const handlers =
    CONFIG_RELATORIOS_AUTOMATIZADOS
      .handlersAgendamentoExistentes;

  const ativos = ScriptApp.getProjectTriggers()
    .map(gatilho => gatilho.getHandlerFunction())
    .filter(handler => handlers.includes(handler));

  return {
    seguro: ativos.length === 0,
    handlers: ativos
  };
}

function processarComandoRelatorio(dados) {
  try {
    if (
      !dados ||
      typeof dados !== "object" ||
      Array.isArray(dados)
    ) {
      throw new Error("Solicitação de relatório inválida.");
    }

    if (dados.acao === "verificar_agendamento") {
      const verificacao =
        consultarGatilhosRelatorioExistentes();

      return {
        sucesso: true,
        agendamentoSeguro: verificacao.seguro,
        handlersExistentes: verificacao.handlers
      };
    }

    const acoes = [
      "atualizar",
      "distribuir",
      "distribuir_agendado"
    ];
    exigirRelatorio(
      acoes.includes(dados.acao),
      "Ação de relatório não autorizada."
    );
    validarRelatorioAutomatizado(dados.relatorio);

    let lock = null;
    let lockAdquirido = false;
    let diaAgendado = null;

    try {
      if (dados.acao === "distribuir_agendado") {
        const verificacao =
          consultarGatilhosRelatorioExistentes();
        exigirRelatorio(
          verificacao.seguro,
          "Há um gatilho de relatório ou monitoramento já configurado."
        );

        lock = LockService.getScriptLock();
        lockAdquirido = lock.tryLock(5000);
        exigirRelatorio(
          lockAdquirido,
          "Outra operação de relatório está em andamento."
        );

        const diaSemana = Number(
          Utilities.formatDate(
            new Date(),
            CONFIG_RELATORIOS_AUTOMATIZADOS.fusoHorario,
            "u"
          )
        );
        exigirRelatorio(
          diaSemana >= 1 && diaSemana <= 5,
          "O agendamento de relatórios só executa em dias úteis."
        );

        diaAgendado = Utilities.formatDate(
          new Date(),
          CONFIG_RELATORIOS_AUTOMATIZADOS.fusoHorario,
          "yyyy-MM-dd"
        );

        const propriedades =
          PropertiesService.getScriptProperties();
        exigirRelatorio(
          propriedades.getProperty(
            CONFIG_RELATORIOS_AUTOMATIZADOS
              .propriedadeUltimoAgendamento
          ) !== diaAgendado,
          "Relatório agendado já processado hoje."
        );
        propriedades.setProperty(
          CONFIG_RELATORIOS_AUTOMATIZADOS
            .propriedadeUltimoAgendamento,
          diaAgendado
        );
      }

      const abasAtualizadas =
        atualizarAbasRelatorio(dados.relatorio);

      if (dados.acao === "atualizar") {
        return {
          sucesso: true,
          atualizado: true,
          abas: abasAtualizadas
        };
      }

      const envios = {
        slack: { sucesso: false },
        email: { sucesso: false }
      };

      try {
        enviarAlertasPerformanceSlack(
          dados.relatorio.textoGerencial
        );
        envios.slack.sucesso = true;
      } catch (erro) {
        Logger.log("Falha no envio Slack do relatório.");
        envios.slack.erro = "Falha no envio Slack.";
      }

      try {
        enviarRelatorioPerformance(
          dados.relatorio.textoGerencial
        );
        envios.email.sucesso = true;
      } catch (erro) {
        Logger.log("Falha no envio de e-mail do relatório.");
        envios.email.erro = "Falha no envio de e-mail.";
      }

      const enviado =
        envios.slack.sucesso &&
        envios.email.sucesso;

      return {
        sucesso: enviado,
        atualizado: true,
        distribuido: enviado,
        agendado: dados.acao === "distribuir_agendado",
        diaAgendado,
        abas: abasAtualizadas,
        envios
      };
    } finally {
      if (lockAdquirido && lock && lock.hasLock()) {
        lock.releaseLock();
      }
    }
  } catch (erro) {
    Logger.log(
      "Erro ao processar relatório automatizado: " +
      erro.message
    );

    return {
      sucesso: false,
      erro: erro.message
    };
  }
}
